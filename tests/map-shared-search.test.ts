// =============================================================================
// Ticket 347: the map reads and writes the address
// =============================================================================
// Founder 2026-12-10, "one search, two views": the map and Discover share one
// search. The address holds it with Discover's keys, the server answers which
// listings match (GET /api/map/search, ticket 345), and the map shows exactly
// those pins. City moves the camera only. Filter changes are history steps
// without a page load, so the canvas stays and Back walks through them.
// Round 2 (founder 2026-12-10): the box filters as you type again, and Cue's
// picks ride in the address as cue=, so they carry between the two views.
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { NO_FILTERS, filterListings } from '@/lib/map/filterListings'
import type { MapListing } from '@/lib/map/types'
import {
  cuePicksHref,
  filterEntries,
  fromSearchPage,
  mapCityFromQuery,
  mapFiltersFromQuery,
  mapSearchQuery,
  mapTabHref,
  typedQueryHref,
} from '@/lib/map/urlFilters'

const ROOT = path.resolve(__dirname, '..')
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8')
const q = (s: string) => new URLSearchParams(s)

describe('mapFiltersFromQuery', () => {
  it('a bare map is the Businesses tab with nothing else on', () => {
    expect(mapFiltersFromQuery(q(''))).toEqual({ ...NO_FILTERS, entityType: 'business' })
  })

  it('reads Discover’s keys', () => {
    const f = mapFiltersFromQuery(
      q(
        'q=hair&tab=creators&open_now=1&trust_tier=verified&category=beauty&lat=33.749&lng=-84.388&radius=5'
      )
    )
    expect(f).toMatchObject({
      query: 'hair',
      entityType: 'creator',
      openNow: true,
      trustTier: 'verified',
      categorySlug: 'beauty',
      near: { lat: 33.749, lng: -84.388, radiusMiles: 5 },
    })
    expect(f.searchIds).toBeNull()
    expect(f.cueIds).toBeNull()
  })

  it('takes the old open-now spellings, and an unknown tab is Businesses', () => {
    expect(mapFiltersFromQuery(q('open_now=true')).openNow).toBe(true)
    expect(mapFiltersFromQuery(q('open=now')).openNow).toBe(true)
    expect(mapFiltersFromQuery(q('tab=nope')).entityType).toBe('business')
    expect(mapFiltersFromQuery(q('tab=events')).entityType).toBe('event')
  })

  it('reads Cue’s picks, and a map from /search shows every kind', () => {
    const a = '11111111-1111-4111-8111-111111111111'
    const b = '22222222-2222-4222-8222-222222222222'
    expect(mapFiltersFromQuery(q(`cue=${a}.${b}`)).cueIds).toEqual([a, b])
    expect(mapFiltersFromQuery(q('cue=not-an-id')).cueIds).toBeNull()
    expect(fromSearchPage(q('list=search'))).toBe(true)
    expect(mapFiltersFromQuery(q('list=search')).entityType).toBe('')
    expect(mapFiltersFromQuery(q('list=search&tab=events')).entityType).toBe('event')
  })

  it('a partial or out-of-range location is no location, as on Discover', () => {
    expect(mapFiltersFromQuery(q('lat=33.7&lng=-84.3')).near).toBeNull()
    expect(mapFiltersFromQuery(q('lat=91&lng=-84.3&radius=10')).near).toBeNull()
  })
})

describe('mapCityFromQuery', () => {
  it('keeps any city slug, so a Discover city the tabs don’t name still frames', () => {
    expect(mapCityFromQuery(q('city=atlanta-ga'), 'all')).toBe('atlanta-ga')
    expect(mapCityFromQuery(q('city=macon-ga'), 'all')).toBe('macon-ga')
    expect(mapCityFromQuery(q(''), 'all')).toBe('all')
    expect(mapCityFromQuery(q('city=Not%20A%20Slug'), 'all')).toBe('all')
  })

  it('MapExplore looks a city up by own key only', () => {
    expect(read('components/map/MapExplore.tsx')).toContain('Object.hasOwn(CITY_VIEWS, slug)')
  })
})

