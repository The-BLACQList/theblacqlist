// Shop sweep, money safety (unit side; the SQL is in
// tests/migrations/shop-sweep-money.test.ts).
//   * M2: Stripe refund events. A failed refund of ours reopens a pending
//     row, or is recorded once and told to a person when the books already
//     counted it; a Dashboard refund on a Shop order is told to a person.
//   * M5: SHOP_PAYOUTS_PAUSED stops only the transfers; the cron runs with
//     the cart flag off while an order part is still open.
//   * Owed balances 30 days old are told to a person once a day.

import type Stripe from 'stripe'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_m: { to: string | string[]; subject: string }) => ({ ok: true })),
  admins: vi.fn(() => ['ops@example.com']),
  transfersList: vi.fn(async () => ({ data: [] })),
  transfersCreate: vi.fn(),
  service: null as unknown,
  cartOn: false,
  runJob: vi.fn(),
}))

vi.mock('@/lib/stripe/client', () => ({
  stripe: { transfers: { list: h.transfersList, create: h.transfersCreate } },
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/email/adminRecipients', () => ({ adminNotificationRecipients: h.admins }))
vi.mock('@/lib/marketplace/reviewDecisions', () => ({
  sellerContact: async () => ({ email: 'owner@example.com', shopName: 'Shop' }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => h.service }))

import { handleRefundEvent } from '@/lib/marketplace/orders/refundEvents'
import { payoutsPaused, runFulfilmentJob, runOwedAgeing } from '@/lib/marketplace/orders/fulfilmentJob'

const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const PART = '22222222-2222-4222-8222-222222222222'
const ROW = '55555555-5555-4555-8555-555555555555'
const REF = 'BQ-9S28BX00'

const eqOf = (q: FakeQuery, col: string) => q.filters.find((f) => f[0] === 'eq' && f[1] === col)?.[2]
const mailText = (n = 0) => JSON.stringify(h.sendEmail.mock.calls[n]![0])

beforeEach(() => {
  vi.clearAllMocks()
  h.admins.mockReturnValue(['ops@example.com'])
})

// ─── M2. Refund events ───────────────────────────────────────────────────────

function refund(over: Partial<Stripe.Refund> = {}): Stripe.Refund {
  return {
    id: 're_1',
    object: 'refund',
    amount: 3780,
    status: 'succeeded',
    payment_intent: 'pi_1',
    metadata: { refund_row_id: ROW },
    failure_reason: undefined,
    ...over,
  } as Stripe.Refund
}

function refundDb(w: { row?: Record<string, unknown> | null; claimed?: boolean; order?: boolean } = {}) {
  return fakeService({
    answer: (q) => {
      if (q.table === 'refunds' && q.op === 'select')
        return {
          data:
            w.row === undefined
              ? { id: ROW, order_id: ORDER_ID, seller_order_id: PART, status: 'succeeded', amount_cents: 3780, error: null }
              : w.row,
        }
      // The claim on a finished row: an empty update means another event got there first.
      if (q.table === 'refunds' && q.op === 'update') return { data: w.claimed === false ? [] : [{ id: ROW }] }
      if (q.table === 'orders') return { data: w.order === false ? null : { id: ORDER_ID, public_ref: REF } }
      return undefined
    },
  })
}

describe('handleRefundEvent', () => {
  it('a refund of ours that went through changes nothing', async () => {
    const db = refundDb()
    await handleRefundEvent(db.client as never, 'refund.updated', refund())
    expect(db.rpcs).toEqual([])
    expect(db.queries.filter((q) => q.op !== 'select')).toEqual([])
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('a pending row whose refund failed is failed, so the next try is a fresh refund', async () => {
    const db = refundDb({
      row: { id: ROW, order_id: ORDER_ID, seller_order_id: PART, status: 'pending', amount_cents: 3780, error: null },
    })
    await handleRefundEvent(db.client as never, 'refund.failed', refund({ status: 'failed', failure_reason: 'expired_or_canceled_card' }))
    expect(db.rpcs).toEqual([
      { name: 'fail_refund', args: { p_refund_id: ROW, p_error: 'Stripe: expired_or_canceled_card' } },
    ])
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('a recorded refund that failed later is written once and told to a person', async () => {
    const db = refundDb()
    await handleRefundEvent(db.client as never, 'refund.failed', refund({ status: 'failed', failure_reason: 'lost_or_stolen_card' }))
    const update = db.queries.find((q) => q.table === 'refunds' && q.op === 'update')!
    expect(update.values).toMatchObject({ error: expect.stringContaining('lost_or_stolen_card') })
    const event = db.queries.find((q) => q.table === 'order_events' && q.op === 'insert')!
    expect(event.rows).toMatchObject({ kind: 'refund_failed', detail: { stripe_refund_id: 're_1', amount_cents: 3780 } })
    // Claimed only while the finished row has no error yet.
    expect(update.filters).toContainEqual(['is', 'error', null])
    expect(update.filters).toContainEqual(['eq', 'status', 'succeeded'])
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(mailText()).toContain('$37.80')

    // The second failure event for the same refund (charge.refund.updated),
    // landing at the same moment: its claim matches no row, so no second
    // event and no second alert.
    vi.clearAllMocks()
    const again = refundDb({ claimed: false })
    await handleRefundEvent(again.client as never, 'charge.refund.updated', refund({ status: 'failed' }))
    expect(again.queries.filter((q) => q.table === 'order_events')).toEqual([])
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('a refund naming a row that is not there is told to a person', async () => {
    const db = refundDb({ row: null })
    await handleRefundEvent(db.client as never, 'refund.created', refund())
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(mailText()).toContain(ROW)
  })

  it('a Dashboard refund on a Shop order is told to a person; other refunds are ignored', async () => {
    const db = refundDb()
    await handleRefundEvent(db.client as never, 'refund.created', refund({ metadata: {}, amount: 1200 }))
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(mailText()).toContain('$12.00')
    const read = db.queries.find((q) => q.table === 'orders')!
    expect(eqOf(read, 'stripe_payment_intent_id')).toBe('pi_1')

    vi.clearAllMocks()
    const other = refundDb({ order: false })
    await handleRefundEvent(other.client as never, 'refund.created', refund({ metadata: {} }))
    // A later update of the same Dashboard refund does not alert again.
    await handleRefundEvent(refundDb().client as never, 'refund.updated', refund({ metadata: {} }))
    expect(h.sendEmail).not.toHaveBeenCalled()
  })
})

// ─── M5. Payouts kill switch and the cron gate ───────────────────────────────

describe('SHOP_PAYOUTS_PAUSED', () => {
  afterEach(() => {
    delete process.env.SHOP_PAYOUTS_PAUSED
  })

  it('reads the usual yes values and nothing else', () => {
    for (const v of ['1', 'true', 'TRUE', 'yes', 'on', ' on ']) {
      process.env.SHOP_PAYOUTS_PAUSED = v
      expect(payoutsPaused()).toBe(true)
    }
    for (const v of ['', '0', 'false', 'off', 'paused']) {
      process.env.SHOP_PAYOUTS_PAUSED = v
      expect(payoutsPaused()).toBe(false)
    }
  })

  it('skips only the transfer sweep', async () => {
    process.env.SHOP_PAYOUTS_PAUSED = 'true'
    const db = fakeService({ answer: () => ({ data: [] }) })
    const r = await runFulfilmentJob(db.client as never, new Date('2026-12-16T15:00:00Z'))
    expect(r.failed).toBe(0)
    const reads = db.queries.filter((q) => q.table === 'seller_orders' && q.op === 'select')
    // The clock and delivered sweeps still read parts; the transfer read
    // (eligible or held, past release) never happens.
    expect(reads.length).toBeGreaterThan(0)
    expect(reads.some((q) => q.filters.some((f) => f[0] === 'lte' && f[1] === 'release_after'))).toBe(false)
  })
})

describe('the transfers cron with the cart flag off', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.doMock('@/lib/env', async (orig) => ({
      ...(await orig<typeof import('@/lib/env')>()),
      isFeatureEnabled: (name: string) => (name === 'cart' ? h.cartOn : false),
    }))
    vi.doMock('@/lib/marketplace/orders/fulfilmentJob', () => ({ runFulfilmentJob: h.runJob }))
    h.runJob.mockResolvedValue({ failed: 0 })
    h.cartOn = false
    process.env.CRON_SECRET = 'test-secret'
  })
  afterEach(() => {
    vi.doUnmock('@/lib/env')
    vi.doUnmock('@/lib/marketplace/orders/fulfilmentJob')
    delete process.env.CRON_SECRET
  })

  const call = async () => {
    const { GET } = await import('@/app/api/cron/marketplace-transfers/route')
    return GET(new NextRequest('https://x.test/api/cron/marketplace-transfers', { headers: { authorization: 'Bearer test-secret' } }))
  }

  it('still runs while an order part is open', async () => {
    const db = fakeService({ answer: (q) => (q.table === 'seller_orders' ? { data: [{ id: PART }] } : undefined) })
    h.service = db.client
    const res = await call()
    expect(res.status).toBe(200)
    expect(h.runJob).toHaveBeenCalledTimes(1)
    const read = db.queries.find((q) => q.table === 'seller_orders')!
    expect(read.filters).toContainEqual(['or', '', 'transfer_status.in.(held,eligible),fulfillment_status.in.(to_ship,shipped)'])
  })

  it('stays off with nothing open, or with no Shop tables', async () => {
    h.service = fakeService({ answer: () => ({ data: [] }) }).client
    expect(await (await call()).json()).toMatchObject({ skipped: expect.any(String) })
    h.service = fakeService({ answer: () => ({ error: { code: '42P01' } }) }).client
    expect(await (await call()).json()).toMatchObject({ skipped: expect.any(String) })
    expect(h.runJob).not.toHaveBeenCalled()
  })
})

// ─── Owed balances ───────────────────────────────────────────────────────────

describe('runOwedAgeing', () => {
  // 9:05 ET on 16 Dec is 14:05 UTC.
  const NINE = new Date('2026-12-16T14:05:00Z')
  const rows = [
    { id: 'r1', order_id: 'o1', owed_cents: 1000, recovered_cents: 250, orders: { public_ref: 'BQ-AAAAAAAA' } },
    { id: 'r2', order_id: 'o1', owed_cents: 500, recovered_cents: 0, orders: { public_ref: 'BQ-AAAAAAAA' } },
    { id: 'r3', order_id: 'o2', owed_cents: 800, recovered_cents: 800, orders: { public_ref: 'BQ-BBBBBBBB' } },
  ]

  it('tells a person once per order about debts open 30 days, in the 9:00 run only', async () => {
    const db = fakeService({ answer: (q) => (q.table === 'refunds' ? { data: rows } : undefined) })
    await runOwedAgeing(db.client as never, NINE)
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(mailText()).toContain('$12.50')
    expect(mailText()).toContain('BQ-AAAAAAAA')
    const read = db.queries[0]!
    expect(read.filters).toContainEqual(['lte', 'finished_at', '2026-11-16T14:05:00.000Z'])
    expect(read.filters).toContainEqual(['gt', 'owed_cents', 0])

    vi.clearAllMocks()
    const later = fakeService({ answer: () => ({ data: rows }) })
    await runOwedAgeing(later.client as never, new Date('2026-12-16T14:20:00Z'))
    await runOwedAgeing(later.client as never, new Date('2026-12-16T15:05:00Z'))
    expect(later.queries).toEqual([])
    expect(h.sendEmail).not.toHaveBeenCalled()
  })
})
