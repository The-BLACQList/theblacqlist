// Ticket 227: seller fulfilment, the ship-by clock and transfers.
//   * The date maths behind the Mail Order Rule clock (shipping policy §5).
//   * The cron job: one transfer per part for exactly its payout, never two;
//     new-seller waits and freezes respected; failures back off and alert at 3;
//     the reminder, delay notice and 7-day auto-cancel, each sent once and
//     retried when the send fails; delivered after 14 days.
//   * The seller and shopper buttons check who is asking.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  transfersList: vi.fn(),
  transfersCreate: vi.fn(),
  piRetrieve: vi.fn(),
  refundsList: vi.fn(),
  refundsCreate: vi.fn(),
  sendEmail: vi.fn(async (_m: { to: string | string[]; subject: string }) => ({ ok: true })),
  admins: vi.fn(() => ['ops@example.com']),
  sellerContact: vi.fn(async (_s: unknown, listingId: string) => ({
    email: `owner-${listingId}@example.com`,
    shopName: `Shop ${listingId}`,
  })),
  // The signed-in user and the listings they own, for the actions.
  user: null as { id: string } | null,
  owns: [] as string[],
  service: null as unknown,
}))

vi.mock('@/lib/stripe/client', () => ({
  stripe: {
    transfers: { list: h.transfersList, create: h.transfersCreate },
    paymentIntents: { retrieve: h.piRetrieve },
    refunds: { list: h.refundsList, create: h.refundsCreate },
  },
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/email/adminRecipients', () => ({ adminNotificationRecipients: h.admins }))
vi.mock('@/lib/marketplace/reviewDecisions', () => ({ sellerContact: h.sellerContact }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => h.service,
  createClient: async () => {
    const session = fakeService({
      answer: (q) => {
        if (q.table !== 'listings') return undefined
        const id = q.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2] as string
        return { data: h.owns.includes(id) ? { id } : null }
      },
    }).client
    return { ...session, auth: { getUser: async () => ({ data: { user: h.user } }) } }
  },
}))

import {
  addCalendarDays,
  autoCancelDue,
  businessDaysUntil,
  delayNoticeDue,
  easternNow,
  nextTransferRetry,
  normalizeTracking,
  payoutLabel,
  reminderDue,
  revisedDateProblem,
  shipByCountdown,
  subtractBusinessDays,
  trackingUrl,
} from '@/lib/marketplace/fulfilment'
import { orderHeldSubject } from '@/lib/email/templates/shop-order'
import { runClock, runDelivered, runTransfers, type FulfilmentJobResult } from '@/lib/marketplace/orders/fulfilmentJob'
import {
  cancelForRefundAction,
  markShippedAction,
  setRevisedShipByAction,
} from '@/lib/actions/marketplace/shopOrders'

const PART = '22222222-2222-4222-8222-222222222222'
const LISTING = '11111111-1111-4111-8111-111111111111'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'

const result = (): FulfilmentJobResult => ({
  transferred: 0,
  transferFailed: 0,
  transferSkipped: 0,
  reminders: 0,
  delayNotices: 0,
  autoCanceled: 0,
  delivered: 0,
  failed: 0,
})

const subjects = () => h.sendEmail.mock.calls.map((c) => c[0].subject)
const updatesOf = (queries: FakeQuery[], table: string) =>
  queries.filter((q) => q.table === table && q.op === 'update').map((q) => q.values)

beforeEach(() => {
  vi.clearAllMocks()
  h.user = null
  h.owns = []
  h.transfersList.mockResolvedValue({ data: [] })
  h.transfersCreate.mockResolvedValue({ id: 'tr_1' })
  h.piRetrieve.mockResolvedValue({ id: 'pi_1', latest_charge: 'ch_1' })
  h.refundsList.mockResolvedValue({ data: [] })
  h.refundsCreate.mockResolvedValue({ id: 're_1' })
  h.sendEmail.mockResolvedValue({ ok: true })
})

// ── Dates and the clock ──────────────────────────────────────────────────────

describe('the clock', () => {
  // Friday 11 Dec 2026, Monday 14 Dec, Wednesday 16 Dec.
  it('counts business days, Monday to Friday', () => {
    expect(subtractBusinessDays('2026-12-14', 1)).toBe('2026-12-11')
    expect(subtractBusinessDays('2026-12-16', 1)).toBe('2026-12-15')
    expect(businessDaysUntil('2026-12-11', '2026-12-14')).toBe(1)
    expect(businessDaysUntil('2026-12-11', '2026-12-16')).toBe(3)
    expect(businessDaysUntil('2026-12-16', '2026-12-16')).toBe(0)
    expect(businessDaysUntil('2026-12-16', '2026-12-14')).toBe(-2)
    expect(addCalendarDays('2026-12-28', 7)).toBe('2027-01-04')
  })

  it('reads the Eastern date and hour', () => {
    expect(easternNow(new Date('2026-12-16T22:00:00Z'))).toEqual({ date: '2026-12-16', hour: 17 })
    expect(easternNow(new Date('2026-12-17T03:30:00Z'))).toEqual({ date: '2026-12-16', hour: 22 })
  })

  it('reminds 1 business day before, not after a new date', () => {
    const p = { ship_by: '2026-12-14', revised_ship_by: null }
    expect(reminderDue(p, '2026-12-10')).toBe(false)
    expect(reminderDue(p, '2026-12-11')).toBe(true)
    expect(reminderDue(p, '2026-12-14')).toBe(true)
    expect(reminderDue(p, '2026-12-15')).toBe(false)
    expect(reminderDue({ ...p, revised_ship_by: '2026-12-18' }, '2026-12-11')).toBe(false)
  })

  it('sends the delay notice from 5 PM Eastern on the ship-by date', () => {
    const p = { ship_by: '2026-12-16', revised_ship_by: null }
    expect(delayNoticeDue(p, { date: '2026-12-16', hour: 16 })).toBe(false)
    expect(delayNoticeDue(p, { date: '2026-12-16', hour: 17 })).toBe(true)
    expect(delayNoticeDue(p, { date: '2026-12-17', hour: 0 })).toBe(true)
  })

  it('auto-cancels after ship-by + 7, even with a new date', () => {
    const p = { ship_by: '2026-12-16', revised_ship_by: '2026-12-23' }
    expect(autoCancelDue(p, '2026-12-23')).toBe(false)
    expect(autoCancelDue(p, '2026-12-24')).toBe(true)
  })

  it('takes one new date, after ship-by and within 7 days', () => {
    const p = { ship_by: '2026-12-16', revised_ship_by: null }
    expect(revisedDateProblem(p, '2026-12-20', '2026-12-15')).toBeNull()
    expect(revisedDateProblem(p, '2026-12-23', '2026-12-16')).toBeNull()
    expect(revisedDateProblem(p, '2026-12-24', '2026-12-15')).toMatch(/Within 7 Days/)
    expect(revisedDateProblem(p, '2026-12-16', '2026-12-15')).toMatch(/After the Current/)
    expect(revisedDateProblem(p, '2026-12-20', '2026-12-17')).toMatch(/Has Passed/)
    expect(revisedDateProblem({ ...p, revised_ship_by: '2026-12-18' }, '2026-12-20', '2026-12-15')).toMatch(/Already/)
    expect(revisedDateProblem(p, 'soon', '2026-12-15')).toBe('Pick a Date.')
  })

  it('shows the countdown chip', () => {
    const p = { ship_by: '2026-12-16', revised_ship_by: null }
    expect(shipByCountdown(p, '2026-12-11')).toBe('Ship in 3 Business Days')
    expect(shipByCountdown(p, '2026-12-15')).toBe('Ship by Tomorrow')
    expect(shipByCountdown(p, '2026-12-16')).toBe('Ship Today')
    expect(shipByCountdown(p, '2026-12-17')).toBe('Late: Ship Now')
    // Friday for a Monday date.
    expect(shipByCountdown({ ship_by: '2026-12-14', revised_ship_by: null }, '2026-12-11')).toBe('Ship in 1 Business Day')
    // A new date moves the countdown.
    expect(shipByCountdown({ ...p, revised_ship_by: '2026-12-18' }, '2026-12-17')).toBe('Ship by Tomorrow')
  })

  it('backs off failed transfers: 15 min, 1 h, 6 h, then daily', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    const mins = (n: number) => (nextTransferRetry(n, now).getTime() - now.getTime()) / 60_000
    expect([1, 2, 3, 4, 9].map(mins)).toEqual([15, 60, 360, 1440, 1440])
  })

  it('cleans tracking numbers and links the carrier', () => {
    expect(normalizeTracking(' 9400 1118-9922 3197 4284 90 ')).toBe('9400111899223197428490')
    expect(normalizeTracking('1Z99')).toBeNull()
    expect(normalizeTracking('<script>alert(1)</script>')).toBeNull()
    expect(trackingUrl('usps', '9400111899223197428490')).toContain('tools.usps.com')
    expect(trackingUrl('other', '9400111899223197428490')).toBeNull()
  })

  it('labels the payout state', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    const p = { transfer_status: 'held', fulfillment_status: 'to_ship', release_after: null, transferred_at: null }
    expect(payoutLabel(p, now)).toBe('Pays Out When Shipped')
    expect(payoutLabel({ ...p, transfer_status: 'eligible', release_after: '2026-12-23T12:00:00Z' }, now)).toBe('Paying Out December 23')
    expect(payoutLabel({ ...p, transfer_status: 'eligible', release_after: '2026-12-16T11:00:00Z' }, now)).toBe('Paying Out Soon')
    expect(payoutLabel({ ...p, transfer_status: 'paid', transferred_at: '2026-12-16T12:00:00Z' }, now)).toBe('Paid Out December 16')
    expect(payoutLabel({ ...p, transfer_status: 'canceled' }, now)).toBe('Canceled and Refunded')
  })
})

