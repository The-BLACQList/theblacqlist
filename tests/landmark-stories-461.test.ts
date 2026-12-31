// Ticket 461, the landmark Story Card: every landmark on our list has a story
// with a source, a business wins wherever the two overlap, and Black-Owned
// Nearby shows the closest few within a mile.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Map as MlMap, Point } from 'maplibre-gl'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { LandmarkCard } from '@/components/map/LandmarkCard'
import { pickAt } from '@/components/map/mapLayers'
import { nearbyDistance, nearbyListings, readLandmarks, sameLandmarks } from '@/lib/map/landmarkCard'
import { LANDMARK_CITIES, LANDMARK_STORIES } from '@/lib/map/landmarkStories'
import { LANDMARKS } from '@/lib/map/landmarks'
import type { MapListing } from '@/lib/map/types'

const SWEET_AUBURN = LANDMARKS.find((l) => l.id === 'sweet-auburn')!

/** A listing so many miles due north of a landmark. */
function listing(id: string, miles: number, extra: Partial<MapListing> = {}): MapListing {
  return {
    id,
    name: id,
    entityType: 'business',
    href: `/b/${id}`,
    category: 'Beauty',
    categorySlug: 'beauty',
    citySlug: 'atlanta-ga',
    cityName: 'Atlanta',
    street: null,
    state: null,
    zip: null,
    trustTier: 'claimed',
    logoSrc: null,
    logoPin: false,
    ownershipLabel: 'black_owned',
    avgRating: null,
    reviewCount: 0,
    isFeatured: false,
    isSponsored: false,
    priceRange: null,
    hours: null,
    coverSrc: null,
    lng: SWEET_AUBURN.lng,
    lat: SWEET_AUBURN.lat + miles / 69.1,
    ...extra,
  } as MapListing
}

