import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'

import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { sendEmail } from '@/lib/email/resend'
import {
  OrderHeldEmail,
  OrderPlacedEmail,
  SellerNewOrderEmail,
  newOrderSubject,
  orderHeldSubject,
  orderPlacedSubject,
  type OrderEmailItem,
} from '@/lib/email/templates/shop-order'
import { getAppUrl } from '@/lib/env'
import { splitOrder } from '@/lib/marketplace/fees'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import { stripe } from '@/lib/stripe/client'
import type { Database, Json } from '@/lib/supabase/types'

import { addBusinessDays, formatShipBy } from './businessDays'
import { DIGITAL_RELEASE_DAYS } from './constants'
import { emailDigitalReady, grantDownloads } from './downloads'
import { buyerOrderUrl } from './guestLink'
import { alertAdmins } from './notify'

// Ticket 226. Stripe says a Checkout Session for an order is done.
//
// Order of work, so a redelivered event does nothing extra:
//   1. Every Stripe read first (session, line items, the charge's balance
//      transaction). Anything missing throws: the route records a
//      failed_webhooks row, answers 500, and Stripe retries.
//   2. Check the amounts against the pending order. A mismatch never stops
//      the order (the money is taken): it is flagged, its payouts frozen,
//      and an admin is emailed. Fail closed.
//   3. mark_order_paid locks the order row and returns false when it was
//      already paid: emails are sent only on the call that returned true.
//   4. Emails and the cart clean-up are best effort; a failure is logged and
//      never undoes the order.

type Service = SupabaseClient<Database>

export const DEFAULT_PROCESSING_DAYS = 3

/** Stripe's own processing fee on the charge, in cents. */
export function stripeFeeCents(bt: Stripe.BalanceTransaction): number {
  const details = bt.fee_details ?? []
  if (details.length === 0) return bt.fee
  return details.filter((d) => d.type === 'stripe_fee').reduce((sum, d) => sum + d.amount, 0)
}

function expanded<T extends { id: string }>(value: string | T | null | undefined): T | null {
  return value && typeof value === 'object' ? value : null
}

