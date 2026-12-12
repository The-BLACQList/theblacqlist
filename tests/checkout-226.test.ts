// Ticket 226: Check Out. The cart is re-read and must match what the shopper
// saw; digital items need the consent box; the pending order and its parts
// are written before Stripe; the hosted session carries the right params;
// a sale that beats us to the stock expires the session and answers 409.
// The order tables and functions are in tests/migrations/orders.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  getCartForUser: vi.fn(),
  quoteLines: vi.fn(),
  create: vi.fn(),
  expire: vi.fn(),
  retrieve: vi.fn(),
}))

vi.mock('@/lib/marketplace/cart/getCart', () => ({ getCartForUser: h.getCartForUser, quoteLines: h.quoteLines }))
vi.mock('@/lib/stripe/client', () => ({
  stripe: { checkout: { sessions: { create: h.create, expire: h.expire, retrieve: h.retrieve } } },
}))

import type { CartLine, CartShop, CartView } from '@/lib/marketplace/cart/types'
import { DIGITAL_CONSENT_TEXT, TAX_CODE_DIGITAL, TAX_CODE_PHYSICAL, TAX_CODE_SHIPPING, TERMS_VERSION } from '@/lib/marketplace/orders/constants'
import { abandonSession, startCheckout, type CheckoutRequest } from '@/lib/marketplace/orders/checkout'
import { guestToken } from '@/lib/marketplace/orders/guestLink'
import { PUBLIC_REF_PATTERN } from '@/lib/marketplace/orders/publicRef'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function line(variant: number, kind: 'physical' | 'digital', unitCents: number, quantity: number): CartLine {
  return {
    variantId: id(variant),
    productName: `Product ${variant}`,
    productSlug: `product-${variant}`,
    optionsLabel: null,
    itemName: `Product ${variant}`,
    image: { src: `https://cdn.example.com/${variant}.webp`, unoptimized: false },
    productKind: kind,
    unitCents,
    quantity,
    lineCents: unitCents * quantity,
    maxQuantity: 20,
    left: null,
    available: true,
  }
}

function shop(listing: number, lines: CartLine[], shippingCents: number): CartShop {
  const subtotalCents = lines.reduce((s, l) => s + l.lineCents, 0)
  return {
    listingId: id(listing),
    name: `Shop ${listing}`,
    slug: `shop-${listing}`,
    place: null,
    returnsLabel: null,
    lines,
    units: lines.reduce((s, l) => s + l.quantity, 0),
    subtotalCents,
    shippingCents,
    freeOverCents: null,
    freeApplied: false,
    shipsIn: null,
    digitalOnly: lines.every((l) => l.productKind === 'digital'),
  }
}

function view(shops: CartShop[], notices: string[] = []): CartView {
  const subtotalCents = shops.reduce((s, x) => s + x.subtotalCents, 0)
  const shippingCents = shops.reduce((s, x) => s + x.shippingCents, 0)
  return {
    shops,
    saved: [],
    notices,
    itemCount: shops.reduce((s, x) => s + x.units, 0),
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  }
}

// Three shops: physical with shipping, physical with free shipping, digital.
const CART = view([
  shop(100, [line(1, 'physical', 2500, 2)], 600),
  shop(200, [line(2, 'physical', 1800, 1)], 0),
  shop(300, [line(3, 'digital', 900, 1)], 0),
])

const requestFor = (v: CartView, extra: Partial<CheckoutRequest> = {}): CheckoutRequest => ({
  lines: v.shops.flatMap((s) => s.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }))),
  totalCents: v.totalCents,
  consentTerms: true,
  consentDigital: true,
  ...extra,
})