// ── Transfers ────────────────────────────────────────────────────────────────

const NOW = new Date('2026-12-16T15:00:00Z')

function transferRow(over: Record<string, unknown> = {}, order: Record<string, unknown> = {}) {
  return {
    id: PART,
    order_id: ORDER_ID,
    listing_id: LISTING,
    transfer_amount_cents: 1734,
    transfer_status: 'eligible',
    fulfillment_status: 'shipped',
    transfer_attempts: 0,
    orders: {
      public_ref: 'BQ-7K3M9QX2',
      status: 'paid',
      needs_review: false,
      transfer_group: 'order_33333333',
      stripe_payment_intent_id: 'pi_1',
      ...order,
    },
    ...over,
  }
}

function transferDb(rows: unknown[], opts: { frozen?: boolean; ready?: boolean; moved?: boolean } = {}) {
  return fakeService({
    answer: (q) => {
      if (q.table === 'seller_orders' && q.op === 'select') return { data: rows }
      if (q.table === 'seller_orders' && q.op === 'update') return { data: opts.moved === false ? [] : [{ id: PART }] }
      if (q.table === 'seller_status')
        return { data: [{ listing_id: LISTING, transfers_frozen_at: opts.frozen ? NOW.toISOString() : null }] }
      if (q.table === 'seller_accounts')
        return {
          data: [
            {
              listing_id: LISTING,
              stripe_account_id: 'acct_1',
              payouts_ready_at: opts.ready === false ? null : '2026-12-01T00:00:00Z',
              deauthorized_at: null,
            },
          ],
        }
      return undefined
    },
  })
}