describe('the stories', () => {
  it('cover every landmark, and nothing else', () => {
    expect(Object.keys(LANDMARK_STORIES).sort()).toEqual(LANDMARKS.map((l) => l.id).sort())
  })

  it.each(LANDMARKS.map((l) => [l.id, l] as const))('%s says what it is, where it is and where the story came from', (id, l) => {
    const { label, story, source, also } = LANDMARK_STORIES[id]
    expect(label).toMatch(/^[A-Z]/)
    expect(LANDMARK_CITIES[l.city]).toMatch(/^[A-Z][\w ]+, [A-Z]{2}$/)
    const sentences = story.replace(/\b(Dr|Jr|St|U\.S|[A-Z])\./g, '$1').match(/[.!?]"?(?= [A-Z]|$)/g) ?? []
    expect(sentences.length).toBeGreaterThanOrEqual(2)
    expect(sentences.length).toBeLessThanOrEqual(3)
    expect(source.name).not.toBe('')
    for (const url of [source.url, ...also]) expect(url).toMatch(/^https:\/\/\S+$/)
  })

  it('keep to the honest kind for the schools that are not HBCUs', () => {
    expect(LANDMARK_STORIES.csu.label).toBe('Predominantly Black Institution')
    expect(LANDMARK_STORIES.cdrew.label).toBe('Historically Black Graduate Institution')
    expect(LANDMARK_STORIES.auc.label).toBe('Group of Historically Black Schools')
  })

  it('read the same in the review doc the founder approves', () => {
    const doc = readFileSync(join(process.cwd(), 'docs/blacqlist/design/landmark-stories-2026-12.md'), 'utf8')
    for (const l of LANDMARKS) {
      const { label, story, source, also } = LANDMARK_STORIES[l.id]
      for (const words of [`${l.name} · ${label}`, story, source.url, ...also]) expect(doc, l.id).toContain(words)
    }
  })

  it('leave out claims we could not stand behind and facts that go stale', () => {
    const all = Object.values(LANDMARK_STORIES).map((s) => s.story).join('\n')
    expect(all).not.toMatch(
      /richest|oldest park|birthplace of jazz|oldest Black neighborhood|only Catholic|#1|enrol|endowment|visitors|admission|open daily|\$\d/i
    )
  })
})

describe('Black-Owned Nearby', () => {
  const ids = (list: MapListing[]) => nearbyListings(list, SWEET_AUBURN).map((n) => n.listing.id)

  it('is the closest three, nearest first', () => {
    expect(ids([listing('d', 0.8), listing('b', 0.3), listing('a', 0.1), listing('c', 0.5)])).toEqual(['a', 'b', 'c'])
  })

  it('stops at a mile, and is empty when nothing is that close', () => {
    expect(ids([listing('in', 0.95), listing('out', 1.1)])).toEqual(['in'])
    expect(ids([listing('out', 5)])).toEqual([])
  })

  it('leaves out ally pages, which are not Black-owned', () => {
    expect(ids([listing('ally', 0.1, { ownershipLabel: 'ally' }), listing('b', 0.2)])).toEqual(['b'])
    // The heading says Black-Owned, so a museum nobody owns stays out (ticket 508).
    expect(ids([listing('m', 0.1, { ownershipLabel: 'black_institution' }), listing('b', 0.2)])).toEqual(['b'])
  })

  it('is never shown at a place of mourning, however close a business is', () => {
    const none = LANDMARKS.filter(
      (l) => nearbyListings([listing('b', 0, { lat: l.lat, lng: l.lng })], l).length === 0
    ).map((l) => l.id)
    expect(none.sort()).toEqual(['mlk-nhp', 'roberts-temple'])
  })

  it('never says 0.0 mi', () => {
    expect(nearbyDistance(0)).toBe('Under 0.1 mi')
    expect(nearbyDistance(0.049)).toBe('Under 0.1 mi')
    expect(nearbyDistance(0.21)).toBe('0.2 mi')
  })
})

describe('the card', () => {
  const card = (near: MapListing[]) =>
    renderToStaticMarkup(
      h(LandmarkCard, { landmark: SWEET_AUBURN, nearby: nearbyListings(near, SWEET_AUBURN), onListing: () => {} })
    )

  it('shows the kind, name, city, story, nearby businesses, directions and source', () => {
    const html = card([listing('For Keeps Books', 0.2)])
    const order = ['Historic District', 'Sweet Auburn</h2>', 'Atlanta, GA', 'Alonzo Herndon', 'Black-Owned Nearby', 'For Keeps Books', '0.2 mi', '>Directions<', '>Source<']
    const at = order.map((text) => html.indexOf(text))
    expect(at.every((i) => i >= 0), JSON.stringify(at)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(html).toContain('<button type="button"')
    expect(html).toContain(`href="${LANDMARK_STORIES['sweet-auburn'].source.url}"`)
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(2)
    expect(html).not.toContain('<img')
  })

  it('leaves the nearby section out when there is nothing to put in it', () => {
    const html = card([])
    expect(html).not.toContain('Black-Owned Nearby')
    expect(html).not.toContain('<ul')
    expect(html).toContain('>Directions<')
  })
})

type Mark = { layer: 'landmarks' | 'dots' | 'clusters'; x: number; y: number; id?: string; point_count?: number; name?: [number, number, number, number] }
const point = (x: number, y: number) => ({ x, y, dist: (o: { x: number; y: number }) => Math.hypot(x - o.x, y - o.y) }) as unknown as Point

/** A map of 13px marks, some with a name box, that answers queries by layer and place. */
function mapOf(marks: Mark[], hasLandmarks = true): MlMap {
  return {
    getLayer: () => (hasLandmarks ? {} : undefined),
    getContainer: () => ({ clientWidth: 400, clientHeight: 600 }),
    project: ([x, y]: [number, number]) => point(x, y),
    queryRenderedFeatures: (at: Point | [[number, number], [number, number]] | { layers: string[] }, opts?: { layers: string[] }) => {
      const layers = (opts ?? (at as { layers: string[] })).layers
      const [x0, y0, x1, y1] = Array.isArray(at) ? [...at[0], ...at[1]] : opts ? [(at as Point).x, (at as Point).y, (at as Point).x, (at as Point).y] : [0, 0, 400, 600]
      return marks
        .filter((m) => layers.includes(m.layer))
        .filter((m) => [[m.x - 6.5, m.y - 6.5, m.x + 6.5, m.y + 6.5], ...(m.name ? [m.name] : [])].some(([l, t, r, b]) => l! <= x1! && r! >= x0! && t! <= y1! && b! >= y0!))
        .map((m) => ({ geometry: { type: 'Point', coordinates: [m.x, m.y] }, properties: { id: m.id, point_count: m.point_count } }))
    },
  } as unknown as MlMap
}

describe('what a click on the canvas opens', () => {
  const place: Mark = { layer: 'landmarks', x: 100, y: 100, id: 'sweet-auburn', name: [115, 90, 220, 110] }
  const mouse = { coarse: false, refresh: true }
  const finger = { coarse: true, refresh: true }

  it('is the landmark, from its diamond or its name', () => {
    for (const how of [mouse, finger, { coarse: false, refresh: false }, { coarse: true, refresh: false }]) {
      expect(pickAt(mapOf([place]), point(102, 98), how)).toEqual({ on: 'landmark', id: 'sweet-auburn' })
      expect(pickAt(mapOf([place]), point(200, 100), how)).toEqual({ on: 'landmark', id: 'sweet-auburn' })
    }
  })

  it('gives a finger a 44px target, and the mouse only the mark', () => {
    expect(pickAt(mapOf([place]), point(82, 100), finger)).toEqual({ on: 'landmark', id: 'sweet-auburn' })
    expect(pickAt(mapOf([place]), point(82, 100), mouse)).toBeNull()
  })

  it('is the business where the two overlap', () => {
    const dot: Mark = { layer: 'dots', x: 100, y: 100, id: 'shop' }
    const group: Mark = { layer: 'clusters', x: 100, y: 100, point_count: 4 }
    for (const refresh of [true, false]) {
      expect(pickAt(mapOf([place, dot]), point(101, 101), { coarse: true, refresh })).toEqual({ on: 'listing', id: 'shop' })
      expect(pickAt(mapOf([place, group]), point(101, 101), { coarse: true, refresh })?.on).toBe('group')
    }
  })

  it('is the closer of the two for a finger that lands between them', () => {
    const map = mapOf([place, { layer: 'dots', x: 80, y: 100, id: 'shop' }])
    expect(pickAt(map, point(97, 100), finger)?.on).toBe('landmark')
    expect(pickAt(map, point(84, 100), finger)).toEqual({ on: 'listing', id: 'shop' })
  })

  it('is the landmark on its name, unless a business is right there', () => {
    expect(pickAt(mapOf([place, { layer: 'dots', x: 200, y: 118, id: 'shop' }]), point(200, 100), finger)?.on).toBe('landmark')
    expect(pickAt(mapOf([place, { layer: 'dots', x: 200, y: 108, id: 'shop' }]), point(200, 100), finger)?.on).toBe('listing')
  })

  it('is nothing on bare map, and businesses still work with no landmarks drawn', () => {
    expect(pickAt(mapOf([place]), point(300, 300), finger)).toBeNull()
    expect(pickAt(mapOf([{ layer: 'dots', x: 50, y: 50, id: 'shop' }], false), point(60, 50), finger)).toEqual({ on: 'listing', id: 'shop' })
  })
})

describe('the buttons laid over the landmarks', () => {
  /** Puts each landmark where the test says, whatever its real coordinates. */
  const drawn = (at: Record<string, [number, number]>) => {
    const spot = (lng: number) => at[LANDMARKS.find((l) => l.lng === lng)!.id] ?? [-99, -99]
    return {
      getLayer: () => ({}),
      getContainer: () => ({ clientWidth: 400, clientHeight: 600 }),
      project: ([lng]: [number, number]) => { const [x, y] = spot(lng); return { x, y } },
      // One landmark can come back twice, from two tiles.
      queryRenderedFeatures: () => Object.keys(at).flatMap((id) => [{ properties: { id } }, { properties: { id } }]),
    } as unknown as MlMap
  }

  it('are one for each landmark on screen, in reading order', () => {
    const marks = readLandmarks(drawn({ auc: [50, 400], 'mlk-nhp': [300, 60], 'sweet-auburn': [120, 200], tsu: [500, 50] }), null)
    expect(marks.map((m) => m.id)).toEqual(['mlk-nhp', 'sweet-auburn', 'auc'])
  })

  it('leave out a landmark under the phone’s sheet', () => {
    const box = {
      getBoundingClientRect: () => ({ top: 200 }),
      querySelector: () => ({ getBoundingClientRect: () => ({ top: 500 }) }),
    } as unknown as HTMLElement
    expect(readLandmarks(drawn({ auc: [50, 400], 'sweet-auburn': [120, 200] }), box).map((m) => m.id)).toEqual(['sweet-auburn'])
  })

  it('are none before the landmarks are on the map', () => {
    expect(readLandmarks(mapOf([], false), null)).toEqual([])
  })

  it('stay put when nothing moved', () => {
    const a = [{ id: 'auc' as const, x: 10, y: 10 }]
    expect(sameLandmarks(a, [{ id: 'auc', x: 10.4, y: 10 }])).toBe(true)
    expect(sameLandmarks(a, [{ id: 'auc', x: 14, y: 10 }])).toBe(false)
    expect(sameLandmarks(a, [])).toBe(false)
  })
})
