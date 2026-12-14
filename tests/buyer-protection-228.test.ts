// Ticket 228: buyer orders, downloads, refunds, cases and disputes.
//   * The refund maths: tax follows the goods, by line or by amount, and
//     never more than is left.
//   * The one refund path: a request key replays, a Stripe failure marks the
//     row failed, a paid transfer is reversed, a failed reversal is owed and
//     a person is told, a lost dispute moves no card money.
//   * Case windows, the 3 business day answer clock, and the job that sends
//     unanswered cases to the admin queue once.
//   * Downloads: only the buyer, closed when refunded or held, 5 per grant,
//     and the change-of-mind window.
//   * Card disputes: emails once per dispute, a lost one splits across the
//     shops with one refund key per dispute and part.

import type Stripe from 'stripe'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  refundsList: vi.fn(),
  refundsCreate: vi.fn(),
  transfersRetrieve: vi.fn(),
  listReversals: vi.fn(),
  createReversal: vi.fn(),
  paymentIntentsRetrieve: vi.fn(async (_id: string) => ({ metadata: {} as Record<string, string> })),
  sendEmail: vi.fn(async (_m: { to: string | string[]; subject: string }) => ({ ok: true })),
  admins: vi.fn(() => ['ops@example.com']),
  sellerContact: vi.fn(async (_s: unknown, listingId: string) => ({
    email: `owner-${listingId}@example.com`,
    shopName: `Shop ${listingId}`,
  })),
  user: null as { id: string } | null,
  service: null as unknown,
}))

vi.mock('@/lib/stripe/client', () => ({
  stripe: {
    refunds: { list: h.refundsList, create: h.refundsCreate },
    transfers: { retrieve: h.transfersRetrieve, listReversals: h.listReversals, createReversal: h.createReversal },
    paymentIntents: { retrieve: h.paymentIntentsRetrieve },
  },
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/email/adminRecipients', () => ({ adminNotificationRecipients: h.admins }))
vi.mock('@/lib/marketplace/reviewDecisions', () => ({ sellerContact: h.sellerContact }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => h.service,
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) } }),
}))

import { refundAmounts, refundedSoFar, refundSellerOrder, type LineMoney, type PartMoney } from '@/lib/marketplace/refunds'
import { caseWindow, respondBy, runCaseEscalation, type CaseTiming } from '@/lib/marketplace/orders/cases'
import { caseReadySubject } from '@/lib/email/templates/shop-order'
import { DOWNLOAD_LIMIT_TEXT, FILE_HELD_TEXT, downloadFile, grantFiles, selfRefundable } from '@/lib/marketplace/orders/downloads'
import { DEFAULT_DISPUTE_FEE_CENTS, disputeFee, handleDisputeEvent, splitDispute } from '@/lib/marketplace/orders/disputes'
import { GET as downloadRoute } from '@/app/api/orders/[ref]/download/[item]/route'
import { guestToken } from '@/lib/marketplace/orders/guestLink'

const PART = '22222222-2222-4222-8222-222222222222'
const PART_B = '44444444-4444-4444-8444-444444444444'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const REFUND_ROW = '55555555-5555-4555-8555-555555555555'
const ITEM = '66666666-6666-4666-8666-666666666666'
const FILE = '77777777-7777-4777-8777-777777777777'
const BUYER = '88888888-8888-4888-8888-888888888888'
const REF = 'BQ-9S28BX00'
const DAY = 86_400_000

const eqOf = (q: FakeQuery, col: string) => q.filters.find((f) => f[0] === 'eq' && f[1] === col)?.[2]

beforeEach(() => {
  vi.clearAllMocks()
  h.admins.mockReturnValue(['ops@example.com'])
  h.user = null
  h.service = null
})

// ─── Refund maths ────────────────────────────────────────────────────────────

describe('refundAmounts', () => {
  const part: PartMoney = { items_cents: 3000, shipping_cents: 500, tax_cents: 280 }
  const lines: LineMoney[] = [
    { id: 'L1', unit_price_cents: 1000, quantity: 2, tax_cents: 160 },
    { id: 'L2', unit_price_cents: 1000, quantity: 1, tax_cents: 80 },
  ]
  const none = { goodsCents: 0, taxCents: 0, units: new Map<string, number>() }

  it('gives back everything left on a full refund', () => {
    expect(refundAmounts(part, lines, none, { kind: 'full' })).toEqual({ ok: true, goodsCents: 3500, taxCents: 280, items: [] })
    const half = { goodsCents: 1000, taxCents: 80, units: new Map([['L1', 1]]) }
    expect(refundAmounts(part, lines, half, { kind: 'full' })).toMatchObject({ goodsCents: 2500, taxCents: 200 })
  })

  it('adds tax in proportion to an amount, and the rest of the tax on the last cent', () => {
    expect(refundAmounts(part, lines, none, { kind: 'amount', goodsCents: 1750 })).toMatchObject({ goodsCents: 1750, taxCents: 140 })
    const done = { goodsCents: 1750, taxCents: 139, units: new Map<string, number>() }
    expect(refundAmounts(part, lines, done, { kind: 'amount', goodsCents: 1750 })).toMatchObject({ goodsCents: 1750, taxCents: 141 })
  })

  it('refuses an amount of $0 or more than is left', () => {
    expect(refundAmounts(part, lines, none, { kind: 'amount', goodsCents: 0 })).toMatchObject({ ok: false, code: 'too_much' })
    expect(refundAmounts(part, lines, none, { kind: 'amount', goodsCents: 3501 })).toMatchObject({ ok: false, code: 'too_much' })
  })

  it('refunds by line with that line’s tax share and no shipping', () => {
    expect(refundAmounts(part, lines, none, { kind: 'items', items: [{ orderItemId: 'L1', quantity: 1 }] })).toEqual({
      ok: true,
      goodsCents: 1000,
      taxCents: 80,
      items: [{ order_item_id: 'L1', quantity: 1 }],
    })
  })

  it('refuses more units than were bought or are left, and lines not on the order', () => {
    expect(refundAmounts(part, lines, none, { kind: 'items', items: [{ orderItemId: 'L1', quantity: 3 }] })).toMatchObject({
      ok: false,
      error: 'Only 2 left to refund on one item.',
    })
    const both = { goodsCents: 2000, taxCents: 160, units: new Map([['L1', 2]]) }
    expect(refundAmounts(part, lines, both, { kind: 'items', items: [{ orderItemId: 'L1', quantity: 1 }] })).toMatchObject({
      ok: false,
      code: 'too_much',
    })
    expect(refundAmounts(part, lines, none, { kind: 'items', items: [{ orderItemId: 'nope', quantity: 1 }] })).toMatchObject({
      ok: false,
    })
    expect(refundAmounts(part, lines, none, { kind: 'items', items: [{ orderItemId: 'L1', quantity: 0 }] })).toMatchObject({
      ok: false,
    })
  })

  it('says nothing is left once the part is refunded in full', () => {
    const all = { goodsCents: 3500, taxCents: 280, units: new Map<string, number>() }
    expect(refundAmounts(part, lines, all, { kind: 'full' })).toMatchObject({ ok: false, code: 'nothing_left' })
  })
})

