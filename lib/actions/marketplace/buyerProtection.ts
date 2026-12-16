'use server'

// Ticket 228: buyer protection buttons.
//
//   Shopper (/orders/[ref]): Ask for Help (a case, with photos), Withdraw,
//   Ask The BLACQList to Decide, Refund This Item (digital, before download).
//   Seller (/dashboard/orders): Answer, Refund (on a case or on its own),
//   and a note for the bank on a card dispute.
//
// Who may press each is checked with the signed-in user (owned.ts), or for a
// guest order the link token the order page puts in each form; the
// writes go through the service role and the SECURITY DEFINER functions,
// which check the state rules again.

import { revalidatePath } from 'next/cache'

import { refundSellerOrder, type RefundScope } from '@/lib/marketplace/refunds'
import { photoFiles, removeCasePhotos, storeCasePhotos } from '@/lib/marketplace/orders/casePhotos'
import { answerCase, escalateCase, isCaseKind, loadCase, openCase, refundCase, withdrawCase } from '@/lib/marketplace/orders/cases'
import { orderPath } from '@/lib/marketplace/orders/constants'
import { saveDisputeNote } from '@/lib/marketplace/orders/disputes'
import { refundDigital } from '@/lib/marketplace/orders/downloads'
import { GUEST_TOKEN_FIELD } from '@/lib/marketplace/orders/guestLink'
import { UUID, ownedPart, ownsListing, signedInUserId } from '@/lib/marketplace/orders/owned'
import { emailRefund } from '@/lib/marketplace/orders/refundEmails'
import { createServiceClient } from '@/lib/supabase/server'

export type ProtectionState = { ok: true; message: string } | { error: string } | null

const NOT_FOUND = 'Order not found.'
const str = (fd: FormData, k: string) => fd.get(k)?.toString().trim() ?? ''

function refresh(publicRef: string) {
  revalidatePath(orderPath(publicRef))
  revalidatePath('/dashboard/orders')
  revalidatePath('/dashboard/orders/[id]', 'page')
  revalidatePath('/account/orders')
}

/** "12.50" → 1250. Null when it is not a positive amount. */
function parseDollars(raw: string): number | null {
  const m = /^\$?\s*(\d{1,6})(?:\.(\d{1,2}))?$/.exec(raw.trim())
  if (!m) return null
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'))
  return cents > 0 ? cents : null
}

function scopeFrom(fd: FormData): RefundScope | { error: string } {
  if (str(fd, 'scope') !== 'amount') return { kind: 'full' }
  const cents = parseDollars(str(fd, 'amount'))
  if (!cents) return { error: 'Enter the Amount to Refund, Like 12.50.' }
  return { kind: 'amount', goodsCents: cents }
}

/** The case and its part, when the signed-in user is its shopper or its seller. */
async function ownedCase(caseId: string, as: 'seller' | 'buyer', guestToken?: string) {
  if (!UUID.test(caseId)) return null
  const service = createServiceClient()
  const c = await loadCase(service, caseId)
  if (!c) return null
  const part = await ownedPart(c.seller_order_id, as, guestToken)
  if (!part) return null
  return { c, part, service }
}

// ─── Shopper ─────────────────────────────────────────────────────────────────

export async function openCaseAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const part = await ownedPart(str(fd, 'seller_order_id'), 'buyer', str(fd, GUEST_TOKEN_FIELD))
  if (!part) return { error: NOT_FOUND }
  const kind = str(fd, 'kind')
  if (!isCaseKind(kind)) return { error: 'Pick What Went Wrong.' }

  const service = createServiceClient()
  const [{ data: row }, { data: order }] = await Promise.all([
    service.from('seller_orders').select('fulfillment_status, shipped_at, delivered_at').eq('id', part.id).maybeSingle(),
    service.from('orders').select('paid_at').eq('id', part.order.id).maybeSingle(),
  ])
  if (!row || !order) return { error: NOT_FOUND }

  const stored = await storeCasePhotos(service, part.order.id, photoFiles(fd))
  if (!stored.ok) return { error: stored.error }
  const res = await openCase(service, {
    partId: part.id,
    kind,
    note: str(fd, 'note'),
    photos: stored.paths,
    timing: { ...row, paid_at: order.paid_at },
    now: new Date(),
  })
  if (!res.ok) {
    await removeCasePhotos(service, stored.paths)
    return { error: res.error }
  }
  refresh(part.order.public_ref)
  return { ok: true, message: 'Sent. The Shop Has 3 Business Days to Answer.' }
}

export async function withdrawCaseAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const owned = await ownedCase(str(fd, 'case_id'), 'buyer', str(fd, GUEST_TOKEN_FIELD))
  if (!owned) return { error: NOT_FOUND }
  const res = await withdrawCase(owned.service, owned.c, new Date())
  if (!res.ok) return { error: res.error }
  refresh(owned.part.order.public_ref)
  return { ok: true, message: 'Request Closed.' }
}

