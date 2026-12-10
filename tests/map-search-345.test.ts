// Ticket 345: the map's search. matchListingIds returns every id Discover
// would show for the same params (paged past the 1,000-row cap), with the same
// unknown-slug rule, fallback and rescue; /api/map/search serves it with a
// shared cache except for a visitor's own position or an outage.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const CAP = 1000
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const state = {
  matches: 0,
  rpcFails: false,
  unresolved: false,
  deep: {} as Record<string, unknown>,
  q: null as string | null,
  rescue: null as null | { ids: string[]; total: number },
  limits: [] as number[],
  countsCalls: 0,
}

vi.mock('@/lib/listings/facets', async (orig) => {
  const real = await orig<typeof import('@/lib/listings/facets')>()
  return {
    ...real,
    resolveFacetParams: async () => ({
      params: {
        p_q: state.q,
        p_radius_miles: null,
        p_levels: null,
        p_open_to_partnerships: null,
        p_has_deals: null,
        p_platforms: null,
        p_stockist_zip: null,
        p_attribute_values: null,
        p_price_ranges: null,
        p_open_now: null,
        ...state.deep,
      },
      unresolved: state.unresolved ? { category: 'nope' } : {},
    }),
    hasUnresolved: (u: Record<string, unknown>) => Object.keys(u).length > 0,
    searchFacetedIds: async (
      _s: unknown,
      _p: unknown,
      _sort: unknown,
      limit: number,
      offset: number
    ) => {
      state.limits.push(limit)
      if (state.rpcFails) return { ids: [], total: 0, error: true }
      const all = Array.from({ length: state.matches }, (_, i) => id(i + 1))
      return {
        ids: all.slice(offset, offset + Math.min(limit, CAP)),
        total: state.matches,
        error: false,
      }
    },
    legacyFacetedIds: async () => ({ ids: [id(9001)], total: 1 }),
    getFacetCounts: async () => {
      state.countsCalls++
      return { attribute: {}, price: {}, openNow: 0 }
    },
    loadAttributeGroups: async () => [],
  }
})

vi.mock('@/lib/search/rescue', async (orig) => ({
  ...(await orig<typeof import('@/lib/search/rescue')>()),
  runRescue: async () =>
    state.rescue
      ? {
          ...state.rescue,
          params: {},
          understood: { mode: 'search', words: 'x', literalTotal: 0 },
        }
      : null,
}))
vi.mock('@/lib/search/rescueCategories', () => ({ loadRescueCategories: async () => [] }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

import { matchListingIds, MATCH_MAX } from '@/lib/listings/query'

const client = {} as Parameters<typeof matchListingIds>[1]

beforeEach(() => {
  state.matches = 0
  state.rpcFails = false
  state.unresolved = false
  state.deep = {}
  state.q = null
  state.rescue = null
  state.limits = []
  state.countsCalls = 0
})

describe('matchListingIds (ticket 345)', () => {
  it.each([0, 24, 763, 1000, 1001, 2345])(
    'returns all %i matching ids, never asking for more than 1,000 at once',
    async (n) => {
      state.matches = n
      const r = await matchListingIds({ businessesOnly: true }, client)
      expect(r.total).toBe(n)
      expect(new Set(r.ids).size).toBe(n)
      expect(Math.max(...state.limits)).toBeLessThanOrEqual(CAP)
    }
  )

  it('stops at MATCH_MAX ids and still reports the full total', async () => {
    state.matches = MATCH_MAX + 1500
    const r = await matchListingIds({}, client)
    expect(r.ids).toHaveLength(MATCH_MAX)
    expect(r.total).toBe(MATCH_MAX + 1500)
  })

  it('answers zero for a slug that does not exist, without searching', async () => {
    state.unresolved = true
    state.matches = 50
    const r = await matchListingIds({ category: 'nope' }, client)
    expect(r).toMatchObject({ ids: [], total: 0 })
    expect(state.limits).toEqual([])
  })

  it('falls back to the legacy query when the RPC is down and no deep filter is on', async () => {
    state.rpcFails = true
    const r = await matchListingIds({}, client)
    expect(r.ids).toEqual([id(9001)])
    expect(r.filtersUnavailable).toBeUndefined()
  })

  it('says unavailable, never wider, when the RPC fails under a deep filter', async () => {
    state.rpcFails = true
    state.deep = { p_open_now: true }
    expect(await matchListingIds({ open_now: true }, client)).toMatchObject({
      ids: [],
      total: 0,
      filtersUnavailable: true,
    })
    state.deep = { p_radius_miles: 10 }
    expect(await matchListingIds({ lat: 33.7, lng: -84.4, radius: 10 }, client)).toMatchObject({
      ids: [],
      radiusUnavailable: true,
    })
  })

  it('uses the rescue like the grid does, and counts its filters again', async () => {
    state.q = 'bathroom products'
    state.matches = 1
    state.rescue = { ids: [id(1), id(77), id(78)], total: 3 }
    const r = await matchListingIds({ q: 'bathroom products', withFacets: true }, client)
    expect(r.ids).toEqual([id(1), id(77), id(78)])
    expect(r.total).toBe(3)
    expect(r.understood?.literalTotal).toBe(0)
    expect(state.countsCalls).toBe(2)
  })
})

describe('one search for the grid and the map (ticket 345)', () => {
  const src = readFileSync(resolve(__dirname, '../lib/listings/query.ts'), 'utf8')
  const body = (name: string) => {
    const start = src.indexOf(`export async function ${name}(`)
    return src.slice(start, src.indexOf('\n}\n', start))
  }

  it.each(['queryListings', 'matchListingIds'])(
    '%s builds its search from searchArgs and isDeepFilter',
    (fn) => {
      expect(body(fn)).toContain('resolveFacetParams(supabase, searchArgs(params))')
      expect(body(fn)).toContain('isDeepFilter(resolved)')
      expect(body(fn)).toContain('runRescue(')
    }
  )

  it('the cleaned-up words live only in searchArgs', () => {
    expect(src.match(/stripFillerPhrases\(withTechIt\(/g)).toHaveLength(1)
  })
})