function db(opts: { earlier?: string[]; reserveError?: { code: string; message: string } } = {}) {
  return fakeService({
    answer: (q: FakeQuery) => {
      if (q.table === 'orders' && q.op === 'select') {
        return { data: (opts.earlier ?? []).map((s) => ({ stripe_checkout_session_id: s })) }
      }
      if (q.table === 'product_variants') {
        return { data: [1, 2, 3].map((n) => ({ id: id(n), product_id: id(n + 10) })) }
      }
      if (q.table === 'marketplace_products') {
        return { data: [1, 2, 3].map((n) => ({ id: id(n + 10), cover_image_url: `covers/${n}.webp` })) }
      }
      return undefined
    },
    rpc: (name) => (name === 'reserve_stock' && opts.reserveError ? { error: opts.reserveError } : undefined),
  })
}

const supabase = {} as never

beforeEach(() => {
  vi.clearAllMocks()
  process.env.NEXT_PUBLIC_APP_URL = 'https://staging.example.com'
  h.getCartForUser.mockResolvedValue(CART)
  h.create.mockImplementation(async () => ({ id: 'cs_test_new', url: 'https://checkout.stripe.com/c/pay/cs_test_new' }))
  h.expire.mockResolvedValue({ id: 'cs', status: 'expired' })
})

async function run(fake: ReturnType<typeof db>, request: CheckoutRequest = requestFor(CART)) {
  return startCheckout({ supabase, service: fake.client as never, userId: id(9), email: 'shopper@example.com', request })
}

describe('startCheckout: the cart must match', () => {
  it('answers CART_CHANGED and writes nothing when a quantity differs', async () => {
    const fake = db()
    const req = requestFor(CART)
    req.lines[0]!.quantity = 1
    const res = await run(fake, req)
    expect(res).toMatchObject({ ok: false, status: 409, code: 'CART_CHANGED', view: CART })
    expect(fake.queries.some((q) => q.op === 'insert')).toBe(false)
    expect(h.create).not.toHaveBeenCalled()
  })

  it('answers CART_CHANGED when the total differs or the cart has notices', async () => {
    expect(await run(db(), requestFor(CART, { totalCents: CART.totalCents - 1 }))).toMatchObject({ code: 'CART_CHANGED' })
    h.getCartForUser.mockResolvedValue({ ...CART, notices: ['Product 2 sold out.'] })
    expect(await run(db())).toMatchObject({ code: 'CART_CHANGED' })
    expect(h.create).not.toHaveBeenCalled()
  })

  it('needs the digital box when the cart has a digital item', async () => {
    const res = await run(db(), requestFor(CART, { consentDigital: false }))
    expect(res).toEqual({ ok: false, status: 400, code: 'DIGITAL_CONSENT_REQUIRED' })
    expect(h.create).not.toHaveBeenCalled()
  })

  it('answers EMPTY_CART for a cart with nothing to buy', async () => {
    const empty = view([])
    h.getCartForUser.mockResolvedValue(empty)
    expect(await run(db(), { lines: [], totalCents: 0, consentTerms: true })).toEqual({ ok: false, status: 400, code: 'EMPTY_CART' })
  })
})

