import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { sendEmail } from '@/lib/email/resend'
import {
  CaseDecidedEmail,
  CaseOpenedEmail,
  CaseReplyEmail,
  RefundedEmail,
  SellerRefundEmail,
  caseDecidedSubject,
  caseOpenedSubject,
  caseReplySubject,
  refundedSubject,
  sellerRefundSubject,
  type CaseKind,
} from '@/lib/email/templates/shop-buyer-protection'
import { getAppUrl } from '@/lib/env'
import { refundSellerOrder, type RefundScope } from '@/lib/marketplace/refunds'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import type { Database } from '@/lib/supabase/types'

import { addBusinessDays, easternDate, formatShipBy } from './businessDays'
import { buyerOrderUrl } from './guestLink'
import { alertAdmins, safely } from './notify'
import { refundPart } from './parts'

// Ticket 228. A shopper's case on one shop's part of an order (returns policy
// §6, digital policy §3):
//
//   * not_received: from 7 days after the expected delivery (shipped + 7)
//     until 30 days after it.
//   * not_as_described: within 30 days of delivery (or of payment, for a
//     digital part).
//   * cancel_request: while the part has not shipped.
//
// The seller has 3 business days to refund or answer. Unanswered, or when the
// shopper asks after an answer, the case goes to the admin queue
// ('order_case'). While a case is open the part's transfer waits (the
// transfer job skips it). Every refund goes through refundSellerOrder.

type Service = SupabaseClient<Database>

export const CASE_QUEUE_TYPE = 'order_case'
export const CASE_RESPOND_BUSINESS_DAYS = 3
/** Expected delivery is 7 days after shipping; not_received opens 7 after that. */
export const NOT_RECEIVED_OPENS_DAYS = 14
export const NOT_RECEIVED_CLOSES_DAYS = 37
export const NOT_AS_DESCRIBED_DAYS = 30
export const CASE_NOTE_MAX = 2000
export const CASE_PHOTOS_MAX = 3

const OPEN = ['open', 'seller_responded']
const DAY = 86_400_000

export const isCaseKind = (k: string): k is CaseKind =>
  k === 'not_received' || k === 'not_as_described' || k === 'cancel_request'

// ─── Windows (pure) ──────────────────────────────────────────────────────────

export interface CaseTiming {
  fulfillment_status: string
  shipped_at: string | null
  delivered_at: string | null
  /** The order's paid_at. */
  paid_at: string | null
}

export type CaseWindow = { ok: true } | { ok: false; error: string; opensAt?: string }

const day = (at: Date) => formatShipBy(easternDate(at))
const plus = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * DAY)

/** Whether a case of `kind` can be opened on the part now, and if not, why. */
export function caseWindow(kind: CaseKind, part: CaseTiming, now: Date): CaseWindow {
  const s = part.fulfillment_status
  if (s === 'canceled') return { ok: false, error: 'This part of the order was canceled and refunded.' }

  if (kind === 'cancel_request') {
    return s === 'to_ship'
      ? { ok: true }
      : { ok: false, error: 'This order has already shipped. Once it arrives, you can ask for help with it.' }
  }

  if (kind === 'not_received') {
    if (s === 'digital_ready') return { ok: false, error: 'Digital items are on your order page to download.' }
    if (!part.shipped_at) {
      return { ok: false, error: 'This order has not shipped yet. You can ask the shop to cancel it instead.' }
    }
    // Marked delivered by the shopper (before the 14 day auto mark): it came.
    if (part.delivered_at && new Date(part.delivered_at) < plus(part.shipped_at, NOT_RECEIVED_OPENS_DAYS)) {
      return { ok: false, error: 'This order was marked delivered. Ask about an item not as described instead.' }
    }
    const opens = plus(part.shipped_at, NOT_RECEIVED_OPENS_DAYS)
    if (now < opens) {
      return {
        ok: false,
        opensAt: opens.toISOString(),
        error: `Packages can take a while. If it hasn't arrived, you can ask from ${day(opens)}.`,
      }
    }
    const closes = plus(part.shipped_at, NOT_RECEIVED_CLOSES_DAYS)
    if (now > closes) return { ok: false, error: `Requests for this order closed on ${day(closes)}.` }
    return { ok: true }
  }

  // not_as_described
  const from =
    s === 'digital_ready'
      ? part.paid_at
      : (part.delivered_at ?? (part.shipped_at ? plus(part.shipped_at, NOT_RECEIVED_OPENS_DAYS).toISOString() : null))
  if (!from) return { ok: false, error: 'This order has not shipped yet. You can ask the shop to cancel it instead.' }
  if (s !== 'digital_ready' && !part.delivered_at && part.shipped_at && now < new Date(from)) {
    // Shipped, not yet arrived: from delivery, or the auto mark.
    return {
      ok: false,
      opensAt: from,
      error: `Once it arrives, mark it delivered to ask about it, or ask from ${day(new Date(from))}.`,
    }
  }
  const closes = plus(from, NOT_AS_DESCRIBED_DAYS)
  if (now > closes) return { ok: false, error: `Requests for this order closed on ${day(closes)}.` }
  return { ok: true }
}

