import 'server-only'

import { randomUUID } from 'node:crypto'

import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'

import { getReturnUrl } from '@/lib/env'
import { splitOrder } from '@/lib/marketplace/fees'
import { getCartForUser, quoteLines } from '@/lib/marketplace/cart/getCart'
import type { CartLine, CartView } from '@/lib/marketplace/cart/types'
import { stripe } from '@/lib/stripe/client'
import type { Database } from '@/lib/supabase/types'

import {
  DIGITAL_CONSENT_TEXT,
  HOLD_GRACE_MINUTES,
  SESSION_MINUTES,
  STRIPE_MAX_LINE_ITEMS,
  TAX_CODE_SHIPPING,
  TERMS_VERSION,
  orderPath,
  taxCodeFor,
} from './constants'
import { guestToken, GUEST_TOKEN_PARAM } from './guestLink'
import { newPublicRef } from './publicRef'

// Ticket 226. Check Out: the cart becomes a pending order and a
// Stripe Checkout Session, and its stock is held while the shopper pays.
//
//   1. Re-read the cart (225 normalizes it). Anything different from what
//      the shopper saw, or a missing consent box: stop, nothing is written.
//   2. Insert the pending order, one seller_orders row per shop and the item
//      snapshot, with the 8% split worked out (provisional: no tax, no fee).
//   3. Open the hosted Checkout Session. Card details only ever go to
//      Stripe's page (PCI SAQ A): no embedded mode, no Elements.
//   4. reserve_stock for the session. Sold out since step 1: expire the
//      session, cancel the order, answer 409 with the fresh cart.
//
// The webhook (webhook.ts) finishes the order once Stripe says it is paid.
//
// Guest checkout (no userId): the cart is the lines the browser sent,
// priced fresh with quoteLines, the order has no profile_id and an empty
// email until Stripe's page collects one (the webhook fills it in), and
// Stripe sends the shopper back with the order's link token (guestLink.ts).

type Service = SupabaseClient<Database>

export interface CheckoutRequest {
  /** The lines the shopper saw, saved lines left out. */
  lines: { variantId: string; quantity: number }[]
  /** Items plus shipping as the shopper saw it. */
  totalCents: number
  consentTerms: true
  consentDigital?: boolean
}

export type CheckoutResult =
  | { ok: true; url: string; publicRef: string }
  | { ok: false; status: 409; code: 'CART_CHANGED' | 'SOLD_OUT'; view: CartView }
  | { ok: false; status: 400; code: 'EMPTY_CART' | 'DIGITAL_CONSENT_REQUIRED' | 'TOO_MANY_LINES' }
  | { ok: false; status: 503; code: 'CHECKOUT_FAILED' }

function sameLines(view: CartView, lines: CheckoutRequest['lines']): boolean {
  const key = (rows: { variantId: string; quantity: number }[]) =>
    rows
      .map((l) => `${l.variantId}:${l.quantity}`)
      .sort()
      .join('|')
  return key(view.shops.flatMap((s) => s.lines)) === key(lines)
}

/** Ends a pending session of ours: expire at Stripe, then free the holds. */
export async function abandonSession(service: Service, sessionId: string): Promise<void> {
  let expired = false
  try {
    await stripe.checkout.sessions.expire(sessionId)
    expired = true
  } catch {
    // Already expired, or completed in the meantime. Only an expired session
    // may be canceled here; a completed one belongs to the webhook.
    try {
      const s = await stripe.checkout.sessions.retrieve(sessionId)
      expired = s.status === 'expired'
    } catch {
      expired = false
    }
  }
  if (expired) await service.rpc('cancel_pending_order', { p_session: sessionId })
}

/**
 * A shopper who went to Stripe, came back and checks out again still has
 * the first session's holds. End those first, so their own hold doesn't
 * count against them and two open sessions can't both be paid.
 */
async function abandonEarlierSessions(service: Service, userId: string): Promise<void> {
  const { data } = await service
    .from('orders')
    .select('stripe_checkout_session_id')
    .eq('profile_id', userId)
    .eq('status', 'pending')
    .not('stripe_checkout_session_id', 'is', null)
  for (const o of data ?? []) {
    if (o.stripe_checkout_session_id) await abandonSession(service, o.stripe_checkout_session_id)
  }
  // A checkout that died before Stripe answered leaves a pending order with
  // no session. No one can pay it; after a couple of minutes it goes.
  await service
    .from('orders')
    .delete()
    .eq('profile_id', userId)
    .eq('status', 'pending')
    .is('stripe_checkout_session_id', null)
    .lt('created_at', new Date(Date.now() - 2 * 60_000).toISOString())
}

const httpsImage = (line: CartLine): string[] =>
  line.image && /^https:\/\//.test(line.image.src) ? [line.image.src] : []

interface PendingOrder {
  id: string
  publicRef: string
  /** order_items.id per variant id. */
  itemIds: Map<string, string>
  /** seller_orders.id per listing id. */
  partIds: Map<string, string>
}

