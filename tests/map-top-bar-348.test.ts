// Ticket 348, built in 347 round 3 (founder 2026-12-10: "my eyes get confused
// switching to a filter system on the map page that doesn't match what I just
// did on the discover page"). The map wears Discover's top bar: the same search
// row, tabs, Quick Bar and chips. Phones skip the category rows.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = { match: { ids: ['a', 'b'], total: 2 } as Record<string, unknown> }

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {} }),
  usePathname: () => '/map',
  useSearchParams: () => new URLSearchParams('q=from-the-address'),
}))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: async () => true,
  getClientIp: () => '203.0.113.9',
}))
vi.mock('@/lib/listings/query', () => ({ matchListingIds: async () => state.match }))
vi.mock('@/lib/map/offMapServer', () => ({
  readNoPoint: async () => [
    { id: 'b', citySlug: 'atlanta-ga' },
    { id: 'not-a-match', citySlug: 'atlanta-ga' },
  ],
}))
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
import { SearchBar } from '@/components/discovery/SearchBar'
import { QuickBarSkeleton } from '@/components/discovery/QuickBar'
import { mapFacets } from '@/components/map/MapTopBar'
import { mapFacetsQuery, mapSearchQuery } from '@/lib/map/urlFilters'

const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')
const q = (s: string) => new URLSearchParams(s)
const call = (qs: string) => GET(new NextRequest(`https://example.test/api/map/search${qs}`))

describe('mapFacetsQuery', () => {
  it('asks for the Quick Bar even when nothing narrows the pins', () => {
    expect(mapSearchQuery(q(''))).toBeNull()
    expect(mapFacetsQuery(q(''))).toBe('only=facets')
    expect(mapSearchQuery(q('tab=creators'))).toBeNull()
    expect(mapFacetsQuery(q('tab=creators'))).toBe('only=facets&tab=creators')
  })

  it('leaves out what only moves the camera, and sorts for the cache', () => {
    expect(mapFacetsQuery(q('city=atlanta-ga&tab=creators&page=2&focus=x&cue=a,b'))).toBe(
      'only=facets&tab=creators'
    )
    expect(mapFacetsQuery(q('tab=events&q='))).toBe('only=facets&tab=events')
  })
})

describe('/api/map/search?only=facets', () => {
  const saved = { ...process.env }
  beforeEach(() => {
    state.match = { ids: ['a', 'b'], total: 2 }
  })
  afterEach(() => {
    process.env = { ...saved }
  })

  it('sends the facets without the ids', async () => {
    const body = await (await call('?only=facets&tab=creators')).json()
    expect(body.ids).toEqual([])
    expect(body).toMatchObject({ total: 2, categories: [], cities: [] })
    const full = await (await call('?q=hair')).json()
    expect(full.ids).toEqual(['a', 'b'])
  })

  it('counts the matches with no point by city, with the Discover refresh on (ticket 438)', async () => {
    process.env.FEATURE_DISCOVER_REFRESH = 'true'
    expect((await (await call('?only=facets')).json()).offMap).toEqual({ 'atlanta-ga': 1 })
    process.env.FEATURE_DISCOVER_REFRESH = 'false'
    expect(await (await call('?only=facets')).json()).not.toHaveProperty('offMap')
  })

  it('carries the Deals and Order Where Sold flags (/map is a static page)', async () => {
    process.env.FEATURE_COUPONS = 'true'
    process.env.FEATURE_ORDER_WHERE_SOLD = 'false'
    const body = await (await call('?only=facets')).json()
    expect(body.showDeals).toBe(true)
    expect(body.showOrderWhereSold).toBe(false)
  })
})

describe('mapFacets', () => {
  it('waits for an answer with groups and a total', () => {
    expect(mapFacets(null)).toBeNull()
    expect(mapFacets({ ids: [] })).toBeNull()
    const answer = { ids: [], total: 3, groups: [], counts: {}, categories: [], cities: [] }
    expect(mapFacets(answer)?.total).toBe(3)
  })
})

describe('SearchBar on the map', () => {
  it('shows the words the map hands it, not the address', () => {
    const html = renderToStaticMarkup(
      createElement(SearchBar, { value: 'hai', onValueChange: () => {}, onSubmit: () => {} })
    )
    expect(html).toContain('value="hai"')
    expect(html).not.toContain('from-the-address')
  })

  it('reads the address when the page does not own the words', () => {
    expect(renderToStaticMarkup(createElement(SearchBar))).toContain('value="from-the-address"')
  })

  it('never navigates when the map owns Search', () => {
    expect(read('components/discovery/SearchBar.tsx')).toContain('if (onSubmit) return onSubmit()')
  })
})

describe('the Quick Bar on phones', () => {
  it('drops the category rows below lg on the map (its phone layout), keeps them on Discover', () => {
    const map = renderToStaticMarkup(
      createElement(QuickBarSkeleton, { tab: 'businesses', categoriesFrom: 'lg' })
    )
    const discover = renderToStaticMarkup(createElement(QuickBarSkeleton, { tab: 'businesses' }))
    expect(map).toContain('max-lg:hidden')
    expect(discover).not.toContain('max-lg:hidden')
    const bar = read('components/discovery/QuickBar.tsx')
    expect(bar.match(/categoriesFrom === 'lg' && 'max-lg:hidden'/g)?.length).toBe(3)
  })
})

describe('the map top bar', () => {
  const bar = read('components/map/MapTopBar.tsx')

  it('is Discover’s header: search row, tabs, Quick Bar, chips', () => {
    expect(bar).toContain('<SearchRow')
    expect(bar).toContain('<DiscoverTabs')
    expect(bar).toContain('categoriesFrom="lg"')
    expect(bar).toContain('<ActiveFilterChips')
    // The city moves the camera here; Clear All keeps it.
    expect(bar).toContain('hideCityFilter')
  })

  it('the map’s own old filters are gone', () => {
    const explore = read('components/map/MapExplore.tsx')
    for (const gone of [
      'MapPhoneBar',
      'MapFilterControls',
      'MapCityTabs',
      'MapSearchInput',
      'MapFiltersButton',
    ])
      expect(explore).not.toContain(gone)
    expect(explore).toContain('<MapTopBar')
  })
})