/** The seller's answer-by time: 3 business days on, at 11:59 PM Eastern. */
export function respondBy(now: Date): string {
  const date = addBusinessDays(now, CASE_RESPOND_BUSINESS_DAYS)
  // 04:59Z the next day is 11:59 PM EST (12:59 AM EDT); good enough for a
  // deadline shown as a date.
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return new Date(next.getTime() + (4 * 60 + 59) * 60_000).toISOString()
}

// ─── Rows ────────────────────────────────────────────────────────────────────

export interface CaseRow {
  id: string
  seller_order_id: string
  order_id: string
  kind: CaseKind
  status: string
  buyer_note: string
  seller_note: string | null
  respond_by: string
  escalated_at: string | null
}

const CASE_COLS = 'id, seller_order_id, order_id, kind, status, buyer_note, seller_note, respond_by, escalated_at'

export async function loadCase(service: Service, caseId: string): Promise<CaseRow | null> {
  const { data } = await service.from('order_cases').select(CASE_COLS).eq('id', caseId).maybeSingle()
  return (data as CaseRow | null) ?? null
}

interface PartInfo {
  id: string
  listing_id: string
  order: { id: string; public_ref: string; email: string; profile_id: string | null }
}

async function partInfo(service: Service, partId: string): Promise<PartInfo | null> {
  const { data } = await service
    .from('seller_orders')
    .select('id, listing_id, orders!inner(id, public_ref, email, profile_id)')
    .eq('id', partId)
    .maybeSingle()
  if (!data) return null
  return { id: data.id, listing_id: data.listing_id, order: data.orders as unknown as PartInfo['order'] }
}

const orderUrl = (order: PartInfo['order']) => buyerOrderUrl(order)

// ─── Open ────────────────────────────────────────────────────────────────────

export type CaseResult = { ok: true; caseId: string } | { ok: false; error: string }

/**
 * Open a case. The caller has checked the shopper owns the order; the window
 * is checked here, the rest (a live order, one open case) by open_order_case.
 */