async function insertPendingOrder(
  service: Service,
  args: { userId: string | null; email: string | null; view: CartView; digital: boolean }
): Promise<PendingOrder> {
  const { view } = args
  const variantIds = view.shops.flatMap((s) => s.lines.map((l) => l.variantId))
  const { data: variants, error: vErr } = await service
    .from('product_variants')
    .select('id, product_id')
    .in('id', variantIds)
  if (vErr) throw new Error('checkout: variant read failed')
  const productByVariant = new Map((variants ?? []).map((v) => [v.id, v.product_id]))
  const productIds = [...new Set(productByVariant.values())]
  const { data: products, error: pErr } = await service
    .from('marketplace_products')
    .select('id, cover_image_url')
    .in('id', productIds)
  if (pErr) throw new Error('checkout: product read failed')
  const coverByProduct = new Map((products ?? []).map((p) => [p.id, p.cover_image_url]))

  const split = splitOrder(
    view.shops.map((s) => ({ listingId: s.listingId, itemsCents: s.subtotalCents, shippingCents: s.shippingCents, taxCents: 0 })),
    0
  )

  const id = randomUUID()
  let publicRef = ''
  for (let attempt = 0; attempt < 5; attempt++) {
    publicRef = newPublicRef()
    const { error } = await service.from('orders').insert({
      id,
      public_ref: publicRef,
      profile_id: args.userId,
      // A guest's email arrives with checkout.session.completed.
      email: args.email ?? '',
      transfer_group: id,
      items_cents: view.subtotalCents,
      shipping_cents: view.shippingCents,
      tax_cents: 0,
      total_cents: view.totalCents,
      digital_consent_at: args.digital ? new Date().toISOString() : null,
      terms_version: TERMS_VERSION,
    })
    if (!error) break
    // 23505 on public_ref: a one-in-a-trillion clash. Anything else is real.
    if (error.code !== '23505' || attempt === 4) throw new Error(`checkout: order insert failed (${error.code})`)
  }

  const partIds = new Map<string, string>()
  const parts = split.shops.map((s) => {
    const partId = randomUUID()
    partIds.set(s.listingId, partId)
    return {
      id: partId,
      order_id: id,
      listing_id: s.listingId,
      items_cents: s.itemsCents,
      shipping_cents: s.shippingCents,
      fee_bps: s.feeBps,
      fee_cents: s.feeCents,
      transfer_amount_cents: s.transferCents,
    }
  })
  const itemIds = new Map<string, string>()
  const items = view.shops.flatMap((shop) =>
    shop.lines.map((l) => {
      const itemId = randomUUID()
      itemIds.set(l.variantId, itemId)
      const productId = productByVariant.get(l.variantId) ?? null
      return {
        id: itemId,
        order_id: id,
        seller_order_id: partIds.get(shop.listingId)!,
        variant_id: l.variantId,
        product_id: productId,
        title: l.productName,
        variant_label: l.optionsLabel,
        unit_price_cents: l.unitCents,
        quantity: l.quantity,
        product_kind: l.productKind,
        image_path: productId ? (coverByProduct.get(productId) ?? null) : null,
      }
    })
  )

  const { error: partsErr } = await service.from('seller_orders').insert(parts)
  const { error: itemsErr } = partsErr ? { error: partsErr } : await service.from('order_items').insert(items)
  if (partsErr || itemsErr) {
    await service.from('orders').delete().eq('id', id)
    throw new Error('checkout: order parts insert failed')
  }
  return { id, publicRef, itemIds, partIds }
}

function sessionParams(args: {
  order: PendingOrder
  view: CartView
  /** Null for a guest: Stripe's page asks for it. */
  email: string | null
  digital: boolean
  physical: boolean
  expiresAt: number
}): Stripe.Checkout.SessionCreateParams {
  const { order, view } = args
  const lineItems: NonNullable<Stripe.Checkout.SessionCreateParams['line_items']> = []
  for (const shop of view.shops) {
    for (const l of shop.lines) {
      lineItems.push({
        quantity: l.quantity,
        price_data: {
          currency: 'usd',
          unit_amount: l.unitCents,
          tax_behavior: 'exclusive',
          product_data: {
            name: l.itemName.slice(0, 250),
            description: `From ${shop.name}`.slice(0, 500),
            images: httpsImage(l),
            tax_code: taxCodeFor(l.productKind),
            metadata: {
              kind: 'item',
              order_item_id: order.itemIds.get(l.variantId)!,
              variant_id: l.variantId,
              listing_id: shop.listingId,
            },
          },
        },
      })
    }
    // A shop with free (or no) shipping adds no line: Stripe refuses $0
    // lines only in some modes, and a $0 line is noise on the receipt.
    if (shop.shippingCents > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: shop.shippingCents,
          tax_behavior: 'exclusive',
          product_data: {
            name: `Shipping From ${shop.name}`.slice(0, 250),
            tax_code: TAX_CODE_SHIPPING,
            metadata: {
              kind: 'shipping',
              seller_order_id: order.partIds.get(shop.listingId)!,
              listing_id: shop.listingId,
            },
          },
        },
      })
    }
  }

  const metadata = { purpose: 'order', order_id: order.id, public_ref: order.publicRef }
  const baseUrl = getReturnUrl()
  return {
    mode: 'payment',
    // Card only, unlike jobPostingCheckout, which lets Stripe choose: a card
    // payment is settled when checkout.session.completed arrives, so the
    // webhook never sees an unpaid "completed" order (no async methods to
    // wait on), and saved cards and Link are out of scope (ticket 226).
    payment_method_types: ['card'],
    line_items: lineItems,
    automatic_tax: { enabled: true },
    ...(args.physical ? { shipping_address_collection: { allowed_countries: ['US'] } } : {}),
    // The Terms and digital boxes are ticked on our cart page before this
    // (consent_collection would need a Terms URL in the Stripe Dashboard and
    // can't carry the digital wording). Stripe's page repeats the digital line.
    ...(args.digital ? { custom_text: { submit: { message: DIGITAL_CONSENT_TEXT } } } : {}),
    ...(args.email ? { customer_email: args.email } : {}),
    client_reference_id: order.id,
    expires_at: args.expiresAt,
    success_url: `${baseUrl}${orderPath(order.publicRef)}?placed=1${args.email ? '' : `&${GUEST_TOKEN_PARAM}=${guestToken(order.publicRef)}`}`,
    cancel_url: `${baseUrl}/cart?canceled=1`,
    metadata,
    payment_intent_data: {
      transfer_group: order.id,
      statement_descriptor_suffix: 'SHOP',
      metadata,
    },
  }
}

