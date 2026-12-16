import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { getReturnUrl } from '@/lib/env'

import { orderPath } from './constants'

// Guest checkout (226 follow-up, needed by the 229 rehearsal). A shopper who
// checks out signed out gets an order with no profile_id, and every link to
// it (Stripe's return, the receipt and every later email) carries ?t=, an
// HMAC of the order's public ref. The order page, downloads and the buyer
// buttons accept that token in place of a sign-in, for orders with no
// profile_id and no others: a signed-in shopper's order still needs their
// sign-in, so a forwarded email opens nothing.
//
// ORDER_LINK_SECRET is server-only and never logged. Unset, guest checkout
// is closed (Check Out asks for a sign-in, as before) and no token is valid.
// Rotating it breaks the links already sent, so rotate only on a leak.

export const GUEST_TOKEN_PARAM = 't'
export const GUEST_TOKEN_FIELD = 'guest_token'

const TOKEN_LENGTH = 32

function secret(): string {
  return process.env.ORDER_LINK_SECRET ?? ''
}

export function guestCheckoutOpen(): boolean {
  return secret().length >= 32
}

/** The token for one order, or '' while guest checkout is closed. */
export function guestToken(publicRef: string): string {
  if (!guestCheckoutOpen()) return ''
  return createHmac('sha256', secret()).update(`bq-guest-order:v1:${publicRef}`).digest('base64url').slice(0, TOKEN_LENGTH)
}

export function guestTokenValid(publicRef: string, token: string | null | undefined): boolean {
  // base64url only: a multibyte token has a different byte length and
  // timingSafeEqual would throw (a 500) instead of saying no.
  if (!token || token.length !== TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) return false
  const want = guestToken(publicRef)
  if (!want) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(want))
}

/** Whether this order may be opened with this token: a guest order and a good token. */
export function guestMayOpen(order: { public_ref: string; profile_id: string | null }, token: string | null | undefined): boolean {
  return order.profile_id === null && guestTokenValid(order.public_ref, token)
}

/**
 * Whether this shopper may act on the order: its signed-in owner, or, for a
 * guest order, whoever holds its link token.
 */
export function buyerMayAct(
  order: { public_ref: string; profile_id: string | null },
  userId: string | null,
  token?: string | null
): boolean {
  if (userId && order.profile_id === userId) return true
  return guestMayOpen(order, token)
}

/** The order page path, with the token for a guest order. */
export function buyerOrderPath(order: { public_ref: string; profile_id: string | null }): string {
  const path = orderPath(order.public_ref)
  const token = order.profile_id === null ? guestToken(order.public_ref) : ''
  return token ? `${path}?${GUEST_TOKEN_PARAM}=${token}` : path
}

/** The full link for buyer emails. */
export function buyerOrderUrl(order: { public_ref: string; profile_id: string | null }): string {
  return `${getReturnUrl()}${buyerOrderPath(order)}`
}