describe('transfers', () => {
  it('sends one transfer for exactly the payout, tied to the charge', async () => {
    const db = transferDb([transferRow()])
    const r = result()
    await runTransfers(db.client as never, NOW, r)
    expect(r.transferred).toBe(1)
    expect(h.transfersCreate).toHaveBeenCalledTimes(1)
    expect(h.transfersCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 1734,
        currency: 'usd',
        destination: 'acct_1',
        transfer_group: 'order_33333333',
        source_transaction: 'ch_1',
        metadata: expect.objectContaining({ seller_order_id: PART }),
      }),
      { idempotencyKey: `transfer:${PART}:0` }
    )
    expect(updatesOf(db.queries, 'seller_orders')).toEqual([
      expect.objectContaining({ transfer_status: 'paid', transfer_id: 'tr_1' }),
    ])
    expect(db.queries.find((q) => q.table === 'order_events')?.rows).toEqual(
      expect.objectContaining({ kind: 'transferred', seller_order_id: PART })
    )
  })

  it('never pays twice: an earlier transfer at Stripe is reused', async () => {
    h.transfersList.mockResolvedValue({ data: [{ id: 'tr_old', reversed: false, metadata: { seller_order_id: PART } }] })
    const db = transferDb([transferRow()])
    const r = result()
    await runTransfers(db.client as never, NOW, r)
    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(r.transferred).toBe(1)
    expect(updatesOf(db.queries, 'seller_orders')).toEqual([expect.objectContaining({ transfer_id: 'tr_old' })])
  })

  it('only reads parts past their release time (new sellers wait 7 days)', async () => {
    const db = transferDb([])
    await runTransfers(db.client as never, NOW, result())
    const read = db.queries.find((q) => q.table === 'seller_orders' && q.op === 'select')!
    expect(read.filters).toContainEqual(['lte', 'release_after', NOW.toISOString()])
    expect(read.filters).toContainEqual(['in', 'transfer_status', ['eligible', 'held']])
  })

  it('skips held orders, frozen sellers, unshipped parts and unfinished Stripe setup', async () => {
    const held = transferDb([transferRow({}, { needs_review: true }), transferRow({ transfer_status: 'held' })])
    await runTransfers(held.client as never, NOW, result())
    const frozen = transferDb([transferRow()], { frozen: true })
    const rf = result()
    await runTransfers(frozen.client as never, NOW, rf)
    const unready = transferDb([transferRow()], { ready: false })
    const ru = result()
    await runTransfers(unready.client as never, NOW, ru)

    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(rf.transferSkipped).toBe(1)
    expect(ru.transferSkipped).toBe(1)
    expect(updatesOf(unready.queries, 'seller_orders')).toEqual([
      expect.objectContaining({ transfer_error: 'seller payouts are not set up' }),
    ])
  })

  it('pays a digital part once its 3 days pass', async () => {
    const db = transferDb([transferRow({ transfer_status: 'held', fulfillment_status: 'digital_ready' })])
    const r = result()
    await runTransfers(db.client as never, NOW, r)
    expect(r.transferred).toBe(1)
  })

  it('backs off a failure and emails the admins on the 3rd', async () => {
    h.transfersCreate.mockRejectedValue(new Error('No such destination'))
    const first = transferDb([transferRow()])
    const r1 = result()
    await runTransfers(first.client as never, NOW, r1)
    expect(r1.transferFailed).toBe(1)
    expect(updatesOf(first.queries, 'seller_orders')).toEqual([
      { transfer_attempts: 1, transfer_retry_at: '2026-12-16T15:15:00.000Z', transfer_error: 'No such destination' },
    ])
    expect(h.sendEmail).not.toHaveBeenCalled()

    const third = transferDb([transferRow({ transfer_attempts: 2 })])
    await runTransfers(third.client as never, NOW, result())
    expect(h.transfersCreate).toHaveBeenLastCalledWith(expect.anything(), { idempotencyKey: `transfer:${PART}:2` })
    expect(subjects()).toEqual(['Payout for Order BQ-7K3M9QX2 Keeps Failing'])
  })
})

