// Ticket 346: one search, two views. Going from the list to the map and back
// keeps the whole search; only the place in one view stays behind.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { FACET_KEYS, LOCATION_KEYS } from '@/components/discovery/useFacetParams'
import { listHref, mapHref } from '@/lib/listings/viewHref'

const search = (href: string) => new URLSearchParams(href.split('?')[1] ?? '')

describe('mapHref and listHref (ticket 346)', () => {
  const keys = ['q', 'tab', 'sort', ...FACET_KEYS.filter((k) => k !== 'city'), ...LOCATION_KEYS]

  it.each(keys)('carries %s to the map and back', (key) => {
    const there = mapHref({ [key]: 'x1' })
    expect(there.startsWith('/map?')).toBe(true)
    expect(search(there).get(key)).toBe('x1')
    const back = listHref(search(there))
    expect(back.startsWith('/discover?')).toBe(true)
    expect(search(back).get(key)).toBe('x1')
  })

  it('keeps a whole search, in order, both ways', () => {
    const q =
      'q=hair&tab=businesses&location_type=virtual,national&open_now=1&lat=33.75&lng=-84.39&radius=10'
    // Written the way Discover's own controls write it (commas as %2C).
    const written = new URLSearchParams(q).toString()
    expect(mapHref(q)).toBe(`/map?${written}`)
    expect(listHref(q)).toBe(`/discover?${written}`)
  })

  it('moves the city from the path to ?city= and back', () => {
    expect(mapHref({ q: 'hair' }, 'atlanta-ga')).toBe('/map?q=hair&city=atlanta-ga')
    expect(listHref('q=hair&city=atlanta-ga')).toBe('/discover/atlanta-ga?q=hair')
    expect(listHref('city=atlanta-ga')).toBe('/discover/atlanta-ga')
    expect(mapHref('city=houston-tx')).toBe('/map?city=houston-tx')
  })

  it("the city page's slug wins over a city= in the query", () => {
    expect(mapHref('city=houston-tx&q=tacos', 'atlanta-ga')).toBe('/map?q=tacos&city=atlanta-ga')
  })

  it('leaves the place in one view behind', () => {
    expect(mapHref('q=hair&page=3&focus=abc')).toBe('/map?q=hair')
    expect(listHref('q=hair&focus=abc&page=2')).toBe('/discover?q=hair')
  })

  it('drops empty values and never makes a path from a bad city', () => {
    expect(mapHref({ q: '', type: undefined, category: null })).toBe('/map')
    expect(listHref('city=all')).toBe('/discover')
    expect(listHref('city=../admin')).toBe('/discover')
    expect(mapHref({}, 'Atlanta GA')).toBe('/map')
  })

  it('takes a repeated key as it came', () => {
    expect(search(mapHref({ attrs: ['a', 'b'] })).getAll('attrs')).toEqual(['a', 'b'])
  })

  it('encodes words safely', () => {
    const there = mapHref({ q: 'soul food & more' })
    expect(search(there).get('q')).toBe('soul food & more')
    expect(search(listHref(search(there))).get('q')).toBe('soul food & more')
  })
})

describe('the links between the views carry the search (ticket 346)', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')

  it('Discover and Search pass their search to the map link', () => {
    expect(read('app/(public)/discover/(index)/page.tsx')).toContain('mapHref={mapHref(params)}')
    expect(read('app/(public)/discover/[citySlug]/page.tsx')).toContain(
      'mapHref={mapHref(params, city.slug)}'
    )
    expect(read('app/(public)/search/page.tsx')).toContain('mapHref={mapHref(params)}')
  })

  it('SearchAssist has no bare /map link left', () => {
    expect(read('components/discovery/SearchAssist.tsx')).not.toContain('href="/map"')
  })

  it("the map's way back to Discover carries its search", () => {
    expect(read('components/map/MapExplore.tsx')).toContain(
      'discoverHref: listHref(window.location.search)'
    )
    expect(read('components/map/MapResultsList.tsx')).toContain('href={discoverHref}')
  })
})