describe('refundedSoFar', () => {
  it('sums pending and succeeded rows, skips failed ones, and counts units per line', () => {
    const done = refundedSoFar([
      { goods_cents: 1000, tax_cents: 80, items: [{ order_item_id: 'L1', quantity: 1 }], status: 'succeeded' },
      { goods_cents: 1000, tax_cents: 80, items: [{ order_item_id: 'L1', quantity: 1 }], status: 'pending' },
      { goods_cents: 900, tax_cents: 70, items: [{ order_item_id: 'L2', quantity: 1 }], status: 'failed' },
      { goods_cents: 300, tax_cents: 0, items: [], status: 'succeeded' },
    ])
    expect(done.goodsCents).toBe(2300)
    expect(done.taxCents).toBe(160)
    expect([...done.units]).toEqual([['L1', 2]])
  })
})

// ─── The refund path ─────────────────────────────────────────────────────────

interface RefundWorld {
  part?: Record<string, unknown>
  order?: Record<string, unknown> | null
  earlier?: Record<string, unknown> | null
  rows?: Record<string, unknown>[]
  row?: Record<string, unknown>
  begin?: { data?: unknown; error?: { code?: string; message?: string } }
  finish?: { data?: unknown; error?: { code?: string; message?: string } }
}

const basePart = {
  id: PART,
  order_id: ORDER_ID,
  items_cents: 3000,
  shipping_cents: 500,
  tax_cents: 280,
  refunded_cents: 0,
  transfer_status: 'pending',
  transfer_id: null,
}
const baseOrder = { id: ORDER_ID, public_ref: REF, status: 'paid', stripe_payment_intent_id: 'pi_1' }
const baseRow = {
  id: REFUND_ROW,
  status: 'pending',
  amount_cents: 3780,
  goods_cents: 3500,
  tax_cents: 280,
  owed_cents: 0,
  stripe_refund_id: null,
  seller_pays: true,
  finished_at: null,
}

function refundWorld(w: RefundWorld = {}) {
  return fakeService({
    answer: (q) => {
      if (q.table === 'seller_orders') return { data: w.part ?? basePart }
      if (q.table === 'orders') return { data: w.order === undefined ? baseOrder : w.order }
      if (q.table === 'order_items') {
        return {
          data: [
            { id: 'L1', unit_price_cents: 1000, quantity: 2, tax_cents: 160 },
            { id: 'L2', unit_price_cents: 1000, quantity: 1, tax_cents: 80 },
          ],
        }
      }
      if (q.table === 'refunds') {
        if (eqOf(q, 'request_key') !== undefined) return { data: w.earlier ?? null }
        if (eqOf(q, 'seller_order_id') !== undefined) return { data: w.rows ?? [] }
        if (eqOf(q, 'id') !== undefined) return { data: w.row ?? baseRow }
      }
      return undefined
    },
    rpc: (name) => {
      if (name === 'begin_refund') return w.begin ?? { data: REFUND_ROW }
      if (name === 'finish_refund') return w.finish ?? { data: { changed: true, owed_cents: 0 } }
      return undefined
    },
  })
}

