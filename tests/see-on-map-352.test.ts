// Ticket 352: "See on Map" from a Discover card (founder 2026-12-10, "One
// search, two views"). The card opens the map on the same search with
// `focus=<id>`; the map selects that pin, drops `focus`, and Back to the map
// returns to the camera you left.
//
// vitest runs in node with no jsdom, so the wiring checks read source text.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { focusHref, listHref, mapHref } from '@/lib/listings/viewHref'
import { cameBack, cameraAddress, parseCamera } from '@/lib/map/cameraMemory'

const source = (rel: string) => readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('focusHref', () => {
  it('adds the pin to the map address and keeps the search', () => {
    expect(focusHref('/map?q=hair&city=atlanta-ga', 'abc')).toBe(
      '/map?q=hair&city=atlanta-ga&focus=abc'
    )
  })

  it('works on a bare map', () => {
    expect(focusHref('/map', 'abc')).toBe('/map?focus=abc')
  })

  it('replaces any focus already there', () => {
    expect(focusHref('/map?focus=old', 'new')).toBe('/map?focus=new')
  })

  it('is built from mapHref, which never carries a focus of its own', () => {
    const href = focusHref(mapHref({ q: 'soul food', focus: 'x', page: '2' }), 'abc')
    expect(href).toBe('/map?q=soul+food&focus=abc')
  })

  it('stays behind when you switch back to the list', () => {
    expect(listHref('q=hair&focus=abc')).toBe('/discover?q=hair')
  })
})

describe('cameraAddress', () => {
  it('drops focus and nothing else', () => {
    expect(cameraAddress('/map', '?q=hair&focus=abc&city=atlanta-ga')).toBe(
      '/map?q=hair&city=atlanta-ga'
    )
  })

  it('is the bare path with no query', () => {
    expect(cameraAddress('/map', '')).toBe('/map')
    expect(cameraAddress('/map', '?focus=abc')).toBe('/map')
  })
})

describe('parseCamera', () => {
  const saved = JSON.stringify({ address: '/map?q=hair', center: [-84.39, 33.75], zoom: 13.2 })

  it('reads the camera saved for this address', () => {
    expect(parseCamera(saved, '/map?q=hair')).toEqual({
      address: '/map?q=hair',
      center: [-84.39, 33.75],
      zoom: 13.2,
    })
  })

  it('ignores a camera saved for another address', () => {
    expect(parseCamera(saved, '/map?q=barber')).toBeNull()
  })

  it('reads nothing from missing or broken data', () => {
    expect(parseCamera(null, '/map')).toBeNull()
    expect(parseCamera('{nope', '/map')).toBeNull()
    expect(
      parseCamera(JSON.stringify({ address: '/map', center: [1], zoom: 3 }), '/map')
    ).toBeNull()
    expect(
      parseCamera(JSON.stringify({ address: '/map', center: [1, 2], zoom: null }), '/map')
    ).toBeNull()
  })
})

describe('cameBack', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is false on a fresh visit', () => {
    vi.stubGlobal('performance', {
      getEntriesByType: () => [{ type: 'navigate', name: 'https://a.b/map' }],
    })
    expect(cameBack('/map')).toBe(false)
  })

  it('is true on a whole-page Back to the same address', () => {
    vi.stubGlobal('performance', {
      getEntriesByType: () => [{ type: 'back_forward', name: 'https://a.b/map?q=hair&focus=x' }],
    })
    expect(cameBack('/map?q=hair')).toBe(true)
    expect(cameBack('/map?q=barber')).toBe(false)
  })

  it('is true while the Back is still under way, for that address only (446)', () => {
    vi.stubGlobal('location', { pathname: '/map', search: '?q=hair&focus=x' })
    vi.stubGlobal('event', { type: 'popstate' })
    expect(cameBack('/map?q=hair')).toBe(true)
    expect(cameBack('/map')).toBe(false)
  })
})

describe('wiring', () => {
  it('the card shows See on Map only when it is given a map link', () => {
    const card = source('components/entities/EntityCard.tsx')
    expect(card).toMatch(/\{mapHref \? \(/)
    expect(card).toContain('See on Map')
    expect(card).toContain('aria-label={`See on Map: ${entity.name}`}')
  })

  it('the grid gives the link only to cards with a pin', () => {
    const grid = source('components/discovery/DiscoveryGrid.tsx')
    expect(grid).toContain('mapViewHref && entity.lat != null && entity.lng != null')
    expect(grid).toContain('focusHref(mapViewHref, entity.id)')
  })

  it.each([
    'app/(public)/discover/(index)/page.tsx',
    'app/(public)/discover/[citySlug]/page.tsx',
    'app/(public)/search/page.tsx',
  ])('%s passes the map link to both of its grids', (page) => {
    expect(source(page).match(/mapViewHref=\{viewHref\}/g)).toHaveLength(2)
  })

  it('the map opens the pin, then drops focus from the address', () => {
    const map = source('components/map/MapExplore.tsx')
    expect(map).toContain("searchParams.get('focus')")
    expect(map).toContain("url.searchParams.delete('focus')")
    expect(map).toContain('requestAnimationFrame(() => focusListing(listing))')
  })

  it('the map keeps its camera and opens there on Back', () => {
    const map = source('components/map/MapExplore.tsx')
    expect(map).toContain('cameBack(here) ? readCamera(here) : null')
    expect(map).toContain('rememberCamera(m)')
  })
})