describe('startCheckout: success', () => {
  it('writes the pending order, its split and items, then opens the hosted session', async () => {
    const fake = db()
    const res = await run(fake)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.url).toBe('https://checkout.stripe.com/c/pay/cs_test_new')
    expect(res.publicRef).toMatch(PUBLIC_REF_PATTERN)

    const order = fake.queries.find((q) => q.table === 'orders' && q.op === 'insert')!.rows as Record<string, unknown>
    expect(order).toMatchObject({
      public_ref: res.publicRef,
      profile_id: id(9),
      email: 'shopper@example.com',
      items_cents: 7700,
      shipping_cents: 600,
      tax_cents: 0,
      total_cents: 8300,
      terms_version: TERMS_VERSION,
    })
    expect(order.transfer_group).toBe(order.id)
    expect(typeof order.digital_consent_at).toBe('string')

    const parts = fake.queries.find((q) => q.table === 'seller_orders' && q.op === 'insert')!.rows as Record<string, number>[]
    expect(parts).toHaveLength(3)
    // 8% of items plus shipping, before tax and Stripe's fee.
    expect(parts.map((p) => [p.items_cents, p.shipping_cents, p.fee_cents])).toEqual([
      [5000, 600, 448],
      [1800, 0, 144],
      [900, 0, 72],
    ])

    const items = fake.queries.find((q) => q.table === 'order_items' && q.op === 'insert')!.rows as Record<string, unknown>[]
    expect(items.map((i) => [i.variant_id, i.product_id, i.quantity, i.image_path])).toEqual([
      [id(1), id(11), 2, 'covers/1.webp'],
      [id(2), id(12), 1, 'covers/2.webp'],
      [id(3), id(13), 1, 'covers/3.webp'],
    ])

    const link = fake.queries.find((q) => q.table === 'orders' && q.op === 'update')!
    expect(link.values).toEqual({ stripe_checkout_session_id: 'cs_test_new' })
  })

  it('sends card only, exclusive tax codes, no $0 shipping line, and the order metadata', async () => {
    const before = Math.floor(Date.now() / 1000)
    const fake = db()
    const res = await run(fake)
    if (!res.ok) throw new Error('expected ok')
    const [params, options] = h.create.mock.calls[0]!
    const order = fake.queries.find((q) => q.table === 'orders' && q.op === 'insert')!.rows as { id: string }

    expect(options).toEqual({ idempotencyKey: `order-${order.id}` })
    expect(params.mode).toBe('payment')
    expect(params.payment_method_types).toEqual(['card'])
    expect(params.automatic_tax).toEqual({ enabled: true })
    expect(params.ui_mode).toBeUndefined()
    expect(params.consent_collection).toBeUndefined()
    expect(params.custom_text).toEqual({ submit: { message: DIGITAL_CONSENT_TEXT } })
    expect(params.shipping_address_collection).toEqual({ allowed_countries: ['US'] })
    expect(params.client_reference_id).toBe(order.id)
    expect(params.customer_email).toBe('shopper@example.com')
    expect(params.success_url).toBe(`https://staging.example.com/orders/${res.publicRef}?placed=1`)
    expect(params.cancel_url).toBe('https://staging.example.com/cart?canceled=1')
    expect(params.expires_at - before).toBeGreaterThanOrEqual(31 * 60)
    expect(params.expires_at - before).toBeLessThanOrEqual(31 * 60 + 2)

    const metadata = { purpose: 'order', order_id: order.id, public_ref: res.publicRef }
    expect(params.metadata).toEqual(metadata)
    expect(params.payment_intent_data).toEqual({ transfer_group: order.id, statement_descriptor_suffix: 'SHOP', metadata })

    type Line = { quantity: number; price_data: { unit_amount: number; tax_behavior: string; product_data: { tax_code: string; metadata: Record<string, string> } } }
    const lines = params.line_items as Line[]
    // 3 items and 1 shipping line: the free-shipping shop and the digital shop add none.
    expect(lines.map((l) => [l.price_data.product_data.metadata.kind, l.price_data.unit_amount, l.quantity])).toEqual([
      ['item', 2500, 2],
      ['shipping', 600, 1],
      ['item', 1800, 1],
      ['item', 900, 1],
    ])
    expect(lines.every((l) => l.price_data.tax_behavior === 'exclusive')).toBe(true)
    expect(lines.map((l) => l.price_data.product_data.tax_code)).toEqual([
      TAX_CODE_PHYSICAL,
      TAX_CODE_SHIPPING,
      TAX_CODE_PHYSICAL,
      TAX_CODE_DIGITAL,
    ])
    const parts = fake.queries.find((q) => q.table === 'seller_orders')!.rows as { id: string; listing_id: string }[]
    expect(lines[1]!.price_data.product_data.metadata.seller_order_id).toBe(parts[0]!.id)
  })

  it('holds the stock until the session expires plus 15 minutes', async () => {
    const fake = db()
    await run(fake)
    const expiresAt = h.create.mock.calls[0]![0].expires_at as number
    const hold = fake.rpcs.find((r) => r.name === 'reserve_stock')!
    expect(hold.args).toEqual({
      p_session: 'cs_test_new',
      p_lines: [
        { variant_id: id(1), quantity: 2 },
        { variant_id: id(2), quantity: 1 },
        { variant_id: id(3), quantity: 1 },
      ],
      p_expires: new Date((expiresAt + 15 * 60) * 1000).toISOString(),
    })
  })

  it('skips the digital line and the address for a physical-only cart', async () => {
    const physicalOnly = view([shop(100, [line(1, 'physical', 2500, 1)], 600)])
    h.getCartForUser.mockResolvedValue(physicalOnly)
    await run(db(), requestFor(physicalOnly, { consentDigital: undefined }))
    const params = h.create.mock.calls[0]![0]
    expect(params.custom_text).toBeUndefined()
    expect(params.shipping_address_collection).toEqual({ allowed_countries: ['US'] })
  })

  it('collects no address for a digital-only cart', async () => {
    const digitalOnly = view([shop(300, [line(3, 'digital', 900, 1)], 0)])
    h.getCartForUser.mockResolvedValue(digitalOnly)
    await run(db(), requestFor(digitalOnly))
    expect(h.create.mock.calls[0]![0].shipping_address_collection).toBeUndefined()
  })
})