describe('refundSellerOrder', () => {
  beforeEach(() => {
    h.refundsList.mockResolvedValue({ data: [] })
    h.refundsCreate.mockResolvedValue({ id: 're_1' })
  })

  it('reserves the row, refunds at Stripe once, then finishes the books', async () => {
    const f = refundWorld()
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller', requestKey: 'seller:k1' })
    expect(r).toMatchObject({ ok: true, refundId: REFUND_ROW, amountCents: 3780, stripeRefundId: 're_1', changed: true })
    expect(f.rpcs.map((x) => x.name)).toEqual(['begin_refund', 'finish_refund'])
    expect(f.rpcs[0]!.args).toMatchObject({ p_request_key: 'seller:k1', p_goods_cents: 3500, p_tax_cents: 280, p_seller_pays: true })
    expect(h.refundsCreate).toHaveBeenCalledTimes(1)
    expect(h.refundsCreate.mock.calls[0]![0]).toMatchObject({ payment_intent: 'pi_1', amount: 3780 })
    expect(h.refundsCreate.mock.calls[0]![1]).toEqual({ idempotencyKey: `refund:${REFUND_ROW}:first` })
    expect(h.createReversal).not.toHaveBeenCalled()
    expect(f.rpcs[1]!.args).toMatchObject({ p_stripe_refund_id: 're_1', p_reversal_id: '', p_reversed_cents: 0 })
  })

  it('hands back a finished refund for the same key without touching Stripe', async () => {
    const f = refundWorld({
      earlier: { ...baseRow, status: 'succeeded', stripe_refund_id: 're_0', seller_order_id: PART, owed_cents: 120 },
    })
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller', requestKey: 'seller:k1' })
    expect(r).toMatchObject({ ok: true, changed: false, stripeRefundId: 're_0', owedCents: 120 })
    expect(f.rpcs).toEqual([])
    expect(h.refundsCreate).not.toHaveBeenCalled()
  })

  it('reuses a Stripe refund already made for this row', async () => {
    h.refundsList.mockResolvedValue({ data: [{ id: 're_9', status: 'succeeded', metadata: { refund_row_id: REFUND_ROW } }] })
    const f = refundWorld()
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'admin' })
    expect(r).toMatchObject({ ok: true, stripeRefundId: 're_9' })
    expect(h.refundsCreate).not.toHaveBeenCalled()
  })

  it('marks the row failed when Stripe refuses, and keeps the books unchanged', async () => {
    h.refundsCreate.mockRejectedValue(Object.assign(new Error('card_declined'), { type: 'StripeCardError', statusCode: 402 }))
    const f = refundWorld()
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    expect(r).toMatchObject({ ok: false, code: 'stripe' })
    expect(f.rpcs.map((x) => x.name)).toEqual(['begin_refund', 'fail_refund'])
  })

  it('finishes with the refund Stripe made when the call timed out (sweep M3)', async () => {
    h.refundsCreate.mockRejectedValue(Object.assign(new Error('timeout'), { type: 'StripeConnectionError' }))
    // Nothing before the call, then the refund that went through anyway.
    h.refundsList
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: [{ id: 're_late', status: 'pending', metadata: { refund_row_id: REFUND_ROW } }] })
    const f = refundWorld()
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    expect(r).toMatchObject({ ok: true, stripeRefundId: 're_late' })
    expect(h.refundsCreate).toHaveBeenCalledTimes(1)
    expect(f.rpcs.map((x) => x.name)).toEqual(['begin_refund', 'finish_refund'])
    expect(f.rpcs[1]!.args).toMatchObject({ p_stripe_refund_id: 're_late' })
  })

  it('keeps the row pending and tells a person when Stripe cannot say (sweep M3)', async () => {
    h.refundsCreate.mockRejectedValue(Object.assign(new Error('Stripe 503'), { type: 'StripeAPIError', statusCode: 503 }))
    const f = refundWorld()
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    expect(r).toMatchObject({ ok: false, code: 'stripe' })
    expect(f.rpcs.map((x) => x.name)).toEqual(['begin_refund'])
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0].to).toEqual(['ops@example.com'])
  })

  it('moves no card money for a lost dispute', async () => {
    const f = refundWorld({ order: { ...baseOrder, stripe_payment_intent_id: null } })
    const r = await refundSellerOrder(f.client as never, {
      partId: PART,
      scope: { kind: 'full' },
      source: 'dispute',
      noStripeRefund: true,
      disputeFeeCents: 1500,
    })
    expect(r).toMatchObject({ ok: true, stripeRefundId: null })
    expect(h.refundsList).not.toHaveBeenCalled()
    expect(h.refundsCreate).not.toHaveBeenCalled()
    expect(f.rpcs[0]!.args).toMatchObject({ p_dispute_fee: 1500 })
    expect(f.rpcs[1]!.args).toMatchObject({ p_stripe_refund_id: '' })
  })

  it('refuses an order with no card payment unless the money already left', async () => {
    const f = refundWorld({ order: { ...baseOrder, stripe_payment_intent_id: null } })
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    expect(r).toMatchObject({ ok: false, code: 'not_allowed' })
    expect(f.rpcs).toEqual([])
  })

  it('reverses the goods from a paid transfer, capped at what is left on it', async () => {
    h.transfersRetrieve.mockResolvedValue({ amount: 3000, amount_reversed: 500 })
    h.listReversals.mockResolvedValue({ data: [] })
    h.createReversal.mockResolvedValue({ id: 'trr_1', amount: 2500 })
    const f = refundWorld({
      part: { ...basePart, transfer_status: 'paid', transfer_id: 'tr_1' },
      finish: { data: { changed: true, owed_cents: 1000 } },
    })
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    expect(h.createReversal.mock.calls[0]![1]).toMatchObject({ amount: 2500 })
    expect(f.rpcs[1]!.args).toMatchObject({ p_reversal_id: 'trr_1', p_reversed_cents: 2500 })
    expect(r).toMatchObject({ ok: true, owedCents: 1000 })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('takes nothing back from the shop when the refund is our error', async () => {
    const f = refundWorld({
      part: { ...basePart, transfer_status: 'paid', transfer_id: 'tr_1' },
      row: { ...baseRow, seller_pays: false },
    })
    await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'admin', sellerPays: false })
    expect(f.rpcs[0]!.args).toMatchObject({ p_seller_pays: false })
    expect(h.transfersRetrieve).not.toHaveBeenCalled()
  })

  it('records a failed reversal as owed and tells the admins', async () => {
    h.transfersRetrieve.mockRejectedValue(new Error('insufficient_funds'))
    const f = refundWorld({
      part: { ...basePart, transfer_status: 'paid', transfer_id: 'tr_1' },
      finish: { data: { changed: true, owed_cents: 3500 } },
    })
    const r = await refundSellerOrder(f.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    expect(r).toMatchObject({ ok: true, owedCents: 3500, stripeRefundId: 're_1' })
    expect(f.rpcs[1]!.args).toMatchObject({ p_reversal_id: '', p_reversed_cents: 0 })
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0].to).toEqual(['ops@example.com'])
  })

  it('maps the database refusals', async () => {
    const tooMuch = refundWorld({ begin: { error: { code: 'P0001', message: 'refund_exceeds_part' } } })
    expect(
      await refundSellerOrder(tooMuch.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    ).toMatchObject({ ok: false, code: 'too_much' })
    // 227's cancels refunded before the refunds table: no rows, money gone.
    const legacy = refundWorld({ part: { ...basePart, refunded_cents: 3780 } })
    expect(
      await refundSellerOrder(legacy.client as never, { partId: PART, scope: { kind: 'full' }, source: 'seller' })
    ).toMatchObject({ ok: false, code: 'nothing_left' })
    expect(legacy.rpcs).toEqual([])
  })
})

