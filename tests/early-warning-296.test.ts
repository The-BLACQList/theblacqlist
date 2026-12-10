import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// Ticket 296: flow checks, the flows route, the canary rules and the cron.

const m = vi.hoisted(() => ({
  search: vi.fn(),
  entity: vi.fn(),
  planRow: vi.fn(),
  listingRow: vi.fn(),
  priceRetrieve: vi.fn(),
  checkoutPOST: vi.fn(),
  claimPOST: vi.fn(),
  captureMessage: vi.fn(),
  withMonitor: vi.fn(async (_slug: string, fn: () => unknown) => fn()),
  flush: vi.fn(async () => true),
  env: { IS_PRODUCTION: false },
}))

vi.mock('@/lib/services/search', () => ({ searchListings: m.search }))
vi.mock('@/lib/listings/entityPage', () => ({ getEntityPageFromDB: m.entity }))
vi.mock('@/lib/stripe/client', () => ({ stripe: { prices: { retrieve: m.priceRetrieve } } }))
vi.mock('@/app/api/stripe/create-checkout-session/route', () => ({ POST: m.checkoutPOST }))
vi.mock('@/app/api/tour/claim/route', () => ({ POST: m.claimPOST }))
vi.mock('@sentry/nextjs', () => ({
  captureMessage: m.captureMessage,
  withMonitor: m.withMonitor,
  flush: m.flush,
}))
vi.mock('@/lib/env', () => ({
  get IS_PRODUCTION() {
    return m.env.IS_PRODUCTION
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      const self = () => chain
      for (const k of ['select', 'eq', 'is', 'limit', 'gte', 'not']) chain[k] = self
      chain.maybeSingle = table === 'plans' ? m.planRow : m.listingRow
      return chain
    },
  }),
}))

import { runFlowChecks, failedChecks, parseForcedCheck } from '@/lib/health/flowChecks'
import { tripRules, CANARY } from '@/lib/health/canary'

function allHealthy() {
  m.search.mockResolvedValue({ results: [{ slug: 'some-shop' }], total: 12 })
  m.entity.mockResolvedValue({ id: 'x' })
  m.planRow.mockResolvedValue({ data: { stripe_price_id_monthly: 'price_123' } })
  m.listingRow.mockResolvedValue({ data: { slug: 'fallback-shop' } })
  m.priceRetrieve.mockResolvedValue({ active: true })
  m.checkoutPOST.mockResolvedValue(new Response(null, { status: 401 }))
  m.claimPOST.mockResolvedValue(new Response(null, { status: 401 }))
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  m.env.IS_PRODUCTION = false
  allHealthy()
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-test')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('runFlowChecks', () => {
  it('passes every check when each flow answers', async () => {
    const r = await runFlowChecks()
    expect(failedChecks(r)).toEqual([])
    expect(m.entity).toHaveBeenCalledWith('some-shop')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/health',
      expect.objectContaining({ headers: { apikey: 'anon-test' } })
    )
  })

  it('fails search on zero results, and still checks a listing page on its own', async () => {
    m.search.mockResolvedValue({ results: [], total: 0 })
    const r = await runFlowChecks()
    expect(failedChecks(r)).toEqual(['search'])
    expect(m.entity).toHaveBeenCalledWith('fallback-shop')
  })

  it('fails listing when the page loader returns nothing', async () => {
    m.entity.mockResolvedValue(null)
    expect(failedChecks(await runFlowChecks())).toEqual(['listing'])
  })

  it('fails listing when a part of the page failed to read, naming only the part (342)', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { noteReadError } = await import('@/lib/observability/readErrors')
    m.entity.mockImplementation(async () => {
      noteReadError('services', { code: '42703', message: 'column services.deleted_at does not exist' })
      return { id: 'x' }
    })
    const r = await runFlowChecks()
    expect(failedChecks(r)).toEqual(['listing'])
    expect(r.listing.detail).toBe('page parts failed: services')
    quiet.mockRestore()
  })

  it('fails signIn when Supabase Auth is unhealthy', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 503 }))
    const r = await runFlowChecks()
    expect(failedChecks(r)).toEqual(['signIn'])
    expect(r.signIn.detail).toBe('auth answered 503')
  })

  it('fails checkout on a 5xx from the route, and on an inactive price', async () => {
    m.checkoutPOST.mockResolvedValueOnce(new Response(null, { status: 500 }))
    expect(failedChecks(await runFlowChecks())).toEqual(['checkout'])
    m.priceRetrieve.mockResolvedValueOnce({ active: false })
    expect(failedChecks(await runFlowChecks())).toEqual(['checkout'])
  })

  it('fails claim when the route throws, without passing on the error text', async () => {
    m.claimPOST.mockRejectedValue(new Error('secret upstream detail'))
    const r = await runFlowChecks()
    expect(failedChecks(r)).toEqual(['claim'])
    expect(r.claim.detail).toBe('threw')
  })

  it('force fails exactly the named check', async () => {
    const r = await runFlowChecks('listing')
    expect(failedChecks(r)).toEqual(['listing'])
    expect(r.listing.detail).toBe('forced failure (test)')
  })

  it('parseForcedCheck accepts only known check names', () => {
    expect(parseForcedCheck('search')).toBe('search')
    expect(parseForcedCheck('drop table')).toBeNull()
    expect(parseForcedCheck(null)).toBeNull()
  })
})

