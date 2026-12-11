'use server'

// Ticket 227: the buttons on a seller's Shop Orders (/dashboard/orders) and on
// a shopper's order page (/orders/[ref]).
//
// Who may press them is checked here, with the signed-in user: the seller
// owns the page the part belongs to; the shopper owns the order. The writes
// then go through the SECURITY DEFINER functions with the service role, which
// enforce the state rules again (to_ship, dates, not paid out).

import { revalidatePath } from 'next/cache'

import { easternDate } from '@/lib/marketplace/orders/businessDays'
import { orderPath } from '@/lib/marketplace/orders/constants'
import { emailDelayNotice, emailShipped, refundPart } from '@/lib/marketplace/orders/parts'
import { NEW_SELLER_HOLD_DAYS, isCarrier, normalizeTracking, revisedDateProblem } from '@/lib/marketplace/fulfilment'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export type ShopOrderState = { ok: true; message: string } | { error: string } | null

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_FOUND = 'Order not found.'
const SOMETHING_WRONG = 'Something went wrong. Please try again.'
const str = (fd: FormData, k: string) => fd.get(k)?.toString().trim() ?? ''

interface OwnedPart {
  id: string
  listing_id: string
  ship_by: string | null
  revised_ship_by: string | null
  fulfillment_status: string
  order: { id: string; public_ref: string; email: string; profile_id: string | null }
}

/** The part, when the signed-in user owns its page ('seller') or its order ('buyer'). */
async function ownedPart(partId: string, as: 'seller' | 'buyer'): Promise<OwnedPart | null> {
  if (!UUID.test(partId)) return null
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const service = createServiceClient()
  const { data: part } = await service
    .from('seller_orders')
    .select('id, listing_id, ship_by, revised_ship_by, fulfillment_status, orders!inner(id, public_ref, email, profile_id)')
    .eq('id', partId)
    .maybeSingle()
  if (!part) return null
  const order = part.orders as unknown as OwnedPart['order']
  if (as === 'buyer') {
    if (order.profile_id !== user.id) return null
  } else {
    // The owner check runs on the session client, under RLS.
    const { data: listing } = await supabase
      .from('listings')
      .select('id')
      .eq('id', part.listing_id)
      .eq('owner_user_id', user.id)
      .is('deleted_at', null)
      .maybeSingle()
    if (!listing) return null
  }
  return { ...part, order }
}

function refreshSeller() {
  revalidatePath('/dashboard/orders')
}

// ─── Seller ──────────────────────────────────────────────────────────────────

export async function markShippedAction(_prev: unknown, fd: FormData): Promise<ShopOrderState> {
  const part = await ownedPart(str(fd, 'seller_order_id'), 'seller')
  if (!part) return { error: NOT_FOUND }
  const carrier = str(fd, 'carrier')
  if (!isCarrier(carrier)) return { error: 'Pick a Carrier.' }
  const tracking = normalizeTracking(str(fd, 'tracking'))
  if (!tracking) return { error: 'Enter the Tracking Number: 8 to 40 Letters and Numbers.' }
  if (part.fulfillment_status !== 'to_ship') return { error: 'This Order Is Not Waiting to Ship.' }

  const service = createServiceClient()
  const { data: changed, error } = await service.rpc('ship_seller_order', {
    p_seller_order_id: part.id,
    p_carrier: carrier,
    p_tracking: tracking,
    p_new_hold_days: NEW_SELLER_HOLD_DAYS,
  })
  if (error) {
    console.error(`[orders] ship ${part.id} failed (${error.code})`)
    return { error: SOMETHING_WRONG }
  }
  if (!changed) return { error: 'This Order Is Not Waiting to Ship.' }
  await emailShipped(service, { listing_id: part.listing_id, order: part.order }, carrier, tracking)
  refreshSeller()
  revalidatePath(orderPath(part.order.public_ref))
  return { ok: true, message: 'Marked Shipped. We Emailed the Shopper the Tracking Number.' }
}