describe('startCheckout: failures', () => {
  it('SOLD_OUT: expires the session, cancels the order and answers with the fresh cart', async () => {
    const fresh = view([shop(100, [line(1, 'physical', 2500, 1)], 600)], ['Only 1 of Product 1 is left.'])
    h.getCartForUser.mockResolvedValueOnce(CART).mockResolvedValueOnce(fresh)
    const fake = db({ reserveError: { code: 'P0001', message: 'insufficient_stock' } })
    const res = await run(fake)
    expect(res).toEqual({ ok: false, status: 409, code: 'SOLD_OUT', view: fresh })
    expect(h.expire).toHaveBeenCalledWith('cs_test_new')
    expect(fake.rpcs.map((r) => r.name)).toEqual(['reserve_stock', 'cancel_pending_order'])
    expect(fake.rpcs[1]!.args).toEqual({ p_session: 'cs_test_new' })
  })

  it('any other hold error answers 503 after ending the session', async () => {
    const fake = db({ reserveError: { code: '57014', message: 'canceling statement' } })
    expect(await run(fake)).toEqual({ ok: false, status: 503, code: 'CHECKOUT_FAILED' })
    expect(h.expire).toHaveBeenCalledWith('cs_test_new')
  })

  it('a Stripe failure deletes the pending order and reserves nothing', async () => {
    h.create.mockRejectedValue(new Error('Stripe Tax is not active'))
    const fake = db()
    expect(await run(fake)).toEqual({ ok: false, status: 503, code: 'CHECKOUT_FAILED' })
    const order = fake.queries.find((q) => q.table === 'orders' && q.op === 'insert')!.rows as { id: string }
    expect(fake.queries.some((q) => q.table === 'orders' && q.op === 'delete' && q.filters.some(([, c, v]) => c === 'id' && v === order.id))).toBe(true)
    expect(fake.rpcs).toHaveLength(0)
  })

  it('ends an earlier pending session first, so its holds are freed', async () => {
    const fake = db({ earlier: ['cs_test_old'] })
    await run(fake)
    expect(h.expire).toHaveBeenCalledWith('cs_test_old')
    expect(fake.rpcs[0]).toEqual({ name: 'cancel_pending_order', args: { p_session: 'cs_test_old' } })
    expect(fake.rpcs[1]!.name).toBe('reserve_stock')
  })
})