export async function startCheckout(args: {
  supabase: SupabaseClient<Database>
  service: Service
  /** Null for guest checkout (the caller checked guestCheckoutOpen). */
  userId: string | null
  email: string | null
  request: CheckoutRequest
}): Promise<CheckoutResult> {
  const { supabase, service, request } = args
  const userId = args.userId
  const email = userId ? args.email : null
  // A guest's cart is what their browser sent, priced fresh.
  const readCart = async () =>
    userId
      ? getCartForUser(supabase, userId)
      : (await quoteLines(request.lines.map((l) => ({ ...l, savedForLater: false })))).view

  if (userId) await abandonEarlierSessions(service, userId)

  const view = await readCart()
  if (view.notices.length > 0 || !sameLines(view, request.lines) || view.totalCents !== request.totalCents) {
    return { ok: false, status: 409, code: 'CART_CHANGED', view }
  }
  if (view.shops.length === 0) return { ok: false, status: 400, code: 'EMPTY_CART' }

  const allLines = view.shops.flatMap((s) => s.lines)
  const digital = allLines.some((l) => l.productKind === 'digital')
  const physical = allLines.some((l) => l.productKind === 'physical')
  if (digital && request.consentDigital !== true) return { ok: false, status: 400, code: 'DIGITAL_CONSENT_REQUIRED' }
  const stripeLines = allLines.length + view.shops.filter((s) => s.shippingCents > 0).length
  if (stripeLines > STRIPE_MAX_LINE_ITEMS) return { ok: false, status: 400, code: 'TOO_MANY_LINES' }

  const order = await insertPendingOrder(service, { userId, email, view, digital })

  const now = Date.now()
  const expiresAt = Math.floor(now / 1000) + SESSION_MINUTES * 60
  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.create(
      sessionParams({ order, view, email, digital, physical, expiresAt }),
      { idempotencyKey: `order-${order.id}` }
    )
    if (!session.url) throw new Error('no session url')
  } catch (err) {
    console.error('[checkout] Stripe session create failed:', err instanceof Error ? err.message : err)
    // Nothing was reserved and no one can pay: the pending rows go.
    await service.from('orders').delete().eq('id', order.id)
    return { ok: false, status: 503, code: 'CHECKOUT_FAILED' }
  }

  const { error: linkErr } = await service
    .from('orders')
    .update({ stripe_checkout_session_id: session.id })
    .eq('id', order.id)
  if (linkErr) {
    await stripe.checkout.sessions.expire(session.id).catch(() => undefined)
    await service.from('orders').delete().eq('id', order.id)
    return { ok: false, status: 503, code: 'CHECKOUT_FAILED' }
  }

  const holdUntil = new Date((expiresAt + HOLD_GRACE_MINUTES * 60) * 1000).toISOString()
  const { error: holdErr } = await service.rpc('reserve_stock', {
    p_session: session.id,
    p_lines: allLines.map((l) => ({ variant_id: l.variantId, quantity: l.quantity })),
    p_expires: holdUntil,
  })
  if (holdErr) {
    await abandonSession(service, session.id)
    if (holdErr.message === 'insufficient_stock') {
      // The fresh cart lowers or drops the lines that just sold, with notices.
      return { ok: false, status: 409, code: 'SOLD_OUT', view: await readCart() }
    }
    console.error('[checkout] reserve_stock failed:', holdErr.code)
    return { ok: false, status: 503, code: 'CHECKOUT_FAILED' }
  }

  return { ok: true, url: session.url, publicRef: order.publicRef }
}