describe('mapSearchQuery', () => {
  it('asks the server nothing for a bare map, a tab, or a city alone', () => {
    expect(mapSearchQuery(q(''))).toBeNull()
    expect(mapSearchQuery(q('tab=creators'))).toBeNull()
    expect(mapSearchQuery(q('city=atlanta-ga'))).toBeNull()
    expect(mapSearchQuery(q('city=atlanta-ga&sort=rating&page=3&focus=x'))).toBeNull()
  })

  it('sends the search without the camera, the page or the order', () => {
    expect(mapSearchQuery(q('tab=creators&q=hair&city=atlanta-ga&sort=rating&page=2'))).toBe(
      'q=hair&tab=creators'
    )
    expect(mapSearchQuery(q('attrs=wifi%2Cparking&open_now=1'))).toBe(
      'attrs=wifi%2Cparking&open_now=1'
    )
  })

  it('drops empty keys and sorts, so one search has one cache key', () => {
    expect(mapSearchQuery(q('open_now=1&q=&category=food'))).toBe('category=food&open_now=1')
  })

  it('never sends Cue’s picks, and list=search alone asks nothing', () => {
    expect(mapSearchQuery(q('cue=x&q=hair'))).toBe('q=hair')
    expect(mapSearchQuery(q('cue=x'))).toBeNull()
    expect(mapSearchQuery(q('list=search'))).toBeNull()
    expect(mapSearchQuery(q('list=search&q=hair'))).toBe('list=search&q=hair')
  })
})

describe('filterEntries', () => {
  it('writes Discover’s keys, and an empty value clears one', () => {
    expect(filterEntries({ openNow: true }, null)).toEqual({ open_now: '1', cue: '' })
    expect(filterEntries({ openNow: false }, null)).toEqual({ open_now: '', cue: '' })
    expect(filterEntries({ trustTier: 'certified', categorySlug: '' }, null)).toEqual({
      trust_tier: 'certified',
      category: '',
      cue: '',
    })
    expect(filterEntries({ query: '  hair ' }, null)).toEqual({ q: 'hair', cue: '' })
  })

  it('writes a rounded location, and clears it with its distance order', () => {
    expect(
      filterEntries({ near: { lat: 33.7490123, lng: -84.3879876, radiusMiles: 5 } }, null)
    ).toEqual({
      lat: '33.749',
      lng: '-84.388',
      radius: '5',
      cue: '',
    })
    expect(filterEntries({ near: null }, 'distance')).toEqual({
      lat: '',
      lng: '',
      radius: '',
      sort: '',
      cue: '',
    })
    expect(filterEntries({ near: null }, 'rating')).toEqual({
      lat: '',
      lng: '',
      radius: '',
      cue: '',
    })
  })

  it('never writes the search answer or the kind', () => {
    expect(filterEntries({ searchIds: new Set(['a']), entityType: 'creator' }, null)).toEqual({})
  })

  it('any change to the search lets Cue’s picks go', () => {
    expect(filterEntries({ openNow: true }, null)).toMatchObject({ open_now: '1', cue: '' })
  })

  it('writes Cue’s picks when asked', () => {
    const a = '11111111-1111-4111-8111-111111111111'
    expect(filterEntries({ cueIds: [a] }, null)).toEqual({ cue: a })
    expect(filterEntries({ cueIds: null }, null)).toEqual({ cue: '' })
  })
})

describe('mapTabHref', () => {
  it('keeps the words, the city and Near Me, like Discover’s tabs', () => {
    expect(mapTabHref(q('q=hair&city=atlanta-ga&category=beauty&open_now=1'), 'creator')).toBe(
      '/map?tab=creators&q=hair&city=atlanta-ga'
    )
    expect(mapTabHref(q('tab=creators&lat=33.7&lng=-84.3&radius=5'), 'business')).toBe(
      '/map?lat=33.7&lng=-84.3&radius=5'
    )
  })

  it('lets Cue’s picks go, and a tab leaves /search’s every-kind view', () => {
    expect(mapTabHref(q('q=hair&cue=x&list=search'), 'event')).toBe('/map?tab=events&q=hair')
  })
})

describe('typedQueryHref', () => {
  it('writes the typed words over the address as it is now', () => {
    expect(typedQueryHref('?q=hai&city=atlanta-ga', ' hair ')).toBe('/map?q=hair&city=atlanta-ga')
  })

  it('an empty box clears q, and the page and Cue’s picks go', () => {
    expect(typedQueryHref('?q=hair&page=2&cue=x&tab=events', '')).toBe('/map?tab=events')
    expect(typedQueryHref('', '  ')).toBe('/map')
  })
})

describe('cuePicksHref', () => {
  const a = '11111111-1111-4111-8111-111111111111'
  it('adds the picks over the search, and lets the city and page go', () => {
    expect(cuePicksHref('?q=hair&city=atlanta-ga&page=2', [a])).toBe(`/map?q=hair&cue=${a}`)
  })

  it('no picks leaves no cue key', () => {
    expect(cuePicksHref('?q=hair&cue=x', [])).toBe('/map?q=hair')
  })
})