// ── The ship-by clock ────────────────────────────────────────────────────────

function clockRow(over: Record<string, unknown> = {}) {
  return {
    id: PART,
    listing_id: LISTING,
    ship_by: '2026-12-16',
    revised_ship_by: null,
    reminder_sent_at: null,
    delay_notice_sent_at: null,
    orders: { public_ref: 'BQ-7K3M9QX2', email: 'shopper@example.com', status: 'paid' },
    ...over,
  }
}

const REFUND_PART = {
  id: PART,
  order_id: ORDER_ID,
  listing_id: LISTING,
  items_cents: 4800,
  shipping_cents: 795,
  tax_cents: 379,
  fee_cents: 448,
  stripe_fee_share_cents: 186,
  fulfillment_status: 'to_ship',
  transfer_status: 'held',
  refund_id: null,
}

function clockDb(rows: unknown[], opts: { claimed?: boolean; cancelReturns?: boolean } = {}) {
  return fakeService({
    answer: (q) => {
      if (q.table === 'seller_orders' && q.op === 'select' && q.single) return { data: REFUND_PART }
      if (q.table === 'seller_orders' && q.op === 'select') return { data: rows }
      if (q.table === 'seller_orders' && q.op === 'update') return { data: opts.claimed === false ? [] : [{ id: PART }] }
      if (q.table === 'orders')
        return {
          data: { id: ORDER_ID, public_ref: 'BQ-7K3M9QX2', email: 'shopper@example.com', status: 'paid', stripe_payment_intent_id: 'pi_1' },
        }
      return undefined
    },
    rpc: (name) => (name === 'cancel_seller_order' ? { data: opts.cancelReturns ?? true } : { data: 1 }),
  })
}

