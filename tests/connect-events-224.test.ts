// Ticket 224: what the Connect webhook and the nightly INFORM job do to
// seller_accounts, and which emails they send, against a small in-memory
// stand-in for the service client.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type Stripe from 'stripe'

const h = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_input: { to: string; subject: string }) => ({ id: 'email_1' })),
  sellerContact: vi.fn(async () => ({ email: 'owner@example.com', shopName: 'Golden Hour' })),
  revalidatePath: vi.fn(),
  v2Create: vi.fn(async () => ({ id: 'acct_new' })),
  v1Update: vi.fn(async () => ({})),
}))

vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/marketplace/reviewDecisions', () => ({ sellerContact: h.sellerContact }))
vi.mock('next/cache', () => ({ revalidatePath: h.revalidatePath }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/stripe/client', () => ({
  stripe: { v2: { core: { accounts: { create: h.v2Create } } }, accounts: { update: h.v1Update } },
}))

import { handleAccountDeauthorized, handleAccountUpdated, handlePayoutFailed, formatPayoutAmount } from '@/lib/marketplace/connectEvents'
import { runInformJob } from '@/lib/marketplace/informJob'
import { ensureConnectedAccount } from '@/lib/marketplace/sellerStripe'
import {
  INFORM_PAUSED_SUBJECT,
  INFORM_REQUIRED_SUBJECT,
  PAYOUT_FAILED_SUBJECT,
  PAYOUTS_READY_SUBJECT,
  STRIPE_NEEDS_INFO_SUBJECT,
} from '@/lib/email/templates/shop-seller'

type Row = Record<string, unknown>

/** Enough of the Supabase query builder for these two modules. */
function fakeDb(tables: Record<string, Row[]>, opts: { salesError?: { code: string; message: string } } = {}) {
  const updates: { table: string; patch: Row; matched: number }[] = []
  function from(table: string) {
    const filters: ((r: Row) => boolean)[] = []
    let patch: Row | null = null
    let range: [number, number] | null = null
    const rows = () => (tables[table] ?? []).filter((r) => filters.every((f) => f(r)))
    const q = {
      select: () => q,
      order: () => q,
      gte: () => q,
      neq: () => q,
      in: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      is: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? null) === v), q),
      range: (a: number, b: number) => ((range = [a, b]), q),
      update: (p: Row) => ((patch = p), q),
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then(resolve: (v: unknown) => void) {
        if (patch) {
          const hit = rows()
          for (const r of hit) Object.assign(r, patch)
          updates.push({ table, patch, matched: hit.length })
          return resolve({ error: null })
        }
        if (table === 'seller_orders' && opts.salesError) return resolve({ data: null, error: opts.salesError })
        const all = rows()
        return resolve({ data: range ? all.slice(range[0], range[1] + 1) : all, error: null })
      },
    }
    return q
  }
  return { db: { from } as never, updates, tables }
}

function account(over: Omit<Partial<Stripe.Account>, 'requirements'> & { requirements?: Partial<Stripe.Account.Requirements> } = {}): Stripe.Account {
  return {
    id: 'acct_1',
    charges_enabled: false,
    payouts_enabled: false,
    details_submitted: false,
    metadata: {},
    ...over,
    requirements: { currently_due: [], past_due: [], eventually_due: [], pending_verification: [], current_deadline: null, disabled_reason: null, ...over.requirements },
  } as unknown as Stripe.Account
}

const seller = (over: Row = {}): Row => ({
  listing_id: 'l1',
  stripe_account_id: 'acct_1',
  charges_enabled: false,
  payouts_enabled: false,
  details_submitted: false,
  requirements: {},
  payouts_ready_at: null,
  ...over,
})

const subjects = () => h.sendEmail.mock.calls.map((c) => c[0].subject)

beforeEach(() => {
  vi.clearAllMocks()
})

