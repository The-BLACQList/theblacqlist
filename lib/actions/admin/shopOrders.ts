'use server'

import { revalidatePath } from 'next/cache'

import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { emailDigitalReady, grantDownloads } from '@/lib/marketplace/orders/downloads'
import { refundPart } from '@/lib/marketplace/orders/parts'
import { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// The buttons on /admin/marketplace/orders (ticket 227)
// =============================================================================
// Hold or release one order's payouts, freeze or unfreeze one seller's
// payouts, and cancel one unshipped part with a refund. Each writes an audit
// row with the state before and after.
// =============================================================================

export type AdminOrderState = { ok: true; message: string } | { ok: false; error: string } | null

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NO_PERMISSION = 'You do not have permission to perform this action.'
const REASON_MAX = 300

function reasonOf(fd: FormData): string | { error: string } {
  const reason = fd.get('reason')?.toString().trim() ?? ''
  if (!reason) return { error: 'Add a short reason.' }
  if (reason.length > REASON_MAX) return { error: `Keep the reason to ${REASON_MAX} characters or fewer.` }
  return reason
}

function refresh() {
  revalidatePath('/admin/marketplace/orders')
}

/** Hold (or release) every payout on one order. */
export async function orderHoldAction(_prev: AdminOrderState, fd: FormData): Promise<AdminOrderState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const orderId = fd.get('order_id')?.toString() ?? ''
  if (!UUID.test(orderId)) return { ok: false, error: 'Missing order.' }
  const hold = fd.get('hold')?.toString() === 'true'
  const reason = reasonOf(fd)
  if (typeof reason !== 'string') return { ok: false, ...reason }

  const service = createServiceClient()
  const { data: before } = await service.from('orders').select('needs_review, review_reason').eq('id', orderId).maybeSingle()
  if (!before) return { ok: false, error: 'Order not found.' }
  const { data: parts, error } = await service.rpc('set_order_hold', { p_order_id: orderId, p_hold: hold, p_reason: reason })
  if (error) return { ok: false, error: 'Something went wrong. Please try again.' }
  // Released from a hold made at payment: the downloads email was waiting (228).
  if (!hold && before.needs_review) {
    const { data: order } = await service.from('orders').select('id, public_ref, email, profile_id').eq('id', orderId).maybeSingle()
    if (order) {
      await grantDownloads(service, order, { email: false })
      await emailDigitalReady(service, order)
    }
  }
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: hold ? 'shop_order_hold' : 'shop_order_release',
    targetTable: 'orders',
    targetId: orderId,
    beforeState: before,
    afterState: { needs_review: hold, review_reason: hold ? reason : null, parts },
  })
  refresh()
  return { ok: true, message: hold ? 'Payouts on This Order Are Held.' : 'Payouts on This Order Are Released.' }
}

/** Freeze (or unfreeze) one seller's payouts across their orders. */
export async function sellerFreezeAction(_prev: AdminOrderState, fd: FormData): Promise<AdminOrderState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const listingId = fd.get('listing_id')?.toString() ?? ''
  if (!UUID.test(listingId)) return { ok: false, error: 'Missing seller.' }
  const freeze = fd.get('freeze')?.toString() === 'true'
  const reason = reasonOf(fd)
  if (typeof reason !== 'string') return { ok: false, ...reason }

  const service = createServiceClient()
  const { data: before } = await service
    .from('seller_status')
    .select('transfers_frozen_at, transfers_frozen_reason')
    .eq('listing_id', listingId)
    .maybeSingle()
  const after = freeze
    ? { transfers_frozen_at: new Date().toISOString(), transfers_frozen_reason: reason }
    : { transfers_frozen_at: null, transfers_frozen_reason: null }
  const { error } = await service.from('seller_status').upsert({ listing_id: listingId, ...after }, { onConflict: 'listing_id' })
  if (error) return { ok: false, error: 'Something went wrong. Please try again.' }
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: freeze ? 'shop_seller_freeze' : 'shop_seller_unfreeze',
    targetTable: 'seller_status',
    targetId: listingId,
    beforeState: before ?? null,
    afterState: { ...after, reason },
  })
  refresh()
  return { ok: true, message: freeze ? 'This Seller’s Payouts Are Frozen.' : 'This Seller’s Payouts Are Unfrozen.' }
}

/** Cancel one unshipped part and refund the shopper for it. */
export async function adminCancelPartAction(_prev: AdminOrderState, fd: FormData): Promise<AdminOrderState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const partId = fd.get('seller_order_id')?.toString() ?? ''
  if (!UUID.test(partId)) return { ok: false, error: 'Missing order part.' }
  const reason = reasonOf(fd)
  if (typeof reason !== 'string') return { ok: false, ...reason }

  const res = await refundPart(createServiceClient(), partId, 'admin')
  if (!res.ok) return { ok: false, error: res.error }
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'shop_part_cancel',
    targetTable: 'seller_orders',
    targetId: partId,
    beforeState: { fulfillment_status: 'to_ship' },
    afterState: { fulfillment_status: 'canceled', refunded_cents: res.refundCents, reason },
  })
  refresh()
  return { ok: true, message: 'Canceled and Refunded.' }
}