// Wednesday 16 Dec: 16:00 ET is 21:00Z, 17:00 ET is 22:00Z.
const at = (iso: string) => new Date(iso)

describe('the ship-by clock job', () => {
  it('reminds the seller once, the business day before', async () => {
    const db = clockDb([clockRow()])
    const r = result()
    await runClock(db.client as never, at('2026-12-15T14:00:00Z'), r)
    expect(r.reminders).toBe(1)
    expect(subjects()).toEqual(['Ship Order BQ-7K3M9QX2 by Wednesday, December 16'])
    expect(updatesOf(db.queries, 'seller_orders')).toEqual([{ reminder_sent_at: expect.any(String) }])
  })

  it('does not send when another run claimed it first', async () => {
    const db = clockDb([clockRow()], { claimed: false })
    await runClock(db.client as never, at('2026-12-15T14:00:00Z'), result())
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('sends the delay notice from 5 PM and tells the seller', async () => {
    const early = clockDb([clockRow({ reminder_sent_at: 'x' })])
    await runClock(early.client as never, at('2026-12-16T21:00:00Z'), result())
    expect(h.sendEmail).not.toHaveBeenCalled()

    const db = clockDb([clockRow({ reminder_sent_at: 'x' })])
    const r = result()
    await runClock(db.client as never, at('2026-12-16T22:00:00Z'), r)
    expect(r.delayNotices).toBe(1)
    expect(subjects()).toEqual([`Your Order From Shop ${LISTING} Is Running Late`, 'Order BQ-7K3M9QX2 Is Late'])
  })

  it('un-claims a delay notice whose send failed, so the next run retries', async () => {
    h.sendEmail.mockRejectedValueOnce(new Error('resend down'))
    const db = clockDb([clockRow({ reminder_sent_at: 'x' })])
    const r = result()
    await runClock(db.client as never, at('2026-12-17T14:00:00Z'), r)
    expect(r.failed).toBe(1)
    expect(updatesOf(db.queries, 'seller_orders')).toEqual([
      { delay_notice_sent_at: expect.any(String) },
      { delay_notice_sent_at: null },
    ])
  })

  it('retries the notice for a new date set early, without the seller late email', async () => {
    const db = clockDb([clockRow({ revised_ship_by: '2026-12-21' })])
    await runClock(db.client as never, at('2026-12-14T14:00:00Z'), result())
    expect(subjects()).toEqual([`Your Order From Shop ${LISTING} Is Running Late`])
  })

  it('auto-cancels one part 7 days late and refunds its items, shipping and tax', async () => {
    const db = clockDb([clockRow({ reminder_sent_at: 'x', delay_notice_sent_at: 'x' })])
    const r = result()
    await runClock(db.client as never, at('2026-12-24T14:00:00Z'), r)
    expect(r.autoCanceled).toBe(1)
    expect(h.refundsCreate).toHaveBeenCalledTimes(1)
    expect(h.refundsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ payment_intent: 'pi_1', amount: 4800 + 795 + 379 }),
      { idempotencyKey: `refund:${PART}` }
    )
    expect(db.rpcs).toEqual([
      {
        name: 'cancel_seller_order',
        args: { p_seller_order_id: PART, p_reason: 'auto_late', p_refund_id: 're_1', p_refunded_cents: 5974 },
      },
    ])
    expect(subjects().sort()).toEqual([
      'Order BQ-7K3M9QX2 Was Canceled',
      `Your Order From Shop ${LISTING} Was Canceled and Refunded`,
    ])
  })

  it('reuses an earlier refund at Stripe instead of refunding twice', async () => {
    h.refundsList.mockResolvedValue({ data: [{ id: 're_old', status: 'succeeded', metadata: { seller_order_id: PART } }] })
    const db = clockDb([clockRow({ delay_notice_sent_at: 'x' })])
    await runClock(db.client as never, at('2026-12-24T14:00:00Z'), result())
    expect(h.refundsCreate).not.toHaveBeenCalled()
    expect(db.rpcs[0]?.args.p_refund_id).toBe('re_old')
  })

  it('holds the order when the part shipped while it was refunded', async () => {
    const db = clockDb([clockRow({ delay_notice_sent_at: 'x' })], { cancelReturns: false })
    const r = result()
    await runClock(db.client as never, at('2026-12-24T14:00:00Z'), r)
    expect(r.failed).toBe(1)
    expect(db.rpcs.map((c) => c.name)).toEqual(['cancel_seller_order', 'set_order_hold'])
    // Only the admin alert: no "canceled" emails for a part that shipped.
    expect(subjects()).toEqual([orderHeldSubject('BQ-7K3M9QX2')])
    expect(h.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: ['ops@example.com'] }))
  })

  it('skips orders that are no longer paid', async () => {
    const db = clockDb([clockRow({ orders: { public_ref: 'BQ-7K3M9QX2', email: 's@example.com', status: 'refunded' } })])
    await runClock(db.client as never, at('2026-12-24T14:00:00Z'), result())
    expect(h.refundsCreate).not.toHaveBeenCalled()
    expect(h.sendEmail).not.toHaveBeenCalled()
  })
})