export async function openCase(
  service: Service,
  args: { partId: string; kind: CaseKind; note: string; photos: string[]; timing: CaseTiming; now: Date }
): Promise<CaseResult> {
  const note = args.note.trim()
  if (note.length < 1) return { ok: false, error: 'Tell the shop what happened.' }
  if (note.length > CASE_NOTE_MAX) return { ok: false, error: `Keep it under ${CASE_NOTE_MAX} characters.` }
  if (args.photos.length > CASE_PHOTOS_MAX) return { ok: false, error: `Add up to ${CASE_PHOTOS_MAX} photos.` }
  const window = caseWindow(args.kind, args.timing, args.now)
  if (!window.ok) return { ok: false, error: window.error }

  const due = respondBy(args.now)
  const { data: caseId, error } = await service.rpc('open_order_case', {
    p_seller_order_id: args.partId,
    p_kind: args.kind,
    p_note: note,
    p_photos: args.photos,
    p_respond_by: due,
  })
  if (error) {
    if (error.message?.includes('case_not_allowed')) return { ok: false, error: 'This order is closed.' }
    console.error(`[case] open_order_case ${args.partId} failed (${error.code})`)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
  if (!caseId) return { ok: false, error: 'You already have an open request on this order.' }

  const part = await partInfo(service, args.partId)
  if (part) {
    const contact = await sellerContact(service, part.listing_id).catch(() => ({ email: null, shopName: 'A Shop' }))
    if (contact.email) {
      await safely('case opened email', () =>
        sendEmail({
          to: contact.email!,
          subject: caseOpenedSubject(part.order.public_ref),
          react: CaseOpenedEmail({
            shopName: contact.shopName,
            publicRef: part.order.public_ref,
            kind: args.kind,
            buyerNote: note,
            respondBy: day(new Date(due)),
            siteUrl: getAppUrl(),
          }),
        })
      )
    }
  }
  return { ok: true, caseId }
}

// ─── Seller ──────────────────────────────────────────────────────────────────

/** The seller answers without refunding. The shopper can then ask us. */
export async function answerCase(service: Service, c: CaseRow, note: string, now: Date): Promise<CaseResult> {
  const text = note.trim()
  if (!text) return { ok: false, error: 'Write your answer first.' }
  if (text.length > CASE_NOTE_MAX) return { ok: false, error: `Keep it under ${CASE_NOTE_MAX} characters.` }
  const { data, error } = await service
    .from('order_cases')
    .update({ status: 'seller_responded', seller_note: text, responded_at: now.toISOString() })
    .eq('id', c.id)
    .in('status', OPEN)
    .select('id')
  if (error || !data?.length) return { ok: false, error: 'This request is already closed.' }
  await service
    .from('order_events')
    .insert({ order_id: c.order_id, seller_order_id: c.seller_order_id, kind: 'case_answered', detail: { case_id: c.id } })

  const part = await partInfo(service, c.seller_order_id)
  if (part) {
    const { shopName } = await sellerContact(service, part.listing_id).catch(() => ({ shopName: 'A Shop' }))
    await safely('case reply email', () =>
      sendEmail({
        to: part.order.email,
        subject: caseReplySubject(part.order.public_ref),
        react: CaseReplyEmail({ shopName, publicRef: part.order.public_ref, sellerNote: text, orderUrl: orderUrl(part.order) }),
      })
    )
  }
  return { ok: true, caseId: c.id }
}

/**
 * Settle a case with a refund. By the seller (they pay) or the admin (who
 * says whether the seller pays). A cancel request cancels the part instead.
 */
export async function refundCase(
  service: Service,
  c: CaseRow,
  args: { by: 'seller' | 'admin'; scope: RefundScope; createdBy: string; sellerPays?: boolean; note?: string | null }
): Promise<{ ok: true; refundCents: number } | { ok: false; error: string }> {
  if (!OPEN.includes(c.status)) return { ok: false, error: 'This request is already closed.' }

  let refundCents = 0
  let refundRowId: string | null = null
  let owed = 0
  if (c.kind === 'cancel_request') {
    // A retry after the part was canceled but the case didn't close: the
    // cancel's refund is already there, so only the case is left to settle.
    const [{ data: done }, { data: partNow }] = await Promise.all([
      service
        .from('refunds')
        .select('id, amount_cents, status')
        .eq('request_key', `cancel:${c.seller_order_id}`)
        .maybeSingle(),
      service.from('seller_orders').select('fulfillment_status').eq('id', c.seller_order_id).maybeSingle(),
    ])
    if (done?.status === 'succeeded' && partNow?.fulfillment_status === 'canceled') {
      refundCents = done.amount_cents
      refundRowId = done.id
    } else {
      const r = await refundPart(service, c.seller_order_id, 'buyer_request')
      if (!r.ok) return r
      refundCents = r.refundCents
      const { data: row } = await service.from('refunds').select('id').eq('request_key', `cancel:${c.seller_order_id}`).maybeSingle()
      refundRowId = row?.id ?? null
    }
  } else {
    const r = await refundSellerOrder(service, {
      partId: c.seller_order_id,
      scope: args.scope,
      source: 'case',
      reason: `case ${c.kind}`,
      createdBy: args.createdBy,
      requestKey: `case:${c.id}`,
      sellerPays: args.sellerPays ?? true,
    })
    if (!r.ok) return { ok: false, error: r.error }
    refundCents = r.amountCents
    refundRowId = r.refundId
    owed = r.owedCents
  }

  const { error: caseErr } = await service
    .from('order_cases')
    .update({
      status: 'resolved_refund',
      refund_id: refundRowId,
      resolved_at: new Date().toISOString(),
      decided_by: args.by === 'admin' ? args.createdBy : null,
      decision_note: args.note?.trim().slice(0, CASE_NOTE_MAX) || null,
    })
    .eq('id', c.id)
    .in('status', OPEN)
  if (caseErr) {
    // The refund stands (its key makes a second try a no-op); the case stays
    // open and keeps the part's payout held until the retry closes it.
    console.error(`[case] ${c.id} refunded but not closed (${caseErr.code})`)
    return { ok: false, error: 'The refund went through but the request did not close. Please try again.' }
  }
  await closeQueueItem(service, c.id, 'resolved')

  // A cancel already sent the canceled emails.
  if (c.kind !== 'cancel_request') await emailRefundOutcome(service, c, args.by, refundCents, owed, args.note ?? null)
  return { ok: true, refundCents }
}

async function emailRefundOutcome(
  service: Service,
  c: CaseRow,
  by: 'seller' | 'admin',
  refundCents: number,
  owedCents: number,
  note: string | null
) {
  const part = await partInfo(service, c.seller_order_id)
  if (!part) return
  const contact = await sellerContact(service, part.listing_id).catch(() => ({ email: null, shopName: 'A Shop' }))
  const ref = part.order.public_ref
  const { data: left } = await service
    .from('seller_orders')
    .select('refunded_cents, items_cents, shipping_cents, tax_cents')
    .eq('id', part.id)
    .maybeSingle()
  const full = !!left && left.refunded_cents >= left.items_cents + left.shipping_cents + left.tax_cents
  await safely('case refund email (shopper)', () =>
    sendEmail(
      by === 'seller'
        ? {
            to: part.order.email,
            subject: refundedSubject(contact.shopName),
            react: RefundedEmail({ shopName: contact.shopName, publicRef: ref, amountCents: refundCents, full, orderUrl: orderUrl(part.order) }),
          }
        : {
            to: part.order.email,
            subject: caseDecidedSubject(ref),
            react: CaseDecidedEmail({ publicRef: ref, refundCents, note, buttonUrl: orderUrl(part.order) }),
          }
    )
  )
  if (!contact.email) return
  await safely('case refund email (seller)', () =>
    sendEmail(
      by === 'seller'
        ? {
            to: contact.email!,
            subject: sellerRefundSubject(ref),
            react: SellerRefundEmail({ shopName: contact.shopName, publicRef: ref, amountCents: refundCents, owedCents, siteUrl: getAppUrl() }),
          }
        : {
            to: contact.email!,
            subject: caseDecidedSubject(ref),
            react: CaseDecidedEmail({
              publicRef: ref,
              refundCents,
              note,
              buttonUrl: `${getAppUrl()}/dashboard/orders`,
              forSeller: true,
            }),
          }
    )
  )
}

// ─── Shopper ─────────────────────────────────────────────────────────────────

/** The shopper withdraws: it was sorted out, or it arrived. */
export async function withdrawCase(service: Service, c: CaseRow, now: Date): Promise<CaseResult> {
  const { data } = await service
    .from('order_cases')
    .update({ status: 'resolved_no_refund', resolved_at: now.toISOString(), decision_note: 'Closed by the shopper.' })
    .eq('id', c.id)
    .in('status', OPEN)
    .select('id')
  if (!data?.length) return { ok: false, error: 'This request is already closed.' }
  await closeQueueItem(service, c.id, 'dismissed')
  await service
    .from('order_events')
    .insert({ order_id: c.order_id, seller_order_id: c.seller_order_id, kind: 'case_closed', detail: { case_id: c.id, by: 'buyer' } })
  return { ok: true, caseId: c.id }
}

/**
 * To the admin queue: by the shopper after the seller answered, or by the
 * job when the seller did not answer in time. Once per case.
 */
export async function escalateCase(service: Service, c: CaseRow, now: Date, why: 'buyer' | 'no_answer'): Promise<boolean> {
  const { data } = await service
    .from('order_cases')
    .update({ escalated_at: now.toISOString() })
    .eq('id', c.id)
    .in('status', OPEN)
    .is('escalated_at', null)
    .select('id')
  if (!data?.length) return false
  await service.from('moderation_queue').insert({
    queue_type: CASE_QUEUE_TYPE,
    entity_type: 'order_case',
    entity_id: c.id,
    status: 'pending',
    priority: c.kind === 'not_received' ? 2 : 1,
    details: { kind: c.kind, why, seller_order_id: c.seller_order_id, order_id: c.order_id },
  })
  await service
    .from('order_events')
    .insert({ order_id: c.order_id, seller_order_id: c.seller_order_id, kind: 'case_escalated', detail: { case_id: c.id, why } })
  const part = await partInfo(service, c.seller_order_id)
  if (part) {
    const what = `${c.kind.replace(/_/g, ' ')} request`
    const reason = why === 'buyer' ? `The shopper sent a ${what} to our team.` : `The shop did not answer a ${what} in time.`
    await alertAdmins(part.order.public_ref, reason, c.order_id, 'case')
  }
  return true
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export async function decideNoRefund(service: Service, c: CaseRow, adminId: string, note: string): Promise<CaseResult> {
  const text = note.trim()
  if (!text) return { ok: false, error: 'Write a short reason. Both sides see it.' }
  const { data } = await service
    .from('order_cases')
    .update({
      status: 'resolved_no_refund',
      resolved_at: new Date().toISOString(),
      decided_by: adminId,
      decision_note: text.slice(0, CASE_NOTE_MAX),
    })
    .eq('id', c.id)
    .in('status', OPEN)
    .select('id')
  if (!data?.length) return { ok: false, error: 'This request is already closed.' }
  await closeQueueItem(service, c.id, 'resolved')
  await service
    .from('order_events')
    .insert({ order_id: c.order_id, seller_order_id: c.seller_order_id, kind: 'case_closed', detail: { case_id: c.id, by: 'admin' } })

  const part = await partInfo(service, c.seller_order_id)
  if (part) {
    const ref = part.order.public_ref
    await safely('case decided email (shopper)', () =>
      sendEmail({
        to: part.order.email,
        subject: caseDecidedSubject(ref),
        react: CaseDecidedEmail({ publicRef: ref, refundCents: 0, note: text, buttonUrl: orderUrl(part.order) }),
      })
    )
    const contact = await sellerContact(service, part.listing_id).catch(() => ({ email: null, shopName: 'A Shop' }))
    if (contact.email) {
      await safely('case decided email (seller)', () =>
        sendEmail({
          to: contact.email!,
          subject: caseDecidedSubject(ref),
          react: CaseDecidedEmail({
            publicRef: ref,
            refundCents: 0,
            note: text,
            buttonUrl: `${getAppUrl()}/dashboard/orders`,
            forSeller: true,
          }),
        })
      )
    }
  }
  return { ok: true, caseId: c.id }
}

async function closeQueueItem(service: Service, caseId: string, status: 'resolved' | 'dismissed') {
  await service
    .from('moderation_queue')
    .update({ status, resolved_at: new Date().toISOString() })
    .eq('queue_type', CASE_QUEUE_TYPE)
    .eq('entity_id', caseId)
    .in('status', ['pending', 'assigned'])
}

// ─── The job ─────────────────────────────────────────────────────────────────

/** Cases the seller did not answer in time go to the admin queue. */
export async function runCaseEscalation(
  service: Service,
  now: Date,
  r: { casesEscalated: number; failed: number }
): Promise<void> {
  const { data, error } = await service
    .from('order_cases')
    .select(CASE_COLS)
    .eq('status', 'open')
    .is('escalated_at', null)
    .lte('respond_by', now.toISOString())
    .limit(200)
  if (error) throw new Error(`case read failed: ${error.message}`)
  for (const c of (data ?? []) as CaseRow[]) {
    try {
      if (await escalateCase(service, c, now, 'no_answer')) r.casesEscalated++
    } catch (err) {
      r.failed++
      console.error(`[case] escalation ${c.id} failed:`, err instanceof Error ? err.message : err)
    }
  }
}
