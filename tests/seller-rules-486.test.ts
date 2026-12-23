// Ticket 486: the Seller Agreement's holds in the payout job, and what the
// seller and admin see.
//   * One open case or card dispute takes the hold off the seller's other
//     payouts; two or more stop them all; not knowing pays nobody.
//   * Held money goes out once, after the seller's owed refunds, with its own
//     Stripe reference; failures back off and tell a person.
//   * Strikes shown to the admin are the live ones.
// The database side is in tests/migrations/seller-rules.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  transfersList: vi.fn(),
  transfersCreate: vi.fn(),
  piRetrieve: vi.fn(),
  sendEmail: vi.fn(async (_m: { to: string | string[]; subject: string }) => ({ ok: true })),
}))
vi.mock('@/lib/stripe/client', () => ({
  stripe: {
    transfers: { list: h.transfersList, create: h.transfersCreate },
    paymentIntents: { retrieve: h.piRetrieve },
  },
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/email/adminRecipients', () => ({ adminNotificationRecipients: () => ['ops@example.com'] }))
vi.mock('@/lib/marketplace/reviewDecisions', () => ({
  sellerContact: async () => ({ email: 'owner@example.com', shopName: 'A Shop' }),
}))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: vi.fn(), createClient: vi.fn() }))

import { heldWords, moneyLines } from '@/components/signed-in/shop/orderWords'
import { SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'
import { sellersWithStrikes } from '@/lib/marketplace/reviewQueue'
import {
  runFulfilmentJob,
  runHoldbackReleases,
  runTransfers,
  type FulfilmentJobResult,
} from '@/lib/marketplace/orders/fulfilmentJob'

const NOW = new Date('2026-12-16T15:00:00Z')
const LISTING = '11111111-1111-4111-8111-111111111111'
const PART = '22222222-2222-4222-8222-222222222222'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const HOLD = '44444444-4444-4444-8444-444444444444'

const result = (): FulfilmentJobResult => ({
  transferred: 0,
  transferFailed: 0,
  transferSkipped: 0,
  holdbacksReleased: 0,
  reminders: 0,
  delayNotices: 0,
  autoCanceled: 0,
  delivered: 0,
  casesEscalated: 0,
  failed: 0,
})

const account = (over = {}) => ({
  listing_id: LISTING,
  stripe_account_id: 'acct_1',
  payouts_ready_at: '2026-12-01T00:00:00Z',
  payouts_enabled: true,
  disabled_reason: null,
  deauthorized_at: null,
  agreement_version: SELLER_AGREEMENT_VERSION,
  agreement_accepted_at: '2026-12-01T00:00:00Z',
  ...over,
})
const order = (over = {}) => ({
  id: ORDER_ID,
  public_ref: 'BQ-AAAAAAAA',
  status: 'paid',
  needs_review: false,
  transfer_group: 'order_3',
  stripe_payment_intent_id: 'pi_1',
  ...over,
})

function db(opts: {
  open?: number
  openError?: boolean
  kept?: number
  settle?: number | null
  attempts?: number
  frozen?: boolean
  review?: boolean
  account?: object
}) {
  return fakeService({
    rpc: (name) => {
      switch (name) {
        case 'seller_open_problems':
          if (opts.openError) return { data: null, error: { message: 'down' } }
          return { data: opts.open ? [{ listing_id: LISTING, open_count: opts.open, hold_cents: 700 }] : [] }
        case 'apply_seller_offset':
          return { data: 1734 }
        case 'apply_seller_holdback':
          return { data: opts.kept ?? 1034 }
        case 'mark_part_transferred':
          return { data: 'paid' }
        case 'seller_holdbacks_due':
          return {
            data: [{ id: HOLD, listing_id: LISTING, order_id: ORDER_ID, seller_order_id: PART, attempts: opts.attempts ?? 0 }],
          }
        case 'settle_seller_holdback':
          return { data: opts.settle === undefined ? 700 : opts.settle }
        case 'release_seller_holdback':
          return { data: true }
      }
      return undefined
    },
    answer: (q) => {
      if (q.op !== 'select') return { data: null }
      if (q.table === 'seller_orders')
        return {
          data: [
            {
              id: PART,
              order_id: ORDER_ID,
              listing_id: LISTING,
              transfer_amount_cents: 1734,
              transfer_status: 'eligible',
              fulfillment_status: 'shipped',
              transfer_attempts: 0,
              orders: order(),
            },
          ],
        }
      if (q.table === 'seller_accounts') return { data: [account(opts.account)] }
      if (q.table === 'orders') return { data: [order({ needs_review: !!opts.review })] }
      if (q.table === 'seller_status')
        return { data: [{ listing_id: LISTING, transfers_frozen_at: opts.frozen ? NOW.toISOString() : null }] }
      return { data: [] }
    },
  })
}
type Db = ReturnType<typeof db>
const called = (d: Db, name: string) => d.rpcs.filter((c) => c.name === name)
const updates = (d: Db, table: string) =>
  d.queries.filter((q: FakeQuery) => q.table === table && q.op === 'update').map((q) => q.values)

beforeEach(() => {
  vi.clearAllMocks()
  h.transfersList.mockResolvedValue({ data: [] })
  h.transfersCreate.mockImplementation(async (a: { amount: number }) => ({ id: 'tr_1', amount: a.amount }))
  h.piRetrieve.mockResolvedValue({ id: 'pi_1', latest_charge: 'ch_1' })
})

describe('payouts while something is open', () => {
  it('takes the hold off the payout when one thing is open', async () => {
    const d = db({ open: 1 })
    const r = result()
    await runTransfers(d.client as never, NOW, r)
    expect(h.transfersCreate).toHaveBeenCalledWith(expect.objectContaining({ amount: 1034 }), expect.anything())
    expect(called(d, 'mark_part_transferred')[0]?.args).toMatchObject({ p_sent_cents: 1034 })
    expect(r.transferred).toBe(1)
  })

  it('sends nothing when the hold takes the whole payout', async () => {
    const d = db({ open: 1, kept: 0 })
    const r = result()
    await runTransfers(d.client as never, NOW, r)
    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(called(d, 'mark_part_transferred')[0]?.args).toMatchObject({ p_transfer_id: '', p_sent_cents: 0 })
    expect(r.transferred).toBe(1)
  })

  it('holds nothing when nothing is open, or when Stripe already sent it', async () => {
    const none = db({})
    await runTransfers(none.client as never, NOW, result())
    expect(called(none, 'apply_seller_holdback')).toEqual([])
    expect(h.transfersCreate).toHaveBeenCalledWith(expect.objectContaining({ amount: 1734 }), expect.anything())

    h.transfersCreate.mockClear()
    h.transfersList.mockResolvedValue({
      data: [{ id: 'tr_old', amount: 1734, reversed: false, metadata: { seller_order_id: PART } }],
    })
    const sent = db({ open: 1 })
    await runTransfers(sent.client as never, NOW, result())
    expect(called(sent, 'apply_seller_holdback')).toEqual([])
    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(called(sent, 'mark_part_transferred')[0]?.args).toMatchObject({ p_transfer_id: 'tr_old', p_sent_cents: 1734 })
  })

  it('pays nothing when two are open', async () => {
    const d = db({ open: 2 })
    const r = result()
    await runTransfers(d.client as never, NOW, r)
    expect(r.transferSkipped).toBe(1)
    expect(h.transfersList).not.toHaveBeenCalled()
    expect(called(d, 'apply_seller_offset')).toEqual([])
  })

  it('pays nobody when it cannot tell what is open', async () => {
    const d = db({ openError: true })
    await expect(runTransfers(d.client as never, NOW, result())).rejects.toThrow('open problems read failed')
    expect(h.transfersCreate).not.toHaveBeenCalled()
  })
})

describe('sending held money', () => {
  it('sends it once, with its own reference', async () => {
    const d = db({})
    const r = result()
    await runHoldbackReleases(d.client as never, NOW, r)
    expect(h.transfersCreate).toHaveBeenCalledTimes(1)
    const [args, opts] = h.transfersCreate.mock.calls[0]!
    expect(args).toMatchObject({
      amount: 700,
      destination: 'acct_1',
      transfer_group: 'order_3',
      source_transaction: 'ch_1',
      metadata: { holdback_id: HOLD, order_id: ORDER_ID, public_ref: 'BQ-AAAAAAAA' },
    })
    // seller_order_id would make the job take it for the part's own payout.
    expect(args.metadata).not.toHaveProperty('seller_order_id')
    expect(opts).toEqual({ idempotencyKey: `holdback:${HOLD}:0` })
    expect(called(d, 'release_seller_holdback')[0]?.args).toEqual({
      p_holdback_id: HOLD,
      p_transfer_id: 'tr_1',
      p_at: NOW.toISOString(),
    })
    expect(r.holdbacksReleased).toBe(1)
  })

  it('reuses a transfer Stripe already made', async () => {
    h.transfersList.mockResolvedValue({
      data: [
        { id: 'tr_part', amount: 1034, reversed: false, metadata: { seller_order_id: PART } },
        { id: 'tr_hold', amount: 700, reversed: false, metadata: { holdback_id: HOLD } },
      ],
    })
    const d = db({ attempts: 1 })
    await runHoldbackReleases(d.client as never, NOW, result())
    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(called(d, 'release_seller_holdback')[0]?.args).toMatchObject({ p_transfer_id: 'tr_hold' })
  })

  it('closes it with no transfer when owed refunds took all of it', async () => {
    const d = db({ settle: 0 })
    const r = result()
    await runHoldbackReleases(d.client as never, NOW, r)
    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(called(d, 'release_seller_holdback')[0]?.args).toMatchObject({ p_transfer_id: '' })
    expect(r.holdbacksReleased).toBe(1)
  })

  it('does nothing when an earlier run released it', async () => {
    const d = db({ settle: null })
    const r = result()
    await runHoldbackReleases(d.client as never, NOW, r)
    expect(h.transfersCreate).not.toHaveBeenCalled()
    expect(called(d, 'release_seller_holdback')).toEqual([])
    expect(r.holdbacksReleased).toBe(0)
  })

  it('waits for a frozen seller, a held order, and Stripe or the agreement', async () => {
    for (const opts of [
      { frozen: true },
      { review: true },
      { account: { payouts_enabled: false } },
      { account: { agreement_version: 'draft-2000-01-01' } },
    ]) {
      const d = db(opts)
      const r = result()
      await runHoldbackReleases(d.client as never, NOW, r)
      expect(r.transferSkipped).toBe(1)
      expect(called(d, 'settle_seller_holdback')).toEqual([])
      expect(updates(d, 'seller_holdbacks')).toHaveLength('account' in opts ? 1 : 0)
    }
    expect(h.transfersCreate).not.toHaveBeenCalled()
  })

  it('backs off a failure and emails the admins on the 3rd', async () => {
    h.transfersCreate.mockRejectedValue(new Error('No such destination'))
    const first = db({})
    const r = result()
    await runHoldbackReleases(first.client as never, NOW, r)
    expect(r.transferFailed).toBe(1)
    expect(updates(first, 'seller_holdbacks')).toEqual([
      expect.objectContaining({ attempts: 1, error: 'No such destination' }),
    ])
    expect(called(first, 'release_seller_holdback')).toEqual([])
    expect(h.sendEmail).not.toHaveBeenCalled()

    await runHoldbackReleases(db({ attempts: 2 }).client as never, NOW, result())
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(h.sendEmail.mock.calls[0]![0])).toContain('$7.00')
  })

  it('stops with SHOP_PAYOUTS_PAUSED', async () => {
    process.env.SHOP_PAYOUTS_PAUSED = 'true'
    try {
      const d = fakeService({ answer: () => ({ data: [] }) })
      await runFulfilmentJob(d.client as never, NOW)
      expect(d.rpcs.map((c) => c.name)).not.toContain('seller_holdbacks_due')
    } finally {
      delete process.env.SHOP_PAYOUTS_PAUSED
    }
  })
})