// ─── Cases ───────────────────────────────────────────────────────────────────

describe('caseWindow', () => {
  const shipped = '2026-12-01T15:00:00.000Z'
  const at = (days: number, from = shipped) => new Date(new Date(from).getTime() + days * DAY)
  const sent: CaseTiming = { fulfillment_status: 'shipped', shipped_at: shipped, delivered_at: null, paid_at: '2026-11-30T15:00:00.000Z' }

  it('lets a shopper ask to cancel only before it ships', () => {
    expect(caseWindow('cancel_request', { ...sent, fulfillment_status: 'to_ship', shipped_at: null }, at(0))).toEqual({ ok: true })
    expect(caseWindow('cancel_request', sent, at(0)).ok).toBe(false)
    expect(caseWindow('not_as_described', { ...sent, fulfillment_status: 'canceled' }, at(1)).ok).toBe(false)
  })

  it('opens Not Received 14 days after shipping and closes it at 37', () => {
    const early = caseWindow('not_received', sent, at(10))
    expect(early).toMatchObject({ ok: false, opensAt: at(14).toISOString() })
    expect(caseWindow('not_received', sent, at(15))).toEqual({ ok: true })
    expect(caseWindow('not_received', sent, at(38)).ok).toBe(false)
  })

  it('refuses Not Received before shipping, once marked delivered early, and on digital items', () => {
    expect(caseWindow('not_received', { ...sent, fulfillment_status: 'to_ship', shipped_at: null }, at(20)).ok).toBe(false)
    expect(caseWindow('not_received', { ...sent, delivered_at: at(3).toISOString() }, at(20)).ok).toBe(false)
    expect(caseWindow('not_received', { ...sent, fulfillment_status: 'digital_ready' }, at(20)).ok).toBe(false)
  })

  it('gives Not as Described 30 days from delivery, or from payment for digital', () => {
    const delivered = { ...sent, fulfillment_status: 'delivered', delivered_at: at(3).toISOString() }
    expect(caseWindow('not_as_described', delivered, at(29, delivered.delivered_at))).toEqual({ ok: true })
    expect(caseWindow('not_as_described', delivered, at(31, delivered.delivered_at)).ok).toBe(false)
    // Shipped, not yet arrived: from the 14 day auto mark.
    expect(caseWindow('not_as_described', sent, at(5))).toMatchObject({ ok: false, opensAt: at(14).toISOString() })
    const digital = { ...sent, fulfillment_status: 'digital_ready', shipped_at: null }
    expect(caseWindow('not_as_described', digital, at(10, sent.paid_at!))).toEqual({ ok: true })
    expect(caseWindow('not_as_described', digital, at(31, sent.paid_at!)).ok).toBe(false)
  })
})

describe('respondBy', () => {
  it('is 11:59 PM Eastern three business days on, skipping the weekend', () => {
    // Thursday 10 Dec, 10 AM ET → Tuesday 15 Dec.
    expect(respondBy(new Date('2026-12-10T15:00:00Z'))).toBe('2026-12-16T04:59:00.000Z')
    // Friday 11 Dec, 10 PM ET (Saturday in UTC) still counts from Friday.
    expect(respondBy(new Date('2026-12-12T03:00:00Z'))).toBe('2026-12-17T04:59:00.000Z')
  })
})

describe('runCaseEscalation', () => {
  const caseRow = (id: string) => ({
    id,
    seller_order_id: PART,
    order_id: ORDER_ID,
    kind: 'not_received',
    status: 'open',
    buyer_note: 'Never came',
    seller_note: null,
    respond_by: '2026-12-09T04:59:00.000Z',
    escalated_at: null,
  })

  it('sends each unanswered case to the queue once, and tells the admins', async () => {
    const f = fakeService({
      answer: (q) => {
        if (q.table === 'order_cases' && q.op === 'select') return { data: [caseRow('c1'), caseRow('c2')] }
        // c2 was escalated by the shopper a moment ago.
        if (q.table === 'order_cases' && q.op === 'update') return { data: eqOf(q, 'id') === 'c1' ? [{ id: 'c1' }] : [] }
        if (q.table === 'seller_orders') return { data: { id: PART, listing_id: 'L', orders: { id: ORDER_ID, public_ref: REF, email: 'b@example.com' } } }
        return undefined
      },
    })
    const r = { casesEscalated: 0, failed: 0 }
    await runCaseEscalation(f.client as never, new Date('2026-12-10T12:00:00Z'), r)
    expect(r).toEqual({ casesEscalated: 1, failed: 0 })
    expect(h.sendEmail.mock.calls[0]![0].subject).toBe(caseReadySubject(REF))
    const queued = f.queries.filter((q) => q.table === 'moderation_queue')
    expect(queued).toHaveLength(1)
    expect(queued[0]!.rows).toMatchObject({ queue_type: 'order_case', entity_id: 'c1', priority: 2 })
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    const read = f.queries.find((q) => q.table === 'order_cases' && q.op === 'select')!
    expect(read.filters).toContainEqual(['lte', 'respond_by', '2026-12-10T12:00:00.000Z'])
    expect(read.filters).toContainEqual(['is', 'escalated_at', null])
  })

  it('throws when the cases cannot be read, so the cron run shows red', async () => {
    const f = fakeService({ answer: () => ({ error: { message: 'down' } }) })
    await expect(runCaseEscalation(f.client as never, new Date(), { casesEscalated: 0, failed: 0 })).rejects.toThrow(
      'case read failed'
    )
  })
})