export async function setRevisedShipByAction(_prev: unknown, fd: FormData): Promise<ShopOrderState> {
  const part = await ownedPart(str(fd, 'seller_order_id'), 'seller')
  if (!part || !part.ship_by) return { error: NOT_FOUND }
  if (part.fulfillment_status !== 'to_ship') return { error: 'This Order Is Not Waiting to Ship.' }
  const date = str(fd, 'revised_ship_by')
  const today = easternDate(new Date())
  const problem = revisedDateProblem({ ship_by: part.ship_by, revised_ship_by: part.revised_ship_by }, date, today)
  if (problem) return { error: problem }

  const service = createServiceClient()
  const { data: changed, error } = await service.rpc('set_revised_ship_by', {
    p_seller_order_id: part.id,
    p_date: date,
    p_today: today,
  })
  if (error) {
    console.error(`[orders] revise ${part.id} failed (${error.code})`)
    return { error: SOMETHING_WRONG }
  }
  if (!changed) return { error: 'This Date Can No Longer Be Changed.' }

  // The shopper hears at once (shipping policy §5). Claimed first so the
  // cron never sends a second one; if the send fails the claim is undone and
  // the cron sends it on its next run.
  const { data: claimed } = await service
    .from('seller_orders')
    .update({ delay_notice_sent_at: new Date().toISOString() })
    .eq('id', part.id)
    .is('delay_notice_sent_at', null)
    .select('id')
  if (claimed && claimed.length > 0) {
    try {
      await emailDelayNotice(service, { listing_id: part.listing_id, ship_by: part.ship_by, order: part.order }, date)
    } catch (err) {
      console.error(`[orders] delay notice ${part.id} failed:`, err instanceof Error ? err.message : err)
      await service.from('seller_orders').update({ delay_notice_sent_at: null }).eq('id', part.id)
    }
  }
  refreshSeller()
  revalidatePath(orderPath(part.order.public_ref))
  return { ok: true, message: 'New Ship Date Saved. We Told the Shopper.' }
}

// ─── Shopper ─────────────────────────────────────────────────────────────────

/** "Cancel for a Full Refund", offered once the delay notice has gone out. */
export async function cancelForRefundAction(_prev: unknown, fd: FormData): Promise<ShopOrderState> {
  const part = await ownedPart(str(fd, 'seller_order_id'), 'buyer')
  if (!part) return { error: NOT_FOUND }
  const service = createServiceClient()
  const { data: row } = await service
    .from('seller_orders')
    .select('delay_notice_sent_at, fulfillment_status')
    .eq('id', part.id)
    .maybeSingle()
  if (!row?.delay_notice_sent_at || row.fulfillment_status !== 'to_ship') {
    return { error: 'This Part of Your Order Can No Longer Be Canceled Here.' }
  }
  const res = await refundPart(service, part.id, 'buyer_delay')
  revalidatePath(orderPath(part.order.public_ref))
  if (!res.ok) return { error: res.error }
  return { ok: true, message: 'Canceled. Your Refund Is on Its Way.' }
}

export async function markDeliveredAction(_prev: unknown, fd: FormData): Promise<ShopOrderState> {
  const part = await ownedPart(str(fd, 'seller_order_id'), 'buyer')
  if (!part) return { error: NOT_FOUND }
  const service = createServiceClient()
  const { data } = await service
    .from('seller_orders')
    .update({ fulfillment_status: 'delivered', delivered_at: new Date().toISOString() })
    .eq('id', part.id)
    .eq('fulfillment_status', 'shipped')
    .select('id')
  if (!data || data.length === 0) return { error: 'This Part Is Not Marked Shipped.' }
  await service
    .from('order_events')
    .insert({ order_id: part.order.id, seller_order_id: part.id, kind: 'delivered', detail: { by: 'buyer' } })
  revalidatePath(orderPath(part.order.public_ref))
  refreshSeller()
  return { ok: true, message: 'Marked Delivered. Thank You.' }
}
