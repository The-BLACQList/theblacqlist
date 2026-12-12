// Ticket 226: the order webhook. A paid session finishes the split with
// Stripe's tax and actual fee, sets ship-by or digital ready, and emails the
// shopper and each shop exactly once. Anything that doesn't match is paid
// but held (fail closed) with an admin alert. An expired session frees the
// holds. Also the order number and ship-by date helpers.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  retrieve: vi.fn(),
  listLineItems: vi.fn(),
  sendEmail: vi.fn(async (_m: { to: string | string[]; subject: string }) => ({ ok: true })),
  admins: vi.fn(() => ['ops@example.com']),
  sellerContact: vi.fn(async (_s: unknown, listingId: string) => ({
    email: `owner-${listingId}@example.com`,
    shopName: `Shop ${listingId}`,
  })),
}))

vi.mock('@/lib/stripe/client', () => ({
  stripe: { checkout: { sessions: { retrieve: h.retrieve, listLineItems: h.listLineItems } } },
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/email/adminRecipients', () => ({ adminNotificationRecipients: h.admins }))
vi.mock('@/lib/marketplace/reviewDecisions', () => ({ sellerContact: h.sellerContact }))

import type Stripe from 'stripe'

import { addBusinessDays, easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { PUBLIC_REF_PATTERN, newPublicRef } from '@/lib/marketplace/orders/publicRef'
import {
  DEFAULT_PROCESSING_DAYS,
  handleOrderCheckoutCompleted,
  handleOrderCheckoutExpired,
  stripeFeeCents,
} from '@/lib/marketplace/orders/webhook'

// Two shops: A ships two $10 mugs ($5 shipping), B sells a $10 download.
const ORDER = {
  id: 'order-1',
  public_ref: 'BQ-7K3M9QX2',
  profile_id: 'user-1',
  email: 'shopper@example.com',
  status: 'pending',
  items_cents: 3000,
  shipping_cents: 500,
  stripe_checkout_session_id: 'cs_1',
}
const PARTS = [
  { id: 'part-a', listing_id: 'listing-a', items_cents: 2000, shipping_cents: 500 },
  { id: 'part-b', listing_id: 'listing-b', items_cents: 1000, shipping_cents: 0 },
]
const ITEMS = [
  { id: 'item-a', seller_order_id: 'part-a', variant_id: 'var-a', product_id: 'prod-a', title: 'Mug', variant_label: 'Black', unit_price_cents: 1000, quantity: 2, product_kind: 'physical' },
  { id: 'item-b', seller_order_id: 'part-b', variant_id: 'var-b', product_id: 'prod-b', title: 'Planner', variant_label: null, unit_price_cents: 1000, quantity: 1, product_kind: 'digital' },
]

const lineItem = (metadata: Record<string, string>, quantity: number, subtotal: number, tax: number) => ({
  quantity,
  amount_subtotal: subtotal,
  amount_tax: tax,
  price: { product: { id: `prod_${metadata.order_item_id ?? metadata.seller_order_id}`, metadata } },
})
const LINES = () => [
  lineItem({ kind: 'item', order_item_id: 'item-a' }, 2, 2000, 140),
  lineItem({ kind: 'shipping', seller_order_id: 'part-a' }, 1, 500, 35),
  lineItem({ kind: 'item', order_item_id: 'item-b' }, 1, 1000, 70),
]

function fullSession(over: { state?: string; total?: number } = {}) {
  return {
    id: 'cs_1',
    currency: 'usd',
    amount_subtotal: 3500,
    amount_total: over.total ?? 3745,
    total_details: { amount_tax: 245 },
    customer_details: { email: 'shopper@example.com' },
    payment_intent: {
      id: 'pi_1',
      latest_charge: {
        id: 'ch_1',
        balance_transaction: { id: 'txn_1', fee: 125, fee_details: [{ type: 'stripe_fee', amount: 125 }] },
      },
    },
    collected_information: {
      shipping_details: {
        name: 'Ada Shopper',
        address: { line1: '1 Peachtree St', line2: null, city: 'Atlanta', state: over.state ?? 'GA', postal_code: '30303', country: 'US' },
      },
    },
  }
}

const event = { id: 'cs_1', metadata: { purpose: 'order', order_id: 'order-1' }, payment_status: 'paid' } as unknown as Stripe.Checkout.Session

function db(opts: { status?: string; paidReturns?: boolean[] } = {}) {
  const paid = [...(opts.paidReturns ?? [true])]
  let flagged = false
  const fake = fakeService({
    answer: (q: FakeQuery) => {
      if (q.table === 'orders' && q.cols?.includes('needs_review')) return { data: { needs_review: flagged, review_reason: flagged ? 'held' : null } }
      if (q.table === 'orders') return { data: { ...ORDER, status: opts.status ?? 'pending' } }
      if (q.table === 'seller_orders') return { data: PARTS }
      if (q.table === 'order_items') return { data: ITEMS }
      if (q.table === 'marketplace_products') return { data: [{ id: 'prod-a', ships_to_override: null, shipping_profile_id: 'profile-1' }] }
      if (q.table === 'shipping_profiles') return { data: [{ id: 'profile-1', ships_to: ['GA', 'NY'], processing_days_max: 2 }] }
      if (q.table === 'carts') return { data: { id: 'cart-1' } }
      return undefined
    },
    rpc: (name, args) => {
      if (name !== 'mark_order_paid') return undefined
      flagged = (args.p_payload as { needs_review: boolean }).needs_review
      return { data: paid.shift() ?? false }
    },
  })
  return fake
}

type Payload = {
  tax_cents: number
  total_cents: number
  needs_review: boolean
  review_reason: string | null
  stripe_event_id: string
  payment_intent_id: string
  shipping_address: Record<string, unknown> | null
  sellers: Record<string, unknown>[]
  items: { id: string; tax_cents: number }[]
}
const payloadOf = (fake: ReturnType<typeof db>, n = 0) =>
  fake.rpcs.filter((r) => r.name === 'mark_order_paid')[n]!.args.p_payload as Payload

beforeEach(() => {
  vi.clearAllMocks()
  process.env.NEXT_PUBLIC_APP_URL = 'https://staging.example.com'
  h.retrieve.mockResolvedValue(fullSession())
  h.listLineItems.mockResolvedValue({ data: LINES(), has_more: false })
})

describe('handleOrderCheckoutCompleted', () => {
  it('finishes the split with the real tax and fee, ship-by and digital ready', async () => {
    const fake = db()
    const before = Date.now()
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_1')
    const p = payloadOf(fake)

    expect(h.retrieve).toHaveBeenCalledWith('cs_1', { expand: ['payment_intent.latest_charge.balance_transaction'] })
    expect(p).toMatchObject({
      payment_intent_id: 'pi_1',
      tax_cents: 245,
      total_cents: 3745,
      needs_review: false,
      review_reason: null,
      stripe_event_id: 'evt_1',
      shipping_address: { line1: '1 Peachtree St', city: 'Atlanta', state: 'GA', postal_code: '30303', country: 'US' },
    })
    expect(p.items).toEqual([
      { id: 'item-a', tax_cents: 140 },
      { id: 'item-b', tax_cents: 70 },
    ])
    // A: 8% of 2500 = 200; fee share 125 × 2675 / 3745 = 89; 2500 − 200 − 89.
    // B: 8% of 1000 = 80; fee share 125 × 1070 / 3745 = 36; 1000 − 80 − 36.
    expect(p.sellers[0]).toMatchObject({
      id: 'part-a',
      tax_cents: 175,
      stripe_fee_share_cents: 89,
      transfer_amount_cents: 2211,
      fulfillment_status: 'to_ship',
      ship_by: addBusinessDays(new Date(before), 2),
      release_after: null,
    })
    expect(p.sellers[1]).toMatchObject({
      id: 'part-b',
      tax_cents: 70,
      stripe_fee_share_cents: 36,
      transfer_amount_cents: 884,
      fulfillment_status: 'digital_ready',
      ship_by: null,
    })
    const release = Date.parse(p.sellers[1]!.release_after as string)
    expect(release - before).toBeGreaterThanOrEqual(3 * 86_400_000)
    expect(release - before).toBeLessThan(3 * 86_400_000 + 5_000)

    // One receipt, one note per shop, no admin alert.
    const sent = h.sendEmail.mock.calls.map(([m]) => [m.to, m.subject])
    expect(sent).toEqual([
      ['shopper@example.com', 'Thanks for Your Order BQ-7K3M9QX2'],
      ['owner-listing-a@example.com', 'New Order BQ-7K3M9QX2'],
      ['owner-listing-b@example.com', 'New Order BQ-7K3M9QX2'],
    ])
    // The ordered lines leave the cart; saved lines stay.
    const clear = fake.queries.find((q) => q.table === 'cart_items' && q.op === 'delete')!
    expect(clear.filters).toEqual([
      ['eq', 'cart_id', 'cart-1'],
      ['eq', 'saved_for_later', false],
      ['in', 'variant_id', ['var-a', 'var-b']],
    ])
  })

  it('a redelivered event marks paid once and sends one set of emails', async () => {
    const fake = db({ paidReturns: [true, false] })
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_1')
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_1')
    expect(fake.rpcs.filter((r) => r.name === 'mark_order_paid')).toHaveLength(2)
    expect(h.sendEmail).toHaveBeenCalledTimes(3)
  })

  it('does nothing for an order that is already paid', async () => {
    const fake = db({ status: 'paid' })
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_2')
    expect(h.retrieve).not.toHaveBeenCalled()
    expect(fake.rpcs).toHaveLength(0)
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('a line that does not match is paid but held, with an admin alert', async () => {
    const lines = LINES()
    lines[0]!.amount_subtotal = 1800
    h.listLineItems.mockResolvedValue({ data: lines, has_more: false })
    const fake = db()
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_3')
    const p = payloadOf(fake)
    expect(p.needs_review).toBe(true)
    expect(p.review_reason).toContain('item line item-a does not match')
    const alert = h.sendEmail.mock.calls.find(([m]) => m.subject === 'Order BQ-7K3M9QX2 Is Held for Review')
    expect(alert?.[0].to).toEqual(['ops@example.com'])
  })

  it('holds an order whose address is outside where the shop ships', async () => {
    h.retrieve.mockResolvedValue(fullSession({ state: 'CA' }))
    const fake = db()
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_4')
    const p = payloadOf(fake)
    expect(p.needs_review).toBe(true)
    expect(p.review_reason).toContain('Mug does not ship to CA')
  })

  it('holds an order whose charge is not items plus shipping plus tax', async () => {
    h.retrieve.mockResolvedValue(fullSession({ total: 3800 }))
    const fake = db()
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_5')
    expect(payloadOf(fake).review_reason).toContain('total 3800 is not subtotal plus tax')
  })

  it('a late payment on a canceled order is still recorded (and held by the database)', async () => {
    const fake = db({ status: 'canceled' })
    await handleOrderCheckoutCompleted(fake.client as never, event, 'evt_6')
    expect(fake.rpcs.filter((r) => r.name === 'mark_order_paid')).toHaveLength(1)
  })

  it('tells a person, and stops Stripe retrying, when the paid session is not the order’s (sweep)', async () => {
    const other = { ...event, id: 'cs_other' } as Stripe.Checkout.Session
    const fake = db()
    await expect(handleOrderCheckoutCompleted(fake.client as never, other, 'evt_7')).resolves.toBeUndefined()
    expect(fake.rpcs).toHaveLength(0)
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0].to).toEqual(['ops@example.com'])
    expect(JSON.stringify(h.sendEmail.mock.calls[0]![0])).toContain('cs_other')
  })

  it('throws, so Stripe retries, when the charge is not ready', async () => {

    vi.useFakeTimers()
    try {
      h.retrieve.mockClear()
      h.retrieve.mockResolvedValue({ ...fullSession(), payment_intent: 'pi_1' })
      const fake = db()
      const run = expect(handleOrderCheckoutCompleted(fake.client as never, event, 'evt_8')).rejects.toThrow('not ready')
      await vi.advanceTimersByTimeAsync(8000)
      await run
      expect(h.retrieve).toHaveBeenCalledTimes(4)
      expect(fake.rpcs).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads the charge again when its balance transaction lands a moment late', async () => {
    vi.useFakeTimers()
    try {
      h.retrieve.mockClear()
      h.retrieve.mockResolvedValueOnce({ ...fullSession(), payment_intent: 'pi_1' }).mockResolvedValue(fullSession())
      const fake = db()
      const run = handleOrderCheckoutCompleted(fake.client as never, event, 'evt_9')
      await vi.advanceTimersByTimeAsync(1000)
      await run
      expect(h.retrieve).toHaveBeenCalledTimes(2)
      expect(fake.rpcs.filter((r) => r.name === 'mark_order_paid')).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('an email failure never undoes the order', async () => {
    h.sendEmail.mockRejectedValueOnce(new Error('resend down'))
    const fake = db()
    await expect(handleOrderCheckoutCompleted(fake.client as never, event, 'evt_9')).resolves.toBeUndefined()
    expect(h.sendEmail).toHaveBeenCalledTimes(3)
  })
})

describe('handleOrderCheckoutExpired', () => {
  it('frees the holds and cancels the pending order', async () => {
    const fake = db()
    await handleOrderCheckoutExpired(fake.client as never, { id: 'cs_9', metadata: { purpose: 'order' } } as never)
    expect(fake.rpcs).toEqual([{ name: 'cancel_pending_order', args: { p_session: 'cs_9' } }])
  })

  it('ignores sessions that are not orders', async () => {
    const fake = db()
    await handleOrderCheckoutExpired(fake.client as never, { id: 'cs_job', metadata: { purpose: 'job_posting' } } as never)
    expect(fake.rpcs).toHaveLength(0)
  })

  it('throws on a database error, so Stripe retries', async () => {
    const fake = fakeService({ rpc: () => ({ error: { code: '57014' } }) })
    await expect(
      handleOrderCheckoutExpired(fake.client as never, { id: 'cs_9', metadata: { purpose: 'order' } } as never)
    ).rejects.toThrow('cancel_pending_order failed')
  })
})

describe('stripeFeeCents', () => {
  it('counts only the stripe_fee parts, falling back to the total fee', () => {
    const bt = (fee: number, details: { type: string; amount: number }[]) =>
      ({ fee, fee_details: details }) as unknown as Stripe.BalanceTransaction
    expect(stripeFeeCents(bt(140, [{ type: 'stripe_fee', amount: 125 }, { type: 'tax', amount: 15 }]))).toBe(125)
    expect(stripeFeeCents(bt(125, []))).toBe(125)
  })
})

describe('order numbers and ship-by dates', () => {
  it('newPublicRef is BQ- and 8 Crockford characters', () => {
    expect(newPublicRef()).toMatch(PUBLIC_REF_PATTERN)
    expect(newPublicRef(new Uint8Array([0, 1, 31, 32, 18, 20, 27, 255]))).toBe('BQ-01Z0JMVZ')
    for (let i = 0; i < 200; i++) expect(newPublicRef()).not.toMatch(/[ILOU]/)
  })

  it('counts weekdays from the Eastern date', () => {
    // Friday 11 December 2026, 10:00 Eastern.
    expect(addBusinessDays(new Date('2026-12-11T15:00:00Z'), 3)).toBe('2026-12-16')
    // 22:00 Eastern on the Friday is still Friday there.
    expect(easternDate(new Date('2026-12-12T03:00:00Z'))).toBe('2026-12-11')
    expect(addBusinessDays(new Date('2026-12-12T03:00:00Z'), 1)).toBe('2026-12-14')
    // A Saturday order counts from Monday.
    expect(addBusinessDays(new Date('2026-12-12T15:00:00Z'), 1)).toBe('2026-12-14')
    expect(addBusinessDays(new Date('2026-12-11T15:00:00Z'), DEFAULT_PROCESSING_DAYS)).toBe('2026-12-16')
  })

  it('formats the date the way the emails say it', () => {
    expect(formatShipBy('2026-12-16')).toBe('Wednesday, December 16')
  })
})