/** After the shop answered: hand it to our team. */
export async function escalateCaseAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const owned = await ownedCase(str(fd, 'case_id'), 'buyer', str(fd, GUEST_TOKEN_FIELD))
  if (!owned) return { error: NOT_FOUND }
  const { c } = owned
  if (c.escalated_at) return { ok: true, message: 'Our Team Already Has This.' }
  if (c.status !== 'seller_responded' && new Date(c.respond_by).getTime() > Date.now()) {
    return { error: 'The Shop Still Has Time to Answer.' }
  }
  const done = await escalateCase(owned.service, c, new Date(), 'buyer')
  if (!done) return { error: 'This Request Is Already Closed.' }
  refresh(owned.part.order.public_ref)
  return { ok: true, message: "Sent to Our Team. We'll Email You Our Decision." }
}

/** A digital item, before its first download and within 3 days. */
export async function refundDigitalAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const userId = await signedInUserId()
  const guestToken = str(fd, GUEST_TOKEN_FIELD)
  const partId = str(fd, 'seller_order_id')
  if ((!userId && !guestToken) || !UUID.test(partId)) return { error: NOT_FOUND }
  const service = createServiceClient()
  const res = await refundDigital(service, { partId, userId, guestToken, now: new Date() })
  const part = await ownedPart(partId, 'buyer', guestToken)
  if (part) refresh(part.order.public_ref)
  if (!res.ok) return { error: res.error }
  return { ok: true, message: 'Refunded. It Shows on Your Statement in 5 to 10 Business Days.' }
}

// ─── Seller ──────────────────────────────────────────────────────────────────

export async function answerCaseAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const owned = await ownedCase(str(fd, 'case_id'), 'seller')
  if (!owned) return { error: NOT_FOUND }
  const res = await answerCase(owned.service, owned.c, str(fd, 'note'), new Date())
  if (!res.ok) return { error: res.error }
  refresh(owned.part.order.public_ref)
  return { ok: true, message: 'Answer Sent to the Shopper.' }
}

export async function refundCaseAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const owned = await ownedCase(str(fd, 'case_id'), 'seller')
  // A seller is always signed in; userId is null only for a guest shopper.
  if (!owned?.part.userId) return { error: NOT_FOUND }
  const scope = scopeFrom(fd)
  if ('error' in scope) return scope
  const res = await refundCase(owned.service, owned.c, { by: 'seller', scope, createdBy: owned.part.userId })
  if (!res.ok) return { error: res.error }
  refresh(owned.part.order.public_ref)
  return { ok: true, message: 'Refunded. We Emailed the Shopper.' }
}

/**
 * A refund the seller gives on their own, after shipping (or on a digital
 * part). Before shipping, Cancel is the way: it refunds shipping and closes
 * the part.
 */
export async function sellerRefundAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const part = await ownedPart(str(fd, 'seller_order_id'), 'seller')
  if (!part) return { error: NOT_FOUND }
  if (!['shipped', 'delivered', 'digital_ready'].includes(part.fulfillment_status)) {
    return { error: 'This Order Has Not Shipped. Cancel It Instead.' }
  }
  const scope = scopeFrom(fd)
  if ('error' in scope) return scope
  const service = createServiceClient()
  const r = await refundSellerOrder(service, {
    partId: part.id,
    scope,
    source: 'seller',
    reason: str(fd, 'reason').slice(0, 300) || 'seller refund',
    createdBy: part.userId,
    requestKey: str(fd, 'request_key') ? `seller:${part.id}:${str(fd, 'request_key').slice(0, 64)}` : undefined,
  })
  if (!r.ok) return { error: r.error }
  if (r.changed) {
    await emailRefund(service, {
      partId: part.id,
      listingId: part.listing_id,
      order: part.order,
      amountCents: r.amountCents,
      owedCents: r.owedCents,
    })
  }
  refresh(part.order.public_ref)
  return { ok: true, message: 'Refunded. We Emailed the Shopper.' }
}

export async function disputeNoteAction(_prev: unknown, fd: FormData): Promise<ProtectionState> {
  const userId = await signedInUserId()
  const disputeId = str(fd, 'dispute_id')
  const listingId = str(fd, 'listing_id')
  if (!userId || !UUID.test(disputeId) || !UUID.test(listingId)) return { error: 'Dispute not found.' }
  if (!(await ownsListing(listingId, userId))) return { error: 'Dispute not found.' }

  const service = createServiceClient()
  const { data: dispute } = await service.from('order_disputes').select('order_id').eq('id', disputeId).maybeSingle()
  if (!dispute) return { error: 'Dispute not found.' }
  // Shop sweep: the listing must have a part on the disputed order before any
  // photo is stored, so a seller can't upload into another shop's case.
  const { data: part, error: partErr } = await service
    .from('seller_orders')
    .select('id')
    .eq('order_id', dispute.order_id)
    .eq('listing_id', listingId)
    .limit(1)
    .maybeSingle()
  if (partErr || !part) return { error: 'Dispute not found.' }
  const stored = await storeCasePhotos(service, dispute.order_id, photoFiles(fd))
  if (!stored.ok) return { error: stored.error }
  const res = await saveDisputeNote(service, { disputeId, listingId, note: str(fd, 'note'), photos: stored.paths })
  if (!res.ok) {
    await removeCasePhotos(service, stored.paths)
    return { error: res.error }
  }
  revalidatePath('/dashboard/orders')
  return { ok: true, message: 'Saved. Our Team Sends It to the Bank.' }
}