// ─── Downloads ───────────────────────────────────────────────────────────────

describe('grantFiles and selfRefundable', () => {
  it('keeps only well-formed files', () => {
    expect(grantFiles(null)).toEqual([])
    expect(grantFiles([{ id: 'f', storage_path: 'a/b.zip', filename: 'b.zip' }, { id: 1 }, null, 'x'])).toHaveLength(1)
  })

  it('opens self refunds for 3 days on lines not downloaded and not refunded', () => {
    const paid = '2026-12-01T15:00:00.000Z'
    const lines = [
      { id: 'a', quantity: 2, first_download_at: null },
      { id: 'b', quantity: 1, first_download_at: '2026-12-01T16:00:00.000Z' },
      { id: 'c', quantity: 1, first_download_at: null },
    ]
    const refunded = new Map([
      ['a', 1],
      ['c', 1],
    ])
    expect(selfRefundable(lines, refunded, paid, new Date('2026-12-03T15:00:00Z'))).toEqual([{ orderItemId: 'a', quantity: 1 }])
    expect(selfRefundable(lines, new Map(), paid, new Date('2026-12-04T15:00:01Z'))).toEqual([])
    expect(selfRefundable(lines, new Map(), null, new Date('2026-12-02T15:00:00Z'))).toEqual([])
  })
})

interface DownloadWorld {
  order?: Record<string, unknown> | null
  grant?: Record<string, unknown> | null
  part?: Record<string, unknown>
  refunds?: Record<string, unknown>[]
  use?: { data?: unknown; error?: { code?: string; message?: string } }
  /** The product_files row; null is a removed file. */
  file?: { scan_status: string } | null
}

function downloadWorld(w: DownloadWorld = {}) {
  const signed = vi.fn(async () => ({ data: { signedUrl: 'https://files.example.com/signed' } }))
  const f = fakeService({
    answer: (q) => {
      if (q.table === 'orders') {
        return {
          data:
            w.order === undefined
              ? { id: ORDER_ID, public_ref: REF, email: 'b@example.com', profile_id: BUYER, status: 'paid', needs_review: false }
              : w.order,
        }
      }
      if (q.table === 'download_grants') {
        return {
          data:
            w.grant === undefined
              ? {
                  id: 'g1',
                  order_id: ORDER_ID,
                  seller_order_id: PART,
                  order_item_id: ITEM,
                  files: [{ id: FILE, storage_path: 'l/p/beats.zip', filename: 'beats.zip', mime: null, bytes: 10 }],
                  download_count: 0,
                  max_downloads: 5,
                }
              : w.grant,
        }
      }
      if (q.table === 'seller_orders') {
        return {
          data: w.part ?? { refunded_cents: 0, items_cents: 2000, shipping_cents: 0, tax_cents: 0, fulfillment_status: 'digital_ready' },
        }
      }
      if (q.table === 'refunds') return { data: w.refunds ?? [] }
      if (q.table === 'order_items') return { data: { quantity: 1, title: 'Beat Pack' } }
      if (q.table === 'product_files') return { data: w.file === undefined ? { scan_status: 'clean' } : w.file }
      return undefined
    },
    rpc: (name) => (name === 'use_download' ? (w.use ?? { data: 1 }) : undefined),
  })
  const client = { ...f.client, storage: { from: () => ({ createSignedUrl: signed }) } }
  return { ...f, client, signed }
}

describe('downloadFile', () => {
  const args = { ref: REF, orderItemId: ITEM, fileId: null, userId: BUYER }

  it('counts the download and hands back a 15 minute signed link', async () => {
    const w = downloadWorld()
    expect(await downloadFile(w.client as never, args)).toEqual({ ok: true, url: 'https://files.example.com/signed' })
    expect(w.rpcs).toEqual([{ name: 'use_download', args: { p_grant_id: 'g1' } }])
    expect(w.signed).toHaveBeenCalledWith('l/p/beats.zip', 900, { download: 'beats.zip' })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('emails the shopper on the fifth download', async () => {
    const w = downloadWorld({ use: { data: 5 } })
    expect((await downloadFile(w.client as never, args)).ok).toBe(true)
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0].to).toBe('b@example.com')
  })

  it('refuses a file flagged or not yet scanned, and opens a removed one', async () => {
    for (const scan_status of ['flagged', 'not_scanned']) {
      const w = downloadWorld({ file: { scan_status } })
      expect(await downloadFile(w.client as never, args)).toEqual({ ok: false, status: 409, message: FILE_HELD_TEXT })
      expect(w.rpcs).toEqual([])
    }
    expect((await downloadFile(downloadWorld({ file: null }).client as never, args)).ok).toBe(true)
  })

  it('gives anyone but the buyer the same 404 as a wrong order', async () => {
    const w = downloadWorld()
    expect(await downloadFile(w.client as never, { ...args, userId: 'someone-else' })).toMatchObject({ ok: false, status: 404 })
    expect(w.queries.some((q) => q.table === 'download_grants')).toBe(false)
    expect(await downloadFile(w.client as never, { ...args, fileId: 'no-such-file' })).toMatchObject({ status: 404 })
  })

  it('closes downloads on refunded, held and refunded-line orders', async () => {
    const order = { id: ORDER_ID, public_ref: REF, email: 'b@example.com', profile_id: BUYER, needs_review: false }
    expect(await downloadFile(downloadWorld({ order: { ...order, status: 'refunded' } }).client as never, args)).toMatchObject({
      status: 410,
    })
    expect(
      await downloadFile(downloadWorld({ order: { ...order, status: 'paid', needs_review: true } }).client as never, args)
    ).toMatchObject({ status: 409 })
    const lineBack = downloadWorld({
      refunds: [{ goods_cents: 2000, tax_cents: 0, items: [{ order_item_id: ITEM, quantity: 1 }], status: 'succeeded' }],
    })
    expect(await downloadFile(lineBack.client as never, args)).toMatchObject({ status: 410 })
    expect(lineBack.rpcs).toEqual([])
  })

  it('stops at 5, before and inside the database', async () => {
    const grant = {
      id: 'g1',
      order_id: ORDER_ID,
      seller_order_id: PART,
      order_item_id: ITEM,
      files: [{ id: FILE, storage_path: 'l/p/beats.zip', filename: 'beats.zip' }],
      download_count: 5,
      max_downloads: 5,
    }
    const full = downloadWorld({ grant })
    expect(await downloadFile(full.client as never, args)).toEqual({ ok: false, status: 429, message: DOWNLOAD_LIMIT_TEXT })
    expect(full.rpcs).toEqual([])
    const race = downloadWorld({ use: { error: { code: 'P0001', message: 'download_limit' } } })
    expect(await downloadFile(race.client as never, args)).toMatchObject({ status: 429 })
    expect(race.signed).not.toHaveBeenCalled()
  })
})