describe('account.updated', () => {
  it('turns payouts on once, emails once, and not again on a redelivery', async () => {
    const { db, tables } = fakeDb({ seller_accounts: [seller({ details_submitted: true })] })
    const ready = account({ charges_enabled: true, payouts_enabled: true, details_submitted: true })

    expect(await handleAccountUpdated(db, ready)).toEqual({ handled: true, emailed: 'payouts_ready' })
    expect(tables.seller_accounts![0]).toMatchObject({ charges_enabled: true, payouts_enabled: true })
    expect(tables.seller_accounts![0]!.payouts_ready_at).toEqual(expect.any(String))

    expect(await handleAccountUpdated(db, ready)).toEqual({ handled: true })
    expect(subjects()).toEqual([PAYOUTS_READY_SUBJECT])
    expect(h.revalidatePath).toHaveBeenCalledWith('/dashboard/sell')
  })

  it('takes payouts off when Stripe does, so the product leaves the Shop', async () => {
    const { db, tables } = fakeDb({ seller_accounts: [seller({ charges_enabled: true, payouts_enabled: true, payouts_ready_at: 'x' })] })
    await handleAccountUpdated(
      db,
      account({ charges_enabled: true, payouts_enabled: false, details_submitted: true, requirements: { past_due: ['external_account'], disabled_reason: 'requirements.past_due' } })
    )
    expect(tables.seller_accounts![0]).toMatchObject({ payouts_enabled: false, disabled_reason: 'requirements.past_due' })
    expect(subjects()).toEqual([STRIPE_NEEDS_INFO_SUBJECT])
  })

  it('emails only for something newly needed', async () => {
    const { db } = fakeDb({ seller_accounts: [seller({ details_submitted: true, requirements: { currently_due: ['external_account'] } })] })
    await handleAccountUpdated(db, account({ details_submitted: true, requirements: { currently_due: ['external_account'] } }))
    expect(subjects()).toEqual([])
    await handleAccountUpdated(db, account({ details_submitted: true, requirements: { currently_due: ['external_account', 'individual.dob.day'] } }))
    expect(subjects()).toEqual([STRIPE_NEEDS_INFO_SUBJECT])
  })

  it('says nothing while the seller is still filling Stripe in', async () => {
    const { db } = fakeDb({ seller_accounts: [seller()] })
    await handleAccountUpdated(db, account({ requirements: { currently_due: ['external_account'] } }))
    expect(subjects()).toEqual([])
  })

  it('finds the page from the metadata when saving the id failed', async () => {
    const { db, tables } = fakeDb({ seller_accounts: [seller({ stripe_account_id: null })] })
    const r = await handleAccountUpdated(db, account({ metadata: { listing_id: 'l1' } }))
    expect(r.handled).toBe(true)
    expect(tables.seller_accounts![0]!.stripe_account_id).toBe('acct_1')
  })

  it('ignores an account it does not know', async () => {
    const { db } = fakeDb({ seller_accounts: [] })
    expect(await handleAccountUpdated(db, account())).toEqual({ handled: false, reason: 'unknown_account' })
  })

  it('keeps the state when the email fails', async () => {
    h.sendEmail.mockRejectedValueOnce(new Error('resend down'))
    const { db, tables } = fakeDb({ seller_accounts: [seller()] })
    await handleAccountUpdated(db, account({ charges_enabled: true, payouts_enabled: true, details_submitted: true }))
    expect(tables.seller_accounts![0]!.payouts_enabled).toBe(true)
  })
})

describe('deauthorized and payout.failed', () => {
  it('marks a disconnected account and turns selling off', async () => {
    const { db, tables } = fakeDb({ seller_accounts: [seller({ charges_enabled: true, payouts_enabled: true })] })
    await handleAccountDeauthorized(db, 'acct_1')
    expect(tables.seller_accounts![0]).toMatchObject({ charges_enabled: false, payouts_enabled: false, disabled_reason: 'deauthorized' })
    expect(tables.seller_accounts![0]!.deauthorized_at).toEqual(expect.any(String))
  })

  it('emails the seller about a failed payout', async () => {
    const { db } = fakeDb({ seller_accounts: [seller()] })
    const r = await handlePayoutFailed(db, 'acct_1', { amount: 12345, currency: 'usd', failure_message: null } as Stripe.Payout)
    expect(r).toEqual({ handled: true, emailed: 'payout_failed' })
    expect(subjects()).toEqual([PAYOUT_FAILED_SUBJECT])
    expect(formatPayoutAmount(12345)).toBe('$123.45')
  })
})

