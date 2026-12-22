// Ticket 345: /api/map/search reads Discover's own params (tabs included) and
// caches shared answers, but never a visitor's position or an outage.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const state = {
  allowed: true,
  match: { ids: ['a'], total: 1 } as Record<string, unknown>,
  seen: null as Record<string, unknown> | null,
}

vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: async () => state.allowed,
  getClientIp: () => '203.0.113.9',
}))
vi.mock('@/lib/listings/query', () => ({
  matchListingIds: async (params: Record<string, unknown>) => {
    state.seen = params
    return state.match
  },
}))
vi.mock('@/lib/map/offMapServer', () => ({ readNoPoint: async () => null }))
vi.mock('@/lib/supabase/server', () => {
  const chain = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
    then: (r: (v: unknown) => unknown) => r({ data: [] }),
  }
  return { createClient: async () => ({ from: () => chain }) }
})

import { GET } from '@/app/api/map/search/route'

const call = (qs: string) => GET(new NextRequest(`https://example.test/api/map/search${qs}`))

beforeEach(() => {
  state.allowed = true
  state.match = { ids: ['a'], total: 1 }
  state.seen = null
})

describe('/api/map/search (ticket 345)', () => {
  it('reads Discover params the way the Discover page does', async () => {
    const res = await call('?q=hair&open_now=1&location_type=virtual,national&type=professional')
    expect(res.status).toBe(200)
    expect(state.seen).toMatchObject({
      q: 'hair',
      open_now: true,
      location_type: ['virtual', 'national'],
      type: 'professional',
      withFacets: true,
      businessesOnly: true,
    })
    const body = await res.json()
    expect(body).toMatchObject({ ids: ['a'], total: 1, categories: [], cities: [] })
  })

  it('a bare call is the Businesses tab and is cached for everyone', async () => {
    const res = await call('')
    expect(state.seen).toMatchObject({ businessesOnly: true })
    expect(res.headers.get('Cache-Control')).toBe(
      'public, s-maxage=300, stale-while-revalidate=900'
    )
  })

  it("never puts a visitor's position in a shared cache", async () => {
    const res = await call('?lat=33.749&lng=-84.388&radius=10')
    expect(state.seen).toMatchObject({ lat: 33.749, lng: -84.388, radius: 10 })
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('never caches an outage as an answer', async () => {
    state.match = { ids: [], total: 0, filtersUnavailable: true }
    const res = await call('?open_now=1')
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await res.json()).toMatchObject({ filtersUnavailable: true })
  })

  it('answers 429 past the rate limit', async () => {
    state.allowed = false
    expect((await call('')).status).toBe(429)
  })
})