describe('the download route', () => {
  const call = (ref: string, item: string, query = '') =>
    downloadRoute(new Request(`https://example.com/api/orders/${ref}/download/${item}${query}`), {
      params: Promise.resolve({ ref, item }),
    })

  it('404s a malformed ref, item or file before reading anything', async () => {
    expect((await call('not-a-ref', ITEM)).status).toBe(404)
    expect((await call(REF, 'abc')).status).toBe(404)
    expect((await call(REF, ITEM, '?file=../x')).status).toBe(404)
  })

  it('sends a signed-out shopper to sign in and back', async () => {
    const res = await call(REF, ITEM)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(`https://example.com/sign-in?next=${encodeURIComponent(`/orders/${REF}`)}`)
  })

  it('redirects the buyer to the signed link, never cached', async () => {
    h.user = { id: BUYER }
    h.service = downloadWorld().client
    const res = await call(REF, ITEM, `?file=${FILE}`)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('https://files.example.com/signed')
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('lets a guest order download with its link token, and nothing else', async () => {
    process.env.ORDER_LINK_SECRET = 'test-secret-that-is-long-enough-0123456789'
    const order = { id: ORDER_ID, public_ref: REF, email: 'b@example.com', profile_id: null, status: 'paid', needs_review: false }
    h.service = downloadWorld({ order }).client
    const res = await call(REF, ITEM, `?file=${FILE}&t=${guestToken(REF)}`)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('https://files.example.com/signed')
    // A wrong token is the same 404 as a wrong order, not a sign-in.
    expect((await call(REF, ITEM, `?t=${'x'.repeat(32)}`)).status).toBe(404)
    // A signed-in shopper's order never opens with a token.
    h.service = downloadWorld().client
    expect((await call(REF, ITEM, `?t=${guestToken(REF)}`)).status).toBe(404)
    delete process.env.ORDER_LINK_SECRET
  })

  it('shows the reason when a download is closed', async () => {
    h.user = { id: BUYER }
    h.service = downloadWorld({ use: { error: { message: 'download_limit' } } }).client
    const res = await call(REF, ITEM)
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: DOWNLOAD_LIMIT_TEXT })
  })
})

// ─── Disputes ────────────────────────────────────────────────────────────────

describe('disputeFee and splitDispute', () => {
  const bts = (fees: number[]) => ({ balance_transactions: fees.map((fee) => ({ fee })) }) as unknown as Stripe.Dispute

  it('uses the fee Stripe charged, or the default', () => {
    expect(disputeFee(bts([2000, 0]))).toBe(2000)
    expect(disputeFee(bts([]))).toBe(DEFAULT_DISPUTE_FEE_CENTS)
  })

  const parts = [
    { id: 'A', goodsCents: 4000, taxCents: 400, leftCents: 4400 },
    { id: 'B', goodsCents: 1000, taxCents: 100, leftCents: 1100 },
    { id: 'C', goodsCents: 900, taxCents: 0, leftCents: 0 },
  ]

  it('refunds each live part in full when the dispute covers what is left', () => {
    expect(splitDispute(parts, 5500, 1500)).toEqual([
      { partId: 'A', scope: { kind: 'full' }, feeCents: 1200 },
      { partId: 'B', scope: { kind: 'full' }, feeCents: 300 },
    ])
  })

  it('splits a part dispute by what each part has left, as goods before tax', () => {
    expect(splitDispute(parts, 2750, 1501)).toEqual([
      { partId: 'A', scope: { kind: 'amount', goodsCents: 2000 }, feeCents: 1201 },
      { partId: 'B', scope: { kind: 'amount', goodsCents: 500 }, feeCents: 300 },
    ])
    expect(splitDispute([{ ...parts[2]! }], 1000, 1500)).toEqual([])
  })
})