describe('nightly INFORM job', () => {
  const NOW = new Date('2026-12-11T12:00:00Z')
  const DAY = 24 * 60 * 60 * 1000
  const sale = (listing: string, i: number, cents = 2500) => ({
    listing_id: listing,
    items_cents: cents - 500,
    shipping_cents: 500,
    created_at: new Date(NOW.getTime() - i * DAY).toISOString(),
  })
  const informRow = (listing: string, over: Row = {}): Row => ({
    listing_id: listing,
    inform_status: 'not_required',
    inform_required_at: null,
    inform_certified_at: null,
    ...over,
  })

  it('asks the seller at 200 sales and $5,000, not at 199', async () => {
    const orders = [...Array.from({ length: 200 }, (_, i) => sale('big', i)), ...Array.from({ length: 199 }, (_, i) => sale('small', i, 9999))]
    const { db, tables } = fakeDb({ seller_orders: orders, seller_accounts: [informRow('big'), informRow('small')] })
    const r = await runInformJob(db, NOW)
    expect(r).toMatchObject({ sellers: 2, recounted: true, required: 1, emailed: 1, failed: 0 })
    const [big, small] = tables.seller_accounts!
    expect(big).toMatchObject({ inform_status: 'required', sales_12m_count: 200, revenue_12m_cents: 500_000 })
    expect(small).toMatchObject({ inform_status: 'not_required', sales_12m_count: 199 })
    expect(subjects()).toEqual([INFORM_REQUIRED_SUBJECT])
  })

  it('pauses after 10 days, and still runs the clock before seller_orders exists', async () => {
    const { db, tables } = fakeDb(
      { seller_accounts: [informRow('l1', { inform_status: 'required', inform_required_at: new Date(NOW.getTime() - 10 * DAY).toISOString() })] },
      { salesError: { code: 'PGRST205', message: 'missing' } }
    )
    const r = await runInformJob(db, NOW)
    expect(r).toMatchObject({ recounted: false, suspended: 1 })
    expect(tables.seller_accounts![0]).toMatchObject({ inform_status: 'suspended', inform_checked_at: NOW.toISOString() })
    expect(tables.seller_accounts![0]).not.toHaveProperty('sales_12m_count')
    expect(subjects()).toEqual([INFORM_PAUSED_SUBJECT])
  })

  it('fails loudly on any other read error', async () => {
    const { db } = fakeDb({ seller_accounts: [] }, { salesError: { code: '42501', message: 'denied' } })
    await expect(runInformJob(db, NOW)).rejects.toThrow('seller_orders read failed')
  })
})

describe('making the connected account', () => {
  const input = { listingId: 'l1', shopName: 'Golden Hour', email: 'owner@example.com' }
  const weekly = ['acct_new', { settings: { payouts: { schedule: { interval: 'weekly', weekly_anchor: 'monday' } } } }]

  it('asks for the agreement first', async () => {
    const { db } = fakeDb({ seller_accounts: [] })
    expect(await ensureConnectedAccount(db, input)).toEqual({ error: 'Please accept the Seller Agreement first.' })
    expect(h.v2Create).not.toHaveBeenCalled()
  })

  it('makes one v2 account per page, saves it, and sets weekly Monday payouts', async () => {
    const { db, tables } = fakeDb({ seller_accounts: [seller({ stripe_account_id: null })] })
    expect(await ensureConnectedAccount(db, input)).toEqual({ accountId: 'acct_new' })
    expect(h.v2Create).toHaveBeenCalledWith(expect.objectContaining({ contact_email: 'owner@example.com', dashboard: 'express' }), {
      idempotencyKey: 'shop-seller-l1',
    })
    expect(tables.seller_accounts![0]!.stripe_account_id).toBe('acct_new')
    expect(h.v1Update).toHaveBeenCalledWith(...weekly)
  })

  it('reuses the saved account and sets the schedule again', async () => {
    const { db } = fakeDb({ seller_accounts: [seller({ stripe_account_id: 'acct_new' })] })
    expect(await ensureConnectedAccount(db, input)).toEqual({ accountId: 'acct_new' })
    expect(h.v2Create).not.toHaveBeenCalled()
    expect(h.v1Update).toHaveBeenCalledWith(...weekly)
  })

  it('needs an email, and stops on a disconnected account', async () => {
    const { db } = fakeDb({ seller_accounts: [seller({ stripe_account_id: null })] })
    expect(await ensureConnectedAccount(db, { ...input, email: null })).toHaveProperty('error')
    const gone = fakeDb({ seller_accounts: [seller({ deauthorized_at: 'x' })] })
    expect(await ensureConnectedAccount(gone.db, input)).toHaveProperty('error')
    expect(h.v2Create).not.toHaveBeenCalled()
    expect(h.v1Update).not.toHaveBeenCalled()
  })
})
