import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { sendEmail } from '@/lib/email/resend'
import {
  DelayNoticeEmail,
  OrderShippedEmail,
  PartCanceledEmail,
  SellerLateEmail,
  SellerPartCanceledEmail,
  ShipReminderEmail,
  delayNoticeSubject,
  orderShippedSubject,
  partCanceledSubject,
  sellerLateSubject,
  sellerPartCanceledSubject,
  shipReminderSubject,
  type CancelReason,
} from '@/lib/email/templates/shop-fulfilment'
import { OrderHeldEmail, orderHeldSubject } from '@/lib/email/templates/shop-order'
import { getAppUrl } from '@/lib/env'
import { autoCancelDate, carrierLabel, trackingUrl } from '@/lib/marketplace/fulfilment'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import { stripe } from '@/lib/stripe/client'
import type { Database } from '@/lib/supabase/types'

import { formatShipBy } from './businessDays'
import { orderPath } from './constants'

// Ticket 227. One seller's part of an order: refunding it, and the emails
// shipping sends. Shared by the seller and shopper actions and the cron job.

type Service = SupabaseClient<Database>

/** Orders whose money is still with us. */
export const LIVE_ORDER = ['paid', 'partially_refunded'] as const

export type PartResult = { ok: true; refundCents: number } | { ok: false; error: string }

const PART_COLS =
  'id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_cents, stripe_fee_share_cents, fulfillment_status, transfer_status, refund_id'

/**
 * Cancel one unshipped part and refund the shopper its items, shipping and
 * tax. Safe to run twice: an earlier refund for the part is found at Stripe
 * (metadata) and reused, and cancel_seller_order does nothing the second
 * time. The other shops' parts are not touched.
 *
 * Fees: The BLACQList keeps its fee and the card processing share on a
 * refund (fees-and-payouts §7). There is no payout for the part, so the
 * seller owes them; cancel_seller_order records the amount and ticket 228
 * takes it from a later payout.
 */
