// Guest checkout (226 follow-up): the order link token. A guest order (no
// profile_id) opens with its token; a signed-in shopper's order never does,
// so a forwarded email opens nothing. No secret, or a short one: closed.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  buyerMayAct,
  buyerOrderPath,
  buyerOrderUrl,
  guestCheckoutOpen,
  guestMayOpen,
  guestToken,
  guestTokenValid,
} from '@/lib/marketplace/orders/guestLink'

const REF = 'BQ-9S28BX00'
const OTHER = 'BQ-80CNQS4V'
const BUYER = '88888888-8888-4888-8888-888888888888'
const SECRET = 'test-secret-that-is-long-enough-0123456789'

const guestOrder = { public_ref: REF, profile_id: null }
const memberOrder = { public_ref: REF, profile_id: BUYER }

beforeEach(() => {
  process.env.ORDER_LINK_SECRET = SECRET
  process.env.NEXT_PUBLIC_APP_URL = 'https://staging.example.com'
})
afterEach(() => {
  delete process.env.ORDER_LINK_SECRET
})

describe('guestToken', () => {
  it('is 32 url-safe characters, the same each time, and differs per order', () => {
    const t = guestToken(REF)
    expect(t).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(guestToken(REF)).toBe(t)
    expect(guestToken(OTHER)).not.toBe(t)
  })

  it('changes with the secret', () => {
    const t = guestToken(REF)
    process.env.ORDER_LINK_SECRET = `${SECRET}-rotated`
    expect(guestToken(REF)).not.toBe(t)
    expect(guestTokenValid(REF, t)).toBe(false)
  })

  it('is closed with no secret or a short one', () => {
    delete process.env.ORDER_LINK_SECRET
    expect(guestCheckoutOpen()).toBe(false)
    expect(guestToken(REF)).toBe('')
    process.env.ORDER_LINK_SECRET = 'short'
    expect(guestCheckoutOpen()).toBe(false)
    expect(guestTokenValid(REF, 'x'.repeat(32))).toBe(false)
  })
})

describe('guestTokenValid and guestMayOpen', () => {
  it('takes the right token and refuses others', () => {
    const t = guestToken(REF)
    expect(guestTokenValid(REF, t)).toBe(true)
    expect(guestTokenValid(REF, guestToken(OTHER))).toBe(false)
    expect(guestTokenValid(REF, `${t.slice(0, 31)}${t[31] === 'A' ? 'B' : 'A'}`)).toBe(false)
    expect(guestTokenValid(REF, t.slice(0, 20))).toBe(false)
    expect(guestTokenValid(REF, null)).toBe(false)
    expect(guestTokenValid(REF, '')).toBe(false)
  })

  it('says no to a 32-character token with multibyte characters, without throwing', () => {
    // Shop sweep: these used to reach timingSafeEqual with a longer buffer (a 500).
    expect(guestTokenValid(REF, 'é'.repeat(32))).toBe(false)
    expect(guestTokenValid(REF, `${guestToken(REF).slice(0, 31)}✓`)).toBe(false)
    expect(guestTokenValid(REF, '+'.repeat(32))).toBe(false)
  })

  it('opens a guest order only, never a signed-in shopper order', () => {
    const t = guestToken(REF)
    expect(guestMayOpen(guestOrder, t)).toBe(true)
    expect(guestMayOpen(memberOrder, t)).toBe(false)
  })
})

describe('buyerMayAct', () => {
  it('lets the owner act, and a guest with the token', () => {
    expect(buyerMayAct(memberOrder, BUYER)).toBe(true)
    expect(buyerMayAct(memberOrder, 'someone-else')).toBe(false)
    expect(buyerMayAct(memberOrder, null, guestToken(REF))).toBe(false)
    expect(buyerMayAct(guestOrder, null, guestToken(REF))).toBe(true)
    expect(buyerMayAct(guestOrder, BUYER)).toBe(false)
    expect(buyerMayAct(guestOrder, null, null)).toBe(false)
  })
})

describe('buyerOrderPath and buyerOrderUrl', () => {
  it('adds the token for a guest order and nothing for a signed-in one', () => {
    expect(buyerOrderPath(memberOrder)).toBe(`/orders/${REF}`)
    expect(buyerOrderPath(guestOrder)).toBe(`/orders/${REF}?t=${guestToken(REF)}`)
    expect(buyerOrderUrl(guestOrder)).toBe(`https://staging.example.com/orders/${REF}?t=${guestToken(REF)}`)
  })

  it('leaves the token off while guest checkout is closed', () => {
    delete process.env.ORDER_LINK_SECRET
    expect(buyerOrderPath(guestOrder)).toBe(`/orders/${REF}`)
  })
})