describe('what the seller sees', () => {
  const part = {
    items_cents: 2000,
    shipping_cents: 0,
    fee_cents: 160,
    fee_bps: 800,
    stripe_fee_share_cents: 106,
    transfer_amount_cents: 1034,
    transfer_status: 'paid',
    refunded_cents: 0,
  }

  it('shows the held money on its own line and still adds up', () => {
    const { lines, payout } = moneyLines({ ...part, held_cents: 700 } as never)
    expect(lines.find((l) => l.label === 'Held Back for an Open Case')?.cents).toBe(-700)
    expect(lines.reduce((sum, l) => sum + l.cents, 0)).toBe(payout)
    expect(moneyLines({ ...part, transfer_amount_cents: 1734 } as never).lines.map((l) => l.label)).not.toContain(
      'Held Back for an Open Case'
    )
  })

  it('says what became of it', () => {
    expect(heldWords({ held_cents: 700, recovered_cents: 0, status: 'held' })).toContain('We send it when that closes')
    expect(heldWords({ held_cents: 700, recovered_cents: 0, status: 'released' })).toBe(
      'We held back $7.00 for an open case and have since sent it to you.'
    )
    expect(heldWords({ held_cents: 700, recovered_cents: 200, status: 'released' })).toBe(
      'We held back $7.00 for an open case. $2.00 went to refunds you owed, and we sent you $5.00.'
    )
    expect(heldWords({ held_cents: 700, recovered_cents: 700, status: 'released' })).toBe(
      'We held back $7.00 for an open case. $7.00 went to refunds you owed.'
    )
  })
})

describe('strikes for the admin', () => {
  it('lists live strikes, most first, and sellers still paused', async () => {
    const d = fakeService({
      rpc: (name) =>
        name === 'seller_live_strikes'
          ? { data: [{ listing_id: 'a', strikes: 1 }, { listing_id: 'b', strikes: 2 }] }
          : undefined,
      answer: (q) => {
        if (q.table === 'seller_status')
          return {
            data: [
              { listing_id: 'a', trust: 'new', approved_count: 1, suspended_at: null },
              { listing_id: 'c', trust: 'new', approved_count: 1, suspended_at: '2026-01-01T00:00:00Z' },
              { listing_id: 'b', trust: 'new', approved_count: 1, suspended_at: null },
            ],
          }
        return { data: [] }
      },
    })
    const rows = await sellersWithStrikes(d.client as never)
    expect(rows.map((r) => r.strikes)).toEqual([2, 1, 0])
    const read = d.queries.find((q) => q.table === 'seller_status')!
    expect(read.filters).toContainEqual(['or', '', 'suspended_at.not.is.null,listing_id.in.(a,b)'])
  })
})