describe('GET /api/health/flows', () => {
  async function call(qs = '') {
    vi.resetModules()
    const { GET } = await import('@/app/api/health/flows/route')
    return GET(new NextRequest(`https://x.test/api/health/flows${qs}`))
  }

  it('200 with pass/fail only when healthy, no Sentry event', async () => {
    const res = await call()
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.status).toBe('ok')
    expect(Object.keys(body.checks)).toEqual(['search', 'listing', 'signIn', 'checkout', 'claim'])
    expect(m.captureMessage).not.toHaveBeenCalled()
  })

  it('503 and one Sentry issue per failed check', async () => {
    const res = await call('?force=search')
    expect(res.status).toBe(503)
    expect((await res.json()).failed).toEqual(['search'])
    expect(m.captureMessage).toHaveBeenCalledWith(
      'Flow check failed: search',
      expect.objectContaining({ level: 'error', fingerprint: ['flow-check', 'search'] })
    )
  })

  it('ignores ?force in production', async () => {
    m.env.IS_PRODUCTION = true
    const res = await call('?force=search')
    expect(res.status).toBe(200)
  })

  it('reuses one result for 60 seconds', async () => {
    vi.resetModules()
    const { GET } = await import('@/app/api/health/flows/route')
    await GET(new NextRequest('https://x.test/api/health/flows'))
    await GET(new NextRequest('https://x.test/api/health/flows'))
    expect(m.search).toHaveBeenCalledTimes(1)
  })
})

describe('canary rules', () => {
  const quiet = { signups: 0, visitors: 0, newProblemReports: 0, failedWebhooks: 0 }

  it('stays quiet on a quiet hour', () => {
    expect(tripRules(quiet, false)).toEqual([])
    expect(tripRules({ ...quiet, visitors: CANARY.minVisitorsForSignupRule - 1 }, false)).toEqual(
      []
    )
  })

  it('trips no_signups at the visitor threshold with zero sign-ups, not while coming soon', () => {
    const busy = { ...quiet, visitors: CANARY.minVisitorsForSignupRule }
    expect(tripRules(busy, false)).toEqual(['no_signups'])
    expect(tripRules({ ...busy, signups: 1 }, false)).toEqual([])
    expect(tripRules(busy, true)).toEqual([])
  })

  it('trips on 3 new problem reports and on 1 failed webhook', () => {
    expect(tripRules({ ...quiet, newProblemReports: 2 }, false)).toEqual([])
    expect(tripRules({ ...quiet, newProblemReports: 3 }, false)).toEqual(['problem_reports'])
    expect(tripRules({ ...quiet, failedWebhooks: 1 }, false)).toEqual(['failed_webhooks'])
  })
})

describe('GET /api/cron/early-warning', () => {
  it('refuses a caller without the cron secret', async () => {
    vi.stubEnv('CRON_SECRET', 'right')
    const { GET } = await import('@/app/api/cron/early-warning/route')
    const res = await GET(new NextRequest('https://x.test/api/cron/early-warning'))
    expect(res.status).toBe(401)
    expect(m.withMonitor).not.toHaveBeenCalled()
  })

  it('runs inside the early-warning Sentry monitor, hourly', async () => {
    vi.stubEnv('CRON_SECRET', 'right')
    const { GET } = await import('@/app/api/cron/early-warning/route')
    await GET(
      new NextRequest('https://x.test/api/cron/early-warning', {
        headers: { authorization: 'Bearer right' },
      })
    )
    expect(m.withMonitor).toHaveBeenCalledWith(
      'early-warning',
      expect.any(Function),
      expect.objectContaining({ schedule: { type: 'crontab', value: '0 * * * *' } })
    )
  })

  // 357: the "finished" check-in must leave before Vercel freezes the function.
  it('flushes Sentry before responding, after the monitor finishes', async () => {
    vi.stubEnv('CRON_SECRET', 'right')
    const order: string[] = []
    m.withMonitor.mockImplementationOnce(async (_slug: string, fn: () => unknown) => {
      const out = await fn()
      order.push('monitor done')
      return out
    })
    m.flush.mockImplementationOnce(async () => {
      order.push('flush')
      return true
    })
    const { GET } = await import('@/app/api/cron/early-warning/route')
    const res = await GET(
      new NextRequest('https://x.test/api/cron/early-warning', {
        headers: { authorization: 'Bearer right' },
      })
    )
    expect(res.status).toBe(200)
    expect(order).toEqual(['monitor done', 'flush'])
    expect(m.flush).toHaveBeenCalledWith(2000)
  })

  it('still flushes when the canary throws', async () => {
    vi.stubEnv('CRON_SECRET', 'right')
    m.withMonitor.mockImplementationOnce(async () => {
      throw new Error('db down')
    })
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { GET } = await import('@/app/api/cron/early-warning/route')
    const res = await GET(
      new NextRequest('https://x.test/api/cron/early-warning', {
        headers: { authorization: 'Bearer right' },
      })
    )
    quiet.mockRestore()
    expect(res.status).toBe(500)
    expect(m.flush).toHaveBeenCalled()
  })

  it('does not flush for a refused caller', async () => {
    vi.stubEnv('CRON_SECRET', 'right')
    const { GET } = await import('@/app/api/cron/early-warning/route')
    await GET(new NextRequest('https://x.test/api/cron/early-warning'))
    expect(m.flush).not.toHaveBeenCalled()
  })
})
