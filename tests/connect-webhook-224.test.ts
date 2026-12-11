// Ticket 224: the Stripe Connect webhook route. Signature, livemode,
// redelivery and error handling, with the handlers mocked. The handlers
// themselves are in connect-events-224.test.ts.

import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => {
  const constructEvent = vi.fn()
  const retrieveAccount = vi.fn(async (id: string) => ({ id, fresh: true }))
  const handleAccountUpdated = vi.fn(async () => ({ handled: true }))
  const handleAccountDeauthorized = vi.fn(async () => ({ handled: true }))
  const handlePayoutFailed = vi.fn(async () => ({ handled: true }))

  const state: { seen: unknown; markInsertError: { code: string } | null } = { seen: null, markInsertError: null }
  const inserts: { table: string; row: Record<string, unknown> }[] = []

  const createServiceClient = vi.fn(() => ({
    from(table: string) {
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({ data: state.seen, error: null }),
        insert: async (row: Record<string, unknown>) => {
          inserts.push({ table, row })
          return { error: table === 'stripe_events_processed' ? state.markInsertError : null }
        },
      }
      return builder
    },
  }))

  return { constructEvent, retrieveAccount, handleAccountUpdated, handleAccountDeauthorized, handlePayoutFailed, createServiceClient, state, inserts }
})

vi.mock('@/lib/stripe/client', () => ({
  stripe: { webhooks: { constructEvent: h.constructEvent }, accounts: { retrieve: h.retrieveAccount } },
}))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: h.createServiceClient }))
vi.mock('@/lib/marketplace/connectEvents', () => ({
  handleAccountUpdated: h.handleAccountUpdated,
  handleAccountDeauthorized: h.handleAccountDeauthorized,
  handlePayoutFailed: h.handlePayoutFailed,
}))

import { POST } from '@/app/api/stripe/connect-webhook/route'

function makeReq(withSignature = true): Request {
  return new Request('http://localhost/api/stripe/connect-webhook', {
    method: 'POST',
    headers: withSignature ? { 'stripe-signature': 'test_sig' } : {},
    body: 'raw-body',
  })
}

function event(type: string, object: Record<string, unknown>, over: Record<string, unknown> = {}) {
  return { id: 'evt_1', type, livemode: false, account: 'acct_1', data: { object }, ...over }
}

const marked = () => h.inserts.filter((i) => i.table === 'stripe_events_processed')

beforeEach(() => {
  vi.clearAllMocks()
  h.state.seen = null
  h.state.markInsertError = null
  h.inserts.length = 0
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_connect_test'
  process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder'
})

describe('connect webhook: refusals', () => {
  it('400s without a signature or without its own secret', async () => {
    expect((await POST(makeReq(false))).status).toBe(400)
    delete process.env.STRIPE_CONNECT_WEBHOOK_SECRET
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_platform'
    expect((await POST(makeReq())).status).toBe(400)
    expect(h.constructEvent).not.toHaveBeenCalled()
  })

  it('400s on a bad signature, checked with the Connect secret', async () => {
    h.constructEvent.mockImplementation(() => {
      throw new Error('bad sig')
    })
    expect((await POST(makeReq())).status).toBe(400)
    expect(h.constructEvent).toHaveBeenCalledWith('raw-body', 'test_sig', 'whsec_connect_test')
  })

  it('acknowledges and ignores a live event on a test key', async () => {
    h.constructEvent.mockReturnValue(event('account.updated', { id: 'acct_1' }, { livemode: true }))
    const res = await POST(makeReq())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ received: true, ignored: 'livemode_mismatch' })
    expect(h.handleAccountUpdated).not.toHaveBeenCalled()
  })
})

describe('connect webhook: dispatch', () => {
  it('fetches the account fresh on account.updated and marks the event', async () => {
    h.constructEvent.mockReturnValue(event('account.updated', { id: 'acct_1', payouts_enabled: false }))
    const res = await POST(makeReq())
    expect(res.status).toBe(200)
    expect(h.retrieveAccount).toHaveBeenCalledWith('acct_1')
    expect(h.handleAccountUpdated).toHaveBeenCalledWith(expect.anything(), { id: 'acct_1', fresh: true })
    expect(marked()).toEqual([{ table: 'stripe_events_processed', row: { stripe_event_id: 'evt_1', event_type: 'account.updated' } }])
  })

  it('processes a replayed event once', async () => {
    h.constructEvent.mockReturnValue(event('account.updated', { id: 'acct_1' }))
    h.state.seen = { id: 'row' }
    const res = await POST(makeReq())
    expect(await res.json()).toEqual({ received: true, duplicate: true })
    expect(h.retrieveAccount).not.toHaveBeenCalled()
    expect(h.handleAccountUpdated).not.toHaveBeenCalled()
    expect(marked()).toEqual([])
  })

  it('treats a lost race on the processed mark as done', async () => {
    h.constructEvent.mockReturnValue(event('account.updated', { id: 'acct_1' }))
    h.state.markInsertError = { code: '23505' }
    expect((await POST(makeReq())).status).toBe(200)
  })

  it('takes the account id from the event for deauthorized and payout.failed', async () => {
    h.constructEvent.mockReturnValue(event('account.application.deauthorized', { id: 'ca_app' }))
    await POST(makeReq())
    expect(h.handleAccountDeauthorized).toHaveBeenCalledWith(expect.anything(), 'acct_1')

    const payout = { id: 'po_1', amount: 1250, currency: 'usd' }
    h.constructEvent.mockReturnValue(event('payout.failed', payout, { id: 'evt_2' }))
    await POST(makeReq())
    expect(h.handlePayoutFailed).toHaveBeenCalledWith(expect.anything(), 'acct_1', payout)
  })

  it('acknowledges events it does not handle', async () => {
    h.constructEvent.mockReturnValue(event('capability.updated', { id: 'card_payments' }))
    expect((await POST(makeReq())).status).toBe(200)
    expect(marked()).toHaveLength(1)
  })

  it('keeps a failed event and 500s so Stripe retries', async () => {
    h.constructEvent.mockReturnValue(event('account.updated', { id: 'acct_1' }))
    h.handleAccountUpdated.mockRejectedValueOnce(new Error('db down'))
    const res = await POST(makeReq())
    expect(res.status).toBe(500)
    expect(h.inserts.find((i) => i.table === 'failed_webhooks')?.row).toMatchObject({
      stripe_event_id: 'evt_1',
      event_type: 'account.updated',
      error_message: 'db down',
    })
    expect(marked()).toEqual([])
  })
})