type Address = Stripe.Address
function addressLines(a: Address): string[] {
  return [a.line1, a.line2, [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(
    (l): l is string => !!l
  )
}

/** Waits between reads of a charge whose balance transaction is not there yet (8 s at most). */
export const CHARGE_READ_WAITS_MS = [1000, 2000, 5000]

export async function handleOrderCheckoutCompleted(
  service: Service,
  session: Stripe.Checkout.Session,
  eventId: string
): Promise<void> {
  const orderId = session.metadata?.order_id
  if (!orderId) throw new Error(`order session ${session.id} has no order_id`)

  const { data: order, error: orderErr } = await service
    .from('orders')
    .select('id, public_ref, profile_id, email, status, items_cents, shipping_cents, stripe_checkout_session_id')
    .eq('id', orderId)
    .maybeSingle()
  if (orderErr) throw new Error(`order ${orderId}: read failed`)
  // A paid session with no matching order won't fix itself: retrying for
  // Stripe's 3 days only delays the person who has to sort it out.
  if (!order || order.stripe_checkout_session_id !== session.id) {
    const ref = session.metadata?.public_ref ?? session.id
    console.error(`[order] paid session ${session.id} has no matching order ${orderId}`)
    await alertAdmins(
      ref,
      `Stripe says checkout ${session.id} was paid, but order ${orderId} ${order ? 'belongs to another checkout' : 'is not in the database'}. ` +
        `The shopper paid and has no order: refund them in Stripe or rebuild the order by hand.`,
      order?.id ?? orderId
    )
    return
  }
  // Already paid (or later): a redelivery. Nothing to do.
  if (order.status !== 'pending' && order.status !== 'canceled') return
  // Card only (checkout.ts), so a completed session is paid. Guard anyway.
  if (session.payment_status !== 'paid') return

  // ── 1. Stripe reads ────────────────────────────────────────────────────────
  // The charge's balance transaction is often not there yet when this event
  // lands (3 of 4 test orders on 2026-12-11). Stripe's retry can be minutes
  // to hours away, with the order showing pending, so read again a few times
  // first. Still missing: throw, and Stripe retries.
  let full: Stripe.Checkout.Session
  let pi: Stripe.PaymentIntent | null = null
  let charge: Stripe.Charge | null = null
  let bt: Stripe.BalanceTransaction | null = null
  for (let attempt = 0; ; attempt++) {
    full = await stripe.checkout.sessions.retrieve(session.id, {
      expand: ['payment_intent.latest_charge.balance_transaction'],
    })
    pi = expanded<Stripe.PaymentIntent>(full.payment_intent)
    charge = expanded<Stripe.Charge>(pi?.latest_charge)
    bt = expanded<Stripe.BalanceTransaction>(charge?.balance_transaction)
    if ((pi && charge && bt) || attempt >= CHARGE_READ_WAITS_MS.length) break
    await new Promise((resolve) => setTimeout(resolve, CHARGE_READ_WAITS_MS[attempt]))
  }
  if (!pi || !charge || !bt) throw new Error(`order ${orderId}: charge or balance transaction not ready`)
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
    limit: 100,
    expand: ['data.price.product'],
  })

  const [{ data: parts, error: partsErr }, { data: items, error: itemsErr }] = await Promise.all([
    service.from('seller_orders').select('id, listing_id, items_cents, shipping_cents').eq('order_id', orderId),
    service
      .from('order_items')
      .select('id, seller_order_id, variant_id, product_id, title, variant_label, unit_price_cents, quantity, product_kind')
      .eq('order_id', orderId),
  ])
  if (partsErr || itemsErr || !parts || !items) throw new Error(`order ${orderId}: parts read failed`)

  // ── 2. Checks ──────────────────────────────────────────────────────────────
  const problems: string[] = []
  const itemTax = new Map<string, number>()
  const shippingTax = new Map<string, number>()
  const itemById = new Map(items.map((i) => [i.id, i]))
  const partById = new Map(parts.map((p) => [p.id, p]))

  if (lineItems.has_more) problems.push('more than 100 Stripe lines')
  for (const li of lineItems.data) {
    const md = expanded<Stripe.Product>(li.price?.product as string | Stripe.Product | null)?.metadata ?? {}
    if (md.kind === 'item') {
      const item = md.order_item_id ? itemById.get(md.order_item_id) : undefined
      if (!item || li.quantity !== item.quantity || li.amount_subtotal !== item.unit_price_cents * item.quantity) {
        problems.push(`item line ${md.order_item_id ?? '?'} does not match`)
        continue
      }
      itemTax.set(item.id, li.amount_tax)
    } else if (md.kind === 'shipping') {
      const part = md.seller_order_id ? partById.get(md.seller_order_id) : undefined
      if (!part || li.amount_subtotal !== part.shipping_cents) {
        problems.push(`shipping line ${md.seller_order_id ?? '?'} does not match`)
        continue
      }
      shippingTax.set(part.id, li.amount_tax)
    } else {
      problems.push('a Stripe line we did not send')
    }
  }
  for (const i of items) if (!itemTax.has(i.id)) problems.push(`item ${i.id} missing at Stripe`)
  for (const p of parts) if (p.shipping_cents > 0 && !shippingTax.has(p.id)) problems.push(`shipping for ${p.id} missing at Stripe`)

  const taxCents = full.total_details?.amount_tax ?? 0
  const linesTax = [...itemTax.values(), ...shippingTax.values()].reduce((s, n) => s + n, 0)
  if (full.currency !== 'usd') problems.push(`currency ${full.currency}`)
  if (full.amount_subtotal !== order.items_cents + order.shipping_cents) {
    problems.push(`subtotal ${full.amount_subtotal} vs order ${order.items_cents + order.shipping_cents}`)
  }
  if (linesTax !== taxCents) problems.push(`line tax ${linesTax} vs session tax ${taxCents}`)
  if (full.amount_total !== (full.amount_subtotal ?? 0) + taxCents) problems.push(`total ${full.amount_total} is not subtotal plus tax`)

  // Ships-to: the address Stripe took against each physical item's states.
  const shipping = full.collected_information?.shipping_details ?? null
  const state = shipping?.address?.state ?? null
  const productIds = [...new Set(items.filter((i) => i.product_kind === 'physical' && i.product_id).map((i) => i.product_id!))]
  const { data: products } = productIds.length
    ? await service.from('marketplace_products').select('id, ships_to_override, shipping_profile_id').in('id', productIds)
    : { data: [] }
  const profileIds = [...new Set((products ?? []).map((p) => p.shipping_profile_id).filter((id): id is string => !!id))]
  const { data: profiles } = profileIds.length
    ? await service.from('shipping_profiles').select('id, ships_to, processing_days_max').in('id', profileIds)
    : { data: [] }
  const productById = new Map((products ?? []).map((p) => [p.id, p]))
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]))
  const hasPhysical = items.some((i) => i.product_kind === 'physical')
  if (hasPhysical && !state) problems.push('no shipping state')
  for (const i of items) {
    if (i.product_kind !== 'physical' || !i.product_id || !state) continue
    const p = productById.get(i.product_id)
    const shipsTo = p?.ships_to_override ?? (p?.shipping_profile_id ? profileById.get(p.shipping_profile_id)?.ships_to : null)
    if (shipsTo && !shipsTo.includes(state)) problems.push(`${i.title} does not ship to ${state}`)
  }

  // The split, with Stripe's tax and actual fee.
  const taxByPart = new Map<string, number>()
  for (const i of items) taxByPart.set(i.seller_order_id, (taxByPart.get(i.seller_order_id) ?? 0) + (itemTax.get(i.id) ?? 0))
  for (const [partId, tax] of shippingTax) taxByPart.set(partId, (taxByPart.get(partId) ?? 0) + tax)
  const split = splitOrder(
    parts.map((p) => ({ listingId: p.id, itemsCents: p.items_cents, shippingCents: p.shipping_cents, taxCents: taxByPart.get(p.id) ?? 0 })),
    stripeFeeCents(bt)
  )
  if (split.partsCents !== full.amount_total) problems.push(`parts ${split.partsCents} vs charge ${full.amount_total}`)

  const paidAt = new Date()
  const sellers = parts.map((p, n) => {
    const s = split.shops[n]!
    const partItems = items.filter((i) => i.seller_order_id === p.id)
    const physical = partItems.filter((i) => i.product_kind === 'physical')
    if (physical.length === 0) {
      return {
        id: p.id,
        tax_cents: s.taxCents,
        stripe_fee_share_cents: s.stripeFeeShareCents,
        transfer_amount_cents: s.transferCents,
        fulfillment_status: 'digital_ready',
        ship_by: null,
        release_after: new Date(paidAt.getTime() + DIGITAL_RELEASE_DAYS * 86_400_000).toISOString(),
      }
    }
    const days = Math.max(
      ...physical.map((i) => {
        const prod = i.product_id ? productById.get(i.product_id) : undefined
        const prof = prod?.shipping_profile_id ? profileById.get(prod.shipping_profile_id) : undefined
        return prof?.processing_days_max ?? DEFAULT_PROCESSING_DAYS
      })
    )
    return {
      id: p.id,
      tax_cents: s.taxCents,
      stripe_fee_share_cents: s.stripeFeeShareCents,
      transfer_amount_cents: s.transferCents,
      fulfillment_status: 'to_ship',
      ship_by: addBusinessDays(paidAt, days),
      release_after: null,
    }
  })

  const flagged = problems.length > 0
  const reason = flagged ? problems.slice(0, 5).join('; ').slice(0, 500) : null
  const address = shipping?.address
    ? {
        line1: shipping.address.line1,
        line2: shipping.address.line2,
        city: shipping.address.city,
        state: shipping.address.state,
        postal_code: shipping.address.postal_code,
        country: shipping.address.country,
      }
    : null
  const email = full.customer_details?.email ?? order.email

  // ── 3. Paid, once ──────────────────────────────────────────────────────────
  const { data: changed, error: paidErr } = await service.rpc('mark_order_paid', {
    p_order_id: orderId,
    p_payload: {
      payment_intent_id: pi.id,
      email,
      shipping_name: shipping?.name ?? null,
      shipping_address: address,
      tax_cents: taxCents,
      total_cents: full.amount_total ?? split.partsCents,
      needs_review: flagged,
      review_reason: reason,
      stripe_event_id: eventId,
      sellers,
      items: [...itemTax].map(([id, tax]) => ({ id, tax_cents: tax })),
    } as unknown as Json,
  })
  if (paidErr) throw new Error(`order ${orderId}: mark_order_paid failed (${paidErr.code})`)
  // Download grants (228). Safe to run twice, so a redelivery after a crash
  // here still makes them.
  const grantsMade = await grantDownloads(
    service,
    { id: orderId, public_ref: order.public_ref, email, profile_id: order.profile_id },
    { email: false }
  )
  if (!changed) return

  // ── 4. After: cart, emails, alert ──────────────────────────────────────────
  const { data: after } = await service.from('orders').select('needs_review, review_reason').eq('id', orderId).single()
  const held = after?.needs_review ?? flagged

  await clearOrderedLines(service, order.profile_id, items.map((i) => i.variant_id).filter((v): v is string => !!v))

  const emailItems = (partId: string): OrderEmailItem[] =>
    items
      .filter((i) => i.seller_order_id === partId)
      .map((i) => ({
        title: i.title,
        variantLabel: i.variant_label,
        quantity: i.quantity,
        lineCents: i.unit_price_cents * i.quantity,
        productKind: i.product_kind === 'digital' ? 'digital' : 'physical',
      }))
  const names = new Map<string, { email: string | null; shopName: string }>()
  for (const p of parts) names.set(p.id, await sellerContact(service, p.listing_id).catch(() => ({ email: null, shopName: 'A Shop' })))

  await safely('buyer email', () =>
    sendEmail({
      to: email,
      subject: orderPlacedSubject(order.public_ref),
      react: OrderPlacedEmail({
        publicRef: order.public_ref,
        shops: parts.map((p, n) => ({
          name: names.get(p.id)!.shopName,
          items: emailItems(p.id),
          shippingCents: p.shipping_cents,
          shipBy: sellers[n]!.ship_by ? formatShipBy(sellers[n]!.ship_by!) : null,
        })),
        itemsCents: order.items_cents,
        shippingCents: order.shipping_cents,
        taxCents,
        totalCents: full.amount_total ?? split.partsCents,
        orderUrl: buyerOrderUrl(order),
      }),
    })
  )

  // Held orders get their downloads email when the hold is released.
  if (grantsMade > 0 && !held) await emailDigitalReady(service, { id: orderId, public_ref: order.public_ref, email, profile_id: order.profile_id })

  for (const [n, p] of parts.entries()) {
    const contact = names.get(p.id)!
    if (!contact.email) continue
    const shipBy = sellers[n]!.ship_by
    await safely('seller email', () =>
      sendEmail({
        to: contact.email!,
        subject: newOrderSubject(order.public_ref),
        react: SellerNewOrderEmail({
          shopName: contact.shopName,
          publicRef: order.public_ref,
          items: emailItems(p.id),
          shippingCents: p.shipping_cents,
          shipTo: shipBy && shipping?.address ? { name: shipping.name ?? '', lines: addressLines(shipping.address) } : null,
          shipBy: shipBy ? formatShipBy(shipBy) : null,
          siteUrl: getAppUrl(),
        }),
      })
    )
  }

  if (held) {
    const to = adminNotificationRecipients()
    if (to.length > 0) {
      await safely('admin alert', () =>
        sendEmail({
          to,
          subject: orderHeldSubject(order.public_ref),
          react: OrderHeldEmail({ publicRef: order.public_ref, reason: after?.review_reason ?? reason ?? 'held', orderId }),
        })
      )
    } else {
      console.error(`[order] ${order.public_ref} held with no admin recipients: ${reason}`)
    }
  }
}

/** Stripe gave up on the session: free the holds, cancel if still pending. */
export async function handleOrderCheckoutExpired(service: Service, session: Stripe.Checkout.Session): Promise<void> {
  if (session.metadata?.purpose !== 'order') return
  const { error } = await service.rpc('cancel_pending_order', { p_session: session.id })
  if (error) throw new Error(`cancel_pending_order failed for ${session.id} (${error.code})`)
}

async function clearOrderedLines(service: Service, profileId: string | null, variantIds: string[]): Promise<void> {
  if (!profileId || variantIds.length === 0) return
  await safely('cart clean-up', async () => {
    const { data: cart } = await service.from('carts').select('id').eq('profile_id', profileId).maybeSingle()
    if (!cart) return
    await service
      .from('cart_items')
      .delete()
      .eq('cart_id', cart.id)
      .eq('saved_for_later', false)
      .in('variant_id', variantIds)
  })
}

async function safely(what: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run()
  } catch (err) {
    console.error(`[order] ${what} failed:`, err instanceof Error ? err.message : err)
  }
}
