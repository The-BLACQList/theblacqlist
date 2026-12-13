// Guest checkout at POST /api/checkout: closed without ORDER_LINK_SECRET
// (401, as before), open with it under a tighter per-IP limit, and a
// signed-in shopper is unchanged. Shop sweep M6: a guest passes Turnstile,
// gets 5 checkouts per IP in 45 minutes and up to 5 of each item.

import { NextResponse } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  ctx: { supabase: {}, userId: null as string | null, email: null as string | null },
  startCheckout: vi.fn(),
  checkRateLimit: vi.fn(async (_o: { bucket: string; identifier: string; limit: number; windowSeconds?: number }) => true),
  verifyTurnstileToken: vi.fn(async (_t: string | undefined, _ip: string) => true),
}))

vi.mock('@/lib/marketplace/cart/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/marketplace/cart/api')>()),
  openCartRequest: async () => h.ctx,
}))
vi.mock('@/lib/marketplace/orders/checkout', () => ({ startCheckout: h.startCheckout }))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: h.checkRateLimit, getClientIp: () => '203.0.113.9' }))
vi.mock('@/lib/security/turnstile', () => ({
  TURNSTILE_ERROR: 'Verification failed. Please try again.',
  verifyTurnstileToken: h.verifyTurnstileToken,
}))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => ({}), createClient: async () => ({}) }))

import { POST } from '@/app/api/checkout/route'

const body = {
  lines: [{ variantId: '00000000-0000-4000-8000-000000000001', quantity: 1 }],
  totalCents: 2500,
  consentTerms: true,
  turnstileToken: 'tok_1',
}
const post = (b: Record<string, unknown> = body) =>
  POST(new Request('https://example.com/api/checkout', { method: 'POST', body: JSON.stringify(b) })) as Promise<NextResponse>

beforeEach(() => {
  vi.clearAllMocks()
  h.ctx = { supabase: {}, userId: null, email: null }
  h.startCheckout.mockResolvedValue({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test', publicRef: 'BQ-9S28BX00' })
})
afterEach(() => {
  delete process.env.ORDER_LINK_SECRET
})

describe('POST /api/checkout signed out', () => {
  it('asks for a sign-in while guest checkout is closed', async () => {
    const res = await post()
    expect(res.status).toBe(401)
    expect(h.startCheckout).not.toHaveBeenCalled()
  })

  it('starts a guest checkout when it is open, under its own per-IP limit', async () => {
    process.env.ORDER_LINK_SECRET = 'test-secret-that-is-long-enough-0123456789'
    const res = await post()
    expect(res.status).toBe(200)
    expect(h.startCheckout.mock.calls[0]![0]).toMatchObject({ userId: null, email: null })
    expect(h.checkRateLimit).toHaveBeenCalledWith({
      bucket: 'checkout',
      identifier: 'guest-order:203.0.113.9',
      limit: 5,
      windowSeconds: 2700,
    })
    expect(h.verifyTurnstileToken).toHaveBeenCalledWith('tok_1', '203.0.113.9')
    // The token is for this route only: it never reaches the order code.
    expect(h.startCheckout.mock.calls[0]![0].request).not.toHaveProperty('turnstileToken')
  })

  it('refuses a guest who fails the Turnstile check', async () => {
    process.env.ORDER_LINK_SECRET = 'test-secret-that-is-long-enough-0123456789'
    h.verifyTurnstileToken.mockResolvedValueOnce(false)
    const res = await post()
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('TURNSTILE_FAILED')
    expect(h.checkRateLimit).not.toHaveBeenCalled()
    expect(h.startCheckout).not.toHaveBeenCalled()
  })

  it('caps a guest at 5 of each item', async () => {
    process.env.ORDER_LINK_SECRET = 'test-secret-that-is-long-enough-0123456789'
    const res = await post({ ...body, lines: [{ ...body.lines[0], quantity: 6 }] })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('GUEST_LINE_CAP')
    expect(h.startCheckout).not.toHaveBeenCalled()
    expect((await post({ ...body, lines: [{ ...body.lines[0], quantity: 5 }] })).status).toBe(200)
  })

  it('answers 429 past the guest limit', async () => {
    process.env.ORDER_LINK_SECRET = 'test-secret-that-is-long-enough-0123456789'
    h.checkRateLimit.mockResolvedValueOnce(false)
    expect((await post()).status).toBe(429)
    expect(h.startCheckout).not.toHaveBeenCalled()
  })
})

describe('POST /api/checkout signed in', () => {
  it('passes the shopper and skips the guest limit', async () => {
    h.ctx = { supabase: {}, userId: 'u1', email: 'shopper@example.com' }
    expect((await post()).status).toBe(200)
    expect(h.startCheckout.mock.calls[0]![0]).toMatchObject({ userId: 'u1', email: 'shopper@example.com' })
    expect(h.checkRateLimit).not.toHaveBeenCalled()
    expect(h.verifyTurnstileToken).not.toHaveBeenCalled()
  })

  it('has no guest cap on quantity', async () => {
    h.ctx = { supabase: {}, userId: 'u1', email: 'shopper@example.com' }
    expect((await post({ ...body, lines: [{ ...body.lines[0], quantity: 6 }] })).status).toBe(200)
  })
})