describe('delivered', () => {
  it('marks parts delivered 14 days after shipping', async () => {
    const db = fakeService({
      answer: (q) => (q.table === 'seller_orders' ? { data: [{ id: PART, order_id: ORDER_ID }] } : undefined),
    })
    const r = result()
    await runDelivered(db.client as never, NOW, r)
    expect(r.delivered).toBe(1)
    const up = db.queries.find((q) => q.op === 'update')!
    expect(up.filters).toContainEqual(['lte', 'shipped_at', '2026-12-02T15:00:00.000Z'])
    expect(db.queries.find((q) => q.table === 'order_events')?.rows).toEqual([
      { order_id: ORDER_ID, seller_order_id: PART, kind: 'delivered', detail: { by: 'auto' } },
    ])
  })
})

// ── The buttons ──────────────────────────────────────────────────────────────

function actionDb(part: Record<string, unknown> = {}) {
  const db = fakeService({
    answer: (q) => {
      if (q.table === 'seller_orders' && q.op === 'select')
        return {
          data: {
            id: PART,
            listing_id: LISTING,
            ship_by: '2099-12-16',
            revised_ship_by: null,
            fulfillment_status: 'to_ship',
            delay_notice_sent_at: null,
            orders: { id: ORDER_ID, public_ref: 'BQ-7K3M9QX2', email: 'shopper@example.com', profile_id: 'buyer-1' },
            ...part,
          },
        }
      if (q.table === 'seller_orders' && q.op === 'update') return { data: [{ id: PART }] }
      return undefined
    },
    rpc: () => ({ data: true }),
  })
  h.service = db.client
  return db
}

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