describe('filterListings with the search answer', () => {
  const pin = (id: string, extra: Partial<MapListing> = {}) =>
    ({
      id,
      name: id,
      entityType: 'business',
      categorySlug: 'beauty',
      trustTier: 'claimed',
      lat: 0,
      lng: 0,
      ...extra,
    }) as MapListing
  const all = [pin('a'), pin('b', { entityType: 'event' }), pin('c')]

  it('shows the ids Discover would, less an off-tab row, and nothing rougher on top', () => {
    const f = {
      ...NO_FILTERS,
      query: 'zzz',
      openNow: true,
      entityType: 'business',
      searchIds: new Set(['a', 'b']),
    }
    expect(filterListings(all, f).map((l) => l.id)).toEqual(['a'])
  })

  it('filters on the device when there is no answer', () => {
    expect(filterListings(all, { ...NO_FILTERS, entityType: 'business' }).map((l) => l.id)).toEqual(
      ['a', 'c']
    )
  })
})

describe('wiring', () => {
  const explore = read('components/map/MapExplore.tsx')

  it('useFacetParams takes a navigation, and the router stays Discover’s default', () => {
    const src = read('components/discovery/useFacetParams.ts')
    expect(src).toContain(
      'export const FacetNavContext = createContext<((href: string) => void) | null>(null)'
    )
    expect(src).toContain('if (navigate) navigate(href)')
    expect(src).toContain('else router.push(href as Route, { scroll: false })')
  })

  it('the map navigates with history, so the canvas is never torn down', () => {
    expect(explore).toContain("window.history.pushState(null, '', href)")
    // Quick Bar, chip and tab changes (ticket 348) go the same way.
    expect(explore).toContain('<FacetNavContext.Provider value={pushFilters}>')
    expect(explore).not.toContain('router.push')
  })

  it('reads the address, asks the server, and shows its answer', () => {
    expect(explore).toContain('const searchParams = useSearchParams()')
    expect(explore).toContain(
      'const search = useMapSearch(searchQuery)'
    )
    expect(explore).toContain('{ ...fromAddress, searchIds: search.ids }')
  })

  it('Near Me is Discover’s useLocate, writing to the address', () => {
    expect(explore).toContain('const { state: locateState, locate } = useLocate()')
    expect(explore).toContain('onLocate={locate}')
    expect(explore).toContain('onClick={locate}')
    expect(explore).not.toContain('navigator.geolocation')
  })

  it('the city picker writes the address and the camera follows it', () => {
    expect(explore).toContain('const onCity = (slug: string) => {')
    expect(explore).toContain("else params.set('city', slug)")
    expect(explore).toContain('if (cameraCity.current === citySlug) return')
  })

  it('Cue’s picks live in the address: an answer pushes them, typing lets them go', () => {
    expect(explore).toContain('const cueIds = fromAddress.cueIds')
    expect(explore).toContain('pushHistory(cuePicksHref(window.location.search, cueAnswer.ids))')
    expect(explore).toContain('cueIds: typing ? null : cueIds')
    // A Quick Bar, chip or tab change lets them go too (ticket 348).
    expect(explore).toContain('url.searchParams.delete(CUE_PICKS_KEY)')
  })

  it('filters as you type, and writes the words after a pause without a Back step', () => {
    expect(explore).toContain('const TYPE_PAUSE_MS = 300')
    expect(explore).toContain('const typing = draft.trim() !== fromAddress.query')
    expect(explore).toContain(
      "window.history.replaceState(window.history.state, '', typedQueryHref(window.location.search, q))"
    )
    expect(explore).toContain('typeTimer.current = window.setTimeout(() => replaceQuery(text), TYPE_PAUSE_MS)')
    expect(explore).toContain("if (fromAddress.query !== '') replaceQuery('')")
  })

  it('the phone pill goes back to the list', () => {
    expect(explore).toContain('<ViewPill href={listHref(address)} to="list" refresh={refresh} />')
  })

  it('the list view opens on the same search', () => {
    expect(explore).toContain('discoverHref: listHref(address)')
  })

  it('the camera stays out of the address', () => {
    expect(explore).not.toMatch(/searchParams\.set\(['"](zoom|center|bbox)/)
    expect(read('lib/map/urlFilters.ts')).not.toMatch(/zoom|bbox/)
  })

  it('the search hook cancels an old search and keeps the last answer while one is out', () => {
    const hook = read('components/map/useMapSearch.ts')
    expect(hook).toContain('fetch(`/api/map/search?${query}`, { signal: abort.signal })')
    expect(hook).toContain('return () => abort.abort()')
    expect(hook).toContain('ids: held.failed ? null : held.ids')
  })
})
