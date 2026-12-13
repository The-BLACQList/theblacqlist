// POST /api/checkout (ticket 226): the cart becomes a pending order and a
// hosted Stripe Checkout Session (lib/marketplace/orders/checkout.ts).
// Signed out, it is a guest checkout while ORDER_LINK_SECRET is set
// (guestLink.ts), with a tighter per-IP limit; otherwise 401 as before.
//
//   200 { data: { url, publicRef } }  send the browser to url (Stripe's page)
//   409 { error, code, data: { view } } CART_CHANGED or SOLD_OUT: show view
//   400 validation, EMPTY_CART, DIGITAL_CONSENT_REQUIRED, TOO_MANY_LINES,
//       GUEST_LINE_CAP, TURNSTILE_FAILED
//   401 signed out with guest checkout closed, 404 while the Shop is not
//   selling, 429, 503
//
// Card details never touch this route: PCI SAQ A, hosted Checkout only.
//
// Shop sweep M6. Each checkout holds stock for about 46 minutes, and a guest
// has no account to stop. A guest now passes Turnstile (when it is set up),
// starts 5 checkouts per IP in 45 minutes (so about 5 holds open at once),
// and buys up to GUEST_MAX_LINE_QUANTITY of each item. Stripe needs a
// session to run 30 minutes or more, so the hold itself can't be shorter.

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { cartJson, invalid, openCartRequest, readJson } from '@/lib/marketplace/cart/api'
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '@/lib/marketplace/cart/constants'
import { startCheckout } from '@/lib/marketplace/orders/checkout'
import { guestCheckoutOpen } from '@/lib/marketplace/orders/guestLink'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { TURNSTILE_ERROR, verifyTurnstileToken } from '@/lib/security/turnstile'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Guest checkouts per IP in GUEST_WINDOW_SECONDS: each one holds stock. */
const GUEST_LIMIT = 5
const GUEST_WINDOW_SECONDS = 45 * 60
/** A guest buys up to this many of each item; signed in, MAX_LINE_QUANTITY. */
export const GUEST_MAX_LINE_QUANTITY = 5

const bodySchema = z.object({
  lines: z
    .array(z.object({ variantId: z.string().uuid(), quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY) }))
    .min(1)
    .max(MAX_CART_LINES),
  totalCents: z.number().int().min(0),
  consentTerms: z.literal(true),
  consentDigital: z.boolean().optional(),
  turnstileToken: z.string().max(4096).optional(),
})

const MESSAGES = {
  CART_CHANGED: 'Your cart changed. Please check it and try again.',
  SOLD_OUT: 'Something in your cart just sold out. Please check it and try again.',
  EMPTY_CART: 'Your cart is empty.',
  DIGITAL_CONSENT_REQUIRED: 'Please tick the digital items box to continue.',
  TOO_MANY_LINES: 'Your cart has too many items for one checkout.',
  CHECKOUT_FAILED: 'We could not start checkout. Please try again.',
  GUEST_LINE_CAP: `As a guest you can buy up to ${GUEST_MAX_LINE_QUANTITY} of each item. Sign in to buy more.`,
} as const

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  const guest = !ctx.userId
  if (guest && !guestCheckoutOpen()) return cartJson(401, 'Sign in to check out.', 'AUTH_REQUIRED')
  if (!guest && !ctx.email) return cartJson(401, 'Sign in to check out.', 'AUTH_REQUIRED')
  const parsed = bodySchema.safeParse(await readJson(req))
  if (!parsed.success) return invalid(parsed.error)

  const { turnstileToken, ...request } = parsed.data

  if (guest) {
    if (request.lines.some((l) => l.quantity > GUEST_MAX_LINE_QUANTITY)) {
      return cartJson(400, MESSAGES.GUEST_LINE_CAP, 'GUEST_LINE_CAP')
    }
    const ip = getClientIp(req.headers)
    if (!(await verifyTurnstileToken(turnstileToken, ip))) {
      return cartJson(400, TURNSTILE_ERROR, 'TURNSTILE_FAILED')
    }
    const allowed = await checkRateLimit({
      bucket: 'checkout',
      identifier: `guest-order:${ip}`,
      limit: GUEST_LIMIT,
      windowSeconds: GUEST_WINDOW_SECONDS,
    })
    if (!allowed) return cartJson(429, 'Too many checkouts from here. Please wait a while and try again.', 'RATE_LIMITED')
  }

  try {
    const result = await startCheckout({
      supabase: ctx.supabase,
      service: createServiceClient(),
      userId: ctx.userId,
      email: ctx.email,
      request,
    })
    if (result.ok) {
      return NextResponse.json({ data: { url: result.url, publicRef: result.publicRef } }, { headers: { 'Cache-Control': 'no-store' } })
    }
    const body = { error: MESSAGES[result.code], code: result.code, ...('view' in result ? { data: { view: result.view } } : {}) }
    return NextResponse.json(body, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[checkout] failed:', err instanceof Error ? err.message : err)
    return cartJson(503, MESSAGES.CHECKOUT_FAILED, 'CHECKOUT_FAILED')
  }
}