describe('seller and shopper buttons', () => {
  it('Mark Shipped: only the page owner, with a real tracking number', async () => {
    const db = actionDb()
    h.user = { id: 'stranger' }
    expect(await markShippedAction(null, form({ seller_order_id: PART, carrier: 'usps', tracking: '9400111899223197428490' }))).toEqual({
      error: 'Order not found.',
    })

    h.owns = [LISTING]
    expect(await markShippedAction(null, form({ seller_order_id: PART, carrier: 'usps', tracking: 'abc' }))).toEqual({
      error: expect.stringMatching(/Tracking Number/),
    })
    expect(await markShippedAction(null, form({ seller_order_id: PART, carrier: 'pigeon', tracking: '9400111899223197428490' }))).toEqual({
      error: 'Pick a Carrier.',
    })

    const ok = await markShippedAction(null, form({ seller_order_id: PART, carrier: 'usps', tracking: '9400 1118 9922 3197 4284 90' }))
    expect(ok).toEqual({ ok: true, message: expect.any(String) })
    expect(db.rpcs).toEqual([
      {
        name: 'ship_seller_order',
        args: { p_seller_order_id: PART, p_carrier: 'usps', p_tracking: '9400111899223197428490', p_new_hold_days: 7 },
      },
    ])
    expect(subjects()).toEqual([`Your Order From Shop ${LISTING} Has Shipped`])
  })

  it('Set a New Ship Date: tells the shopper at once', async () => {
    const db = actionDb()
    h.user = { id: 'seller-1' }
    h.owns = [LISTING]
    expect(await setRevisedShipByAction(null, form({ seller_order_id: PART, revised_ship_by: '2099-12-30' }))).toEqual({
      error: 'Pick a Date Within 7 Days of the Ship-By Date.',
    })
    const ok = await setRevisedShipByAction(null, form({ seller_order_id: PART, revised_ship_by: '2099-12-20' }))
    expect(ok).toEqual({ ok: true, message: expect.any(String) })
    expect(db.rpcs[0]).toEqual({
      name: 'set_revised_ship_by',
      args: { p_seller_order_id: PART, p_date: '2099-12-20', p_today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
    })
    expect(subjects()).toEqual([`Your Order From Shop ${LISTING} Is Running Late`])
  })

  it('Cancel for a Full Refund: only the shopper, only after the delay notice', async () => {
    actionDb()
    h.user = { id: 'buyer-1' }
    expect(await cancelForRefundAction(null, form({ seller_order_id: PART }))).toEqual({
      error: 'This Part of Your Order Can No Longer Be Canceled Here.',
    })
    h.user = { id: 'someone-else' }
    actionDb({ delay_notice_sent_at: '2026-12-16T22:00:00Z' })
    expect(await cancelForRefundAction(null, form({ seller_order_id: PART }))).toEqual({ error: 'Order not found.' })
    expect(h.refundsCreate).not.toHaveBeenCalled()
  })
})