export async function refundPart(service: Service, partId: string, reason: CancelReason): Promise<PartResult> {
  const { data: part, error } = await service.from('seller_orders').select(PART_COLS).eq('id', partId).maybeSingle()
  if (error || !part) return { ok: false, error: 'Order not found.' }
  if (part.fulfillment_status !== 'to_ship') return { ok: false, error: 'This order has already shipped or closed.' }
  if (part.transfer_status === 'paid') return { ok: false, error: 'This order was already paid out.' }

  const { data: order } = await service
    .from('orders')
    .select('id, public_ref, email, status, stripe_payment_intent_id')
    .eq('id', part.order_id)
    .maybeSingle()
  if (!order?.stripe_payment_intent_id || !(LIVE_ORDER as readonly string[]).includes(order.status)) {
    return { ok: false, error: 'This order cannot be refunded here.' }
  }

  const amount = part.items_cents + part.shipping_cents + part.tax_cents
  let refundId: string | null = part.refund_id
  try {
    if (!refundId && amount > 0) {
      const earlier = await stripe.refunds.list({ payment_intent: order.stripe_payment_intent_id, limit: 100 })
      const match = earlier.data.find(
        (r) => r.metadata?.seller_order_id === part.id && r.status !== 'failed' && r.status !== 'canceled'
      )
      const refund =
        match ??
        (await stripe.refunds.create(
          {
            payment_intent: order.stripe_payment_intent_id,
            amount,
            reason: 'requested_by_customer',
            metadata: { seller_order_id: part.id, order_id: order.id, public_ref: order.public_ref, cancel_reason: reason },
          },
          { idempotencyKey: `refund:${part.id}` }
        ))
      refundId = refund.id
    }
  } catch (err) {
    console.error(`[order] refund for ${part.id} failed:`, err instanceof Error ? err.message : err)
    return { ok: false, error: 'The refund did not go through. Please try again.' }
  }

  const { data: changed, error: rpcErr } = await service.rpc('cancel_seller_order', {
    p_seller_order_id: part.id,
    p_reason: reason,
    p_refund_id: refundId ?? '',
    p_refunded_cents: amount,
  })
  if (rpcErr) {
    // The refund stands; the next try finds it at Stripe and finishes.
    console.error(`[order] cancel_seller_order ${part.id} failed (${rpcErr.code}) after refund ${refundId}`)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
  if (!changed) {
    // It shipped (or was paid out) while we refunded. Money went back to the
    // shopper for a part that is on its way: hold the order for a person.
    await service.rpc('set_order_hold', {
      p_order_id: order.id,
      p_hold: true,
      p_reason: `refund ${refundId} raced shipping on ${part.id}`.slice(0, 500),
    })
    await alertAdmins(order.public_ref, `Refunded a part that shipped at the same time (${part.id}).`, order.id)
    return { ok: false, error: 'This order changed while we were refunding it. Our team will look.' }
  }

  const orderUrl = `${getAppUrl()}${orderPath(order.public_ref)}`
  const contact = await sellerContact(service, part.listing_id).catch(() => ({ email: null, shopName: 'A Shop' }))
  await safely('canceled email (shopper)', () =>
    sendEmail({
      to: order.email,
      subject: partCanceledSubject(contact.shopName),
      react: PartCanceledEmail({ shopName: contact.shopName, publicRef: order.public_ref, reason, refundCents: amount, orderUrl }),
    })
  )
  if (contact.email) {
    await safely('canceled email (seller)', () =>
      sendEmail({
        to: contact.email!,
        subject: sellerPartCanceledSubject(order.public_ref),
        react: SellerPartCanceledEmail({
          shopName: contact.shopName,
          publicRef: order.public_ref,
          reason,
          owedCents: part.fee_cents + part.stripe_fee_share_cents,
          siteUrl: getAppUrl(),
        }),
      })
    )
  }
  return { ok: true, refundCents: amount }
}

// ─── Emails ──────────────────────────────────────────────────────────────────

interface PartRef {
  listing_id: string
  order: { public_ref: string; email: string }
}

/** "Your order from X has shipped", with the carrier's tracking link. */
export async function emailShipped(service: Service, p: PartRef, carrier: string, tracking: string): Promise<void> {
  const { shopName } = await sellerContact(service, p.listing_id).catch(() => ({ shopName: 'A Shop' }))
  await safely('shipped email', () =>
    sendEmail({
      to: p.order.email,
      subject: orderShippedSubject(shopName),
      react: OrderShippedEmail({
        shopName,
        publicRef: p.order.public_ref,
        carrier: carrierLabel(carrier),
        trackingNumber: tracking,
        trackingUrl: trackingUrl(carrier, tracking),
        orderUrl: `${getAppUrl()}${orderPath(p.order.public_ref)}`,
      }),
    })
  )
}

/**
 * The delay notice (shipping policy §5). Throws when the send fails, so the
 * caller can un-claim it and try again: this one must reach the shopper.
 */
export async function emailDelayNotice(
  service: Service,
  p: PartRef & { ship_by: string },
  revisedShipBy: string | null
): Promise<void> {
  const { shopName } = await sellerContact(service, p.listing_id)
  await sendEmail({
    to: p.order.email,
    subject: delayNoticeSubject(shopName),
    react: DelayNoticeEmail({
      shopName,
      revisedDate: revisedShipBy ? formatShipBy(revisedShipBy) : null,
      autoCancelDate: formatShipBy(autoCancelDate(p.ship_by)),
      orderUrl: `${getAppUrl()}${orderPath(p.order.public_ref)}`,
    }),
  })
}

/** The seller's note that the delay notice went out. Best effort. */
export async function emailSellerLate(service: Service, p: PartRef & { ship_by: string }): Promise<void> {
  await safely('late email', async () => {
    const { email, shopName } = await sellerContact(service, p.listing_id)
    if (!email) return
    await sendEmail({
      to: email,
      subject: sellerLateSubject(p.order.public_ref),
      react: SellerLateEmail({
        shopName,
        publicRef: p.order.public_ref,
        shipBy: formatShipBy(p.ship_by),
        autoCancelDate: formatShipBy(autoCancelDate(p.ship_by)),
        siteUrl: getAppUrl(),
      }),
    })
  })
}

/** The seller's reminder. Throws when the send fails (the caller un-claims). */
export async function emailShipReminder(service: Service, p: PartRef & { ship_by: string }): Promise<boolean> {
  const { email, shopName } = await sellerContact(service, p.listing_id)
  if (!email) return false
  const shipBy = formatShipBy(p.ship_by)
  await sendEmail({
    to: email,
    subject: shipReminderSubject(p.order.public_ref, shipBy),
    react: ShipReminderEmail({ shopName, publicRef: p.order.public_ref, shipBy, siteUrl: getAppUrl() }),
  })
  return true
}

export async function alertAdmins(publicRef: string, reason: string, orderId: string): Promise<void> {
  const to = adminNotificationRecipients()
  if (to.length === 0) {
    console.error(`[order] ${publicRef} needs a person and there are no admin recipients: ${reason}`)
    return
  }
  await safely('admin alert', () =>
    sendEmail({ to, subject: orderHeldSubject(publicRef), react: OrderHeldEmail({ publicRef, reason, orderId }) })
  )
}

export async function safely(what: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run()
  } catch (err) {
    console.error(`[order] ${what} failed:`, err instanceof Error ? err.message : err)
  }
}