describe('startCheckout: guest checkout', () => {
  beforeEach(() => {
    process.env.ORDER_LINK_SECRET = 'test-secret-that-is-long-enough-0123456789'
    h.quoteLines.mockResolvedValue({ view: CART, lines: [] })
  })

  const guest = (fake: ReturnType<typeof db>, request: CheckoutRequest = requestFor(CART)) =>
    startCheckout({ supabase, service: fake.client as never, userId: null, email: null, request })

  it('prices the lines the browser sent, never a saved cart', async () => {
    const fake = db()
    const res = await guest(fake)
    expect(res.ok).toBe(true)
    expect(h.getCartForUser).not.toHaveBeenCalled()
    expect(h.quoteLines).toHaveBeenCalledWith(
      requestFor(CART).lines.map((l) => ({ ...l, savedForLater: false }))
    )
  })

  it('writes an order with no profile and no email yet, and lets Stripe ask for the email', async () => {
    const fake = db()
    const res = await guest(fake)
    if (!res.ok) throw new Error('expected ok')
    const order = fake.queries.find((q) => q.table === 'orders' && q.op === 'insert')!.rows as Record<string, unknown>
    expect(order).toMatchObject({ profile_id: null, email: '' })
    const params = h.create.mock.calls[0]![0] as Record<string, unknown>
    expect(params).not.toHaveProperty('customer_email')
    expect(params.success_url).toBe(
      `https://staging.example.com/orders/${res.publicRef}?placed=1&t=${guestToken(res.publicRef)}`
    )
  })

  it('touches no earlier sessions (a guest has none we can find)', async () => {
    const fake = db({ earlier: ['cs_test_old'] })
    await guest(fake)
    expect(h.expire).not.toHaveBeenCalled()
    expect(fake.queries.some((q) => q.table === 'orders' && q.op === 'select')).toBe(false)
  })

  it('answers CART_CHANGED when the fresh price differs from what the browser showed', async () => {
    const fake = db()
    expect(await guest(fake, requestFor(CART, { totalCents: 1 }))).toMatchObject({ code: 'CART_CHANGED', view: CART })
    expect(fake.queries.some((q) => q.op === 'insert')).toBe(false)
  })

  it('SOLD_OUT re-prices the same lines for the fresh cart', async () => {
    const fresh = view([shop(100, [line(1, 'physical', 2500, 1)], 600)], ['Only 1 of Product 1 is left.'])
    h.quoteLines.mockResolvedValueOnce({ view: CART, lines: [] }).mockResolvedValueOnce({ view: fresh, lines: [] })
    const res = await guest(db({ reserveError: { code: 'P0001', message: 'insufficient_stock' } }))
    expect(res).toEqual({ ok: false, status: 409, code: 'SOLD_OUT', view: fresh })
    expect(h.quoteLines).toHaveBeenCalledTimes(2)
  })

  it('a signed-in checkout still sends its email and a plain return link', async () => {
    const res = await run(db())
    if (!res.ok) throw new Error('expected ok')
    const params = h.create.mock.calls[0]![0] as Record<string, unknown>
    expect(params.customer_email).toBe('shopper@example.com')
    expect(params.success_url).toBe(`https://staging.example.com/orders/${res.publicRef}?placed=1`)
  })
})

describe('abandonSession', () => {
  it('cancels when Stripe expires the session', async () => {
    const fake = db()
    await abandonSession(fake.client as never, 'cs_a')
    expect(fake.rpcs).toEqual([{ name: 'cancel_pending_order', args: { p_session: 'cs_a' } }])
  })

  it('leaves a session that completed meanwhile to the webhook', async () => {
    h.expire.mockRejectedValue(new Error('session is complete'))
    h.retrieve.mockResolvedValue({ id: 'cs_b', status: 'complete' })
    const fake = db()
    await abandonSession(fake.client as never, 'cs_b')
    expect(fake.rpcs).toHaveLength(0)
  })

  it('cancels a session Stripe had already expired', async () => {
    h.expire.mockRejectedValue(new Error('already expired'))
    h.retrieve.mockResolvedValue({ id: 'cs_c', status: 'expired' })
    const fake = db()
    await abandonSession(fake.client as never, 'cs_c')
    expect(fake.rpcs).toEqual([{ name: 'cancel_pending_order', args: { p_session: 'cs_c' } }])
  })
})