describe('handleDisputeEvent', () => {
  const dispute = (over: Partial<Stripe.Dispute> = {}) =>
    ({
      id: 'dp_1',
      payment_intent: 'pi_1',
      charge: 'ch_1',
      amount: 5500,
      status: 'needs_response',
      reason: 'product_not_received',
      created: 1765400000,
      evidence_details: { due_by: 1766400000 },
      balance_transactions: [{ fee: 1500 }],
      ...over,
    }) as unknown as Stripe.Dispute

  const partRows = [
    { id: PART, listing_id: 'LA', items_cents: 4000, shipping_cents: 0, tax_cents: 400, refunded_cents: 0 },
    { id: PART_B, listing_id: 'LB', items_cents: 1000, shipping_cents: 0, tax_cents: 100, refunded_cents: 0 },
  ]

  function disputeWorld(w: {
    order?: unknown
    orderById?: unknown
    inserted?: boolean
    outcome?: string | null
    closedAt?: string | null
    recoveredAt?: string | null
    /** fulfillment_status per part (F1); none means shipped. */
    status?: Record<string, string>
    /** refunded_cents per part once the dispute's refund is recorded. */
    refundedAfter?: Record<string, number>
    cancel?: { data?: unknown; error?: { code?: string } }
  } = {}) {
    const rows = partRows.map((p) => ({ ...p, fulfillment_status: w.status?.[p.id] ?? 'shipped', refund_id: null }))
    return fakeService({
      answer: (q) => {
        if (q.table === 'orders' && 'orderById' in w && eqOf(q, 'id') !== undefined) return { data: w.orderById }
        if (q.table === 'orders') {
          return { data: w.order === undefined ? { ...baseOrder, stripe_payment_intent_id: 'pi_1' } : w.order }
        }
        if (q.table === 'order_disputes' && q.op === 'upsert') return { data: w.inserted === false ? [] : [{ id: 'd1' }] }
        if (q.table === 'order_disputes' && q.op === 'update' && q.single === 'single') {
          return {
            data: {
              id: 'd1',
              order_id: ORDER_ID,
              amount_cents: 5500,
              fee_cents: 1500,
              reason: 'product_not_received',
              evidence_due_by: '2026-12-22T09:20:00.000Z',
              closed_at: w.closedAt ?? null,
              recovered_at: w.recoveredAt ?? null,
              outcome: w.outcome ?? null,
            },
          }
        }
        if (q.table === 'seller_orders' && q.single === 'maybe' && q.cols === 'refunded_cents') {
          return { data: { refunded_cents: w.refundedAfter?.[eqOf(q, 'id') as string] ?? 0 } }
        }
        if (q.table === 'seller_orders' && q.single === 'maybe') {
          const id = eqOf(q, 'id')
          const p = rows.find((r) => r.id === id)!
          return { data: { ...basePart, ...p } }
        }
        if (q.table === 'seller_orders') return { data: rows }
        if (q.table === 'order_items') return { data: [] }
        if (q.table === 'refunds' && eqOf(q, 'request_key') !== undefined) return { data: null }
        if (q.table === 'refunds' && eqOf(q, 'seller_order_id') !== undefined) return { data: [] }
        if (q.table === 'refunds' && eqOf(q, 'id') !== undefined) {
          return { data: { ...baseRow, id: `row-${eqOf(q, 'id')}`, amount_cents: 1000, goods_cents: 900, tax_cents: 100 } }
        }
        return undefined
      },
      rpc: (name, args) => {
        if (name === 'begin_refund') return { data: args.p_seller_order_id }
        if (name === 'finish_refund') return { data: { changed: true, owed_cents: 0 } }
        if (name === 'cancel_seller_order') return w.cancel ?? { data: true }
        return undefined
      },
    })
  }

  it('ignores disputes on charges that are not Shop orders', async () => {
    const f = disputeWorld({ order: null })
    await handleDisputeEvent(f.client as never, dispute())
    expect(f.queries.map((q) => q.table)).toEqual(['orders'])
    expect(h.paymentIntentsRetrieve).toHaveBeenCalledWith('pi_1')
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('finds the order from the payment when the dispute lands before checkout.session.completed', async () => {
    h.paymentIntentsRetrieve.mockResolvedValueOnce({ metadata: { purpose: 'order', order_id: ORDER_ID } })
    const f = disputeWorld({ order: null, orderById: { id: ORDER_ID, public_ref: REF, status: 'pending' } })
    await handleDisputeEvent(f.client as never, dispute())
    const byId = f.queries.find((q) => q.table === 'orders' && eqOf(q, 'id') !== undefined)!
    expect(eqOf(byId, 'id')).toBe(ORDER_ID)
    const upsert = f.queries.find((q) => q.op === 'upsert')!
    expect(upsert.rows).toMatchObject({ stripe_dispute_id: 'dp_1', order_id: ORDER_ID })
    expect(h.sendEmail).toHaveBeenCalledTimes(3)
  })

  it('throws when an early dispute names an order that is not there, so Stripe retries', async () => {
    h.paymentIntentsRetrieve.mockResolvedValueOnce({ metadata: { purpose: 'order', order_id: ORDER_ID } })
    const f = disputeWorld({ order: null, orderById: null })
    await expect(handleDisputeEvent(f.client as never, dispute())).rejects.toThrow(`order ${ORDER_ID} not found`)
    expect(f.queries.some((q) => q.table === 'order_disputes')).toBe(false)
  })

  it('waits for the payment to be recorded before settling a dispute that closed early', async () => {
    h.paymentIntentsRetrieve.mockResolvedValueOnce({ metadata: { purpose: 'order', order_id: ORDER_ID } })
    const f = disputeWorld({ order: null, orderById: { id: ORDER_ID, public_ref: REF, status: 'pending' }, inserted: false, outcome: 'lost' })
    await expect(handleDisputeEvent(f.client as never, dispute({ status: 'lost' }))).rejects.toThrow('before the payment was recorded')
    expect(f.rpcs).toEqual([])
  })

  it('emails each shop and the admins when it makes the row, and not on a repeat', async () => {
    const first = disputeWorld()
    await handleDisputeEvent(first.client as never, dispute())
    expect(h.sendEmail).toHaveBeenCalledTimes(3)
    expect(h.sendEmail.mock.calls.map((c) => c[0].to)).toEqual([
      'owner-LA@example.com',
      'owner-LB@example.com',
      ['ops@example.com'],
    ])
    const upsert = first.queries.find((q) => q.op === 'upsert')!
    expect(upsert.rows).toMatchObject({ stripe_dispute_id: 'dp_1', order_id: ORDER_ID, amount_cents: 5500, fee_cents: 1500 })

    h.sendEmail.mockClear()
    const again = disputeWorld({ inserted: false })
    await handleDisputeEvent(again.client as never, dispute({ status: 'under_review' }))
    expect(h.sendEmail).not.toHaveBeenCalled()
    expect(again.rpcs).toEqual([])
  })

  it('closes a won dispute without touching the money', async () => {
    const f = disputeWorld({ inserted: false, outcome: 'won' })
    await handleDisputeEvent(f.client as never, dispute({ status: 'won' }))
    expect(f.rpcs).toEqual([])
    const updates = f.queries.filter((q) => q.table === 'order_disputes' && q.op === 'update')
    expect(updates[0]!.values).toMatchObject({ outcome: 'won', status: 'won' })
    expect(updates[1]!.values).toHaveProperty('closed_at')
  })

  it('recovers a lost dispute from each shop with one key per dispute and part, then marks it', async () => {
    const f = disputeWorld({ inserted: false, outcome: 'lost' })
    await handleDisputeEvent(f.client as never, dispute({ status: 'lost' }))
    const begins = f.rpcs.filter((r) => r.name === 'begin_refund')
    expect(begins.map((b) => b.args.p_request_key)).toEqual([`dispute:dp_1:${PART}`, `dispute:dp_1:${PART_B}`])
    expect(begins.map((b) => b.args.p_dispute_fee)).toEqual([1200, 300])
    expect(begins.every((b) => b.args.p_source === 'dispute' && b.args.p_seller_pays === true)).toBe(true)
    expect(h.refundsCreate).not.toHaveBeenCalled()
    // One "you repay" email per shop.
    expect(h.sendEmail.mock.calls.map((c) => c[0].to)).toEqual(['owner-LA@example.com', 'owner-LB@example.com'])
    const marks = f.queries.filter((q) => q.table === 'order_disputes' && q.op === 'update').map((q) => Object.keys(q.values as object))
    expect(marks).toContainEqual(['recovered_at'])
    expect(marks).toContainEqual(['closed_at'])
  })

  // Rehearsal finding F1 (229): the part stayed to_ship with Mark Shipped live.
  it('cancels a part the lost dispute refunded in full that has not shipped, and tells that shop not to ship', async () => {
    const f = disputeWorld({
      inserted: false,
      outcome: 'lost',
      status: { [PART]: 'to_ship' },
      refundedAfter: { [PART]: 4400, [PART_B]: 1100 },
    })
    await handleDisputeEvent(f.client as never, dispute({ status: 'lost' }))
    const cancels = f.rpcs.filter((r) => r.name === 'cancel_seller_order')
    expect(cancels).toEqual([
      {
        name: 'cancel_seller_order',
        args: { p_seller_order_id: PART, p_reason: 'dispute_lost', p_refund_id: '', p_refunded_cents: 4400 },
      },
    ])
    const emails = h.sendEmail.mock.calls.map((c) => c[0] as unknown as { to: string; react: unknown })
    expect(emails.map((e) => [e.to, JSON.stringify(e.react).includes('This order is canceled')])).toEqual([
      ['owner-LA@example.com', true],
      ['owner-LB@example.com', false],
    ])
  })

  it('leaves an unshipped part open when the dispute took back only some of it', async () => {
    const f = disputeWorld({
      inserted: false,
      outcome: 'lost',
      status: { [PART]: 'to_ship', [PART_B]: 'to_ship' },
      refundedAfter: { [PART]: 2200, [PART_B]: 550 },
    })
    await handleDisputeEvent(f.client as never, dispute({ status: 'lost', amount: 2750 }))
    expect(f.rpcs.filter((r) => r.name === 'cancel_seller_order')).toEqual([])
  })

  it('throws when the cancel fails, so Stripe retries before recovered_at is set', async () => {
    const f = disputeWorld({
      inserted: false,
      outcome: 'lost',
      status: { [PART]: 'to_ship' },
      refundedAfter: { [PART]: 4400 },
      cancel: { error: { code: '57014' } },
    })
    await expect(handleDisputeEvent(f.client as never, dispute({ status: 'lost' }))).rejects.toThrow(`cancel of ${PART} failed`)
    const marks = f.queries.filter((q) => q.table === 'order_disputes' && q.op === 'update').map((q) => Object.keys(q.values as object))
    expect(marks).not.toContainEqual(['recovered_at'])
  })

  it('does not recover twice once recovered_at is set', async () => {
    const f = disputeWorld({ inserted: false, outcome: 'lost', recoveredAt: '2026-12-10T00:00:00Z', closedAt: '2026-12-10T00:00:00Z' })
    await handleDisputeEvent(f.client as never, dispute({ status: 'lost' }))
    expect(f.rpcs).toEqual([])
    expect(f.queries.filter((q) => q.table === 'order_disputes' && q.op === 'update')).toHaveLength(1)
  })

  it('throws on a failed write so Stripe sends the event again', async () => {
    const f = fakeService({
      answer: (q) =>
        q.table === 'orders' ? { data: { id: ORDER_ID, public_ref: REF } } : { error: { code: '57014', message: 'timeout' } },
    })
    await expect(handleDisputeEvent(f.client as never, dispute())).rejects.toThrow('order_disputes insert failed')
  })
})
