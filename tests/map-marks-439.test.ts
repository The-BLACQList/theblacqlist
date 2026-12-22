// Ticket 439, map marks, legend and labels: clear dots and pins, a legend that
// draws only the marks in view, brand labels of 12px or more, and groups a
// keyboard can reach. Callers that have not opted in keep today's map.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Map as MlMap } from 'maplibre-gl'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { MapLegend, type LegendMarks } from '@/components/map/MapLegend'
import { addListingLayers, nearestMark } from '@/components/map/mapLayers'
import { buildMapStyle, ROAD_SHIELD } from '@/components/map/mapStyle'
import { followOffset, markLift } from '@/lib/map/followOffset'
import { MAP_FONT, mapGlyphUrl } from '@/lib/map/mapFonts'
import { groupSize, inReadingOrder, readGroups, sameGroups } from '@/lib/map/mapGroups'
import { popupOffset, SELECTED_DOT_REACH } from '@/lib/map/popupOffset'

type Layer = { id: string; layout?: Record<string, unknown>; paint?: Record<string, unknown> }
const layers = (refresh?: boolean) => buildMapStyle('/m/{z}/{x}/{y}', '/u/{z}/{x}/{y}', refresh).layers as unknown as Layer[]
const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')

describe('labels', () => {
  /** Every size a text-size value can give, leaving out the zooms it steps at. */
  const sizes = (v: unknown): number[] => {
    if (typeof v === 'number') return [v]
    if (!Array.isArray(v)) return []
    if (v[0] === 'max' && typeof v[1] === 'number') return [v[1]]
    const first = v[0] === 'interpolate' ? 4 : v[0] === 'step' ? 2 : 1
    return v.slice(first).flatMap((part, i) => (first > 1 && i % 2 === 1 ? [] : sizes(part)))
  }

  it('is never under 12px, in the brand font', () => {
    const words = layers(true).filter((l) => l.layout?.['text-field'])
    expect(words.length).toBeGreaterThan(5)
    for (const l of words) {
      expect(Math.min(...sizes(l.layout!['text-size'])), l.id).toBeGreaterThanOrEqual(12)
      expect(JSON.stringify(l.layout!['text-font']), l.id).not.toMatch(/Noto Sans (Regular|Medium)"/)
    }
  })

  it('gives road numbers our own quiet sign', () => {
    const shields = layers(true).filter((l) => l.id.endsWith('roads_shields'))
    expect(shields.length).toBeGreaterThan(0)
    for (const l of shields) expect(l.layout!['icon-image']).toBe(ROAD_SHIELD)
  })

  it('leaves the style as it was for every map that has not opted in', () => {
    expect(layers()).toEqual(layers(false))
    expect(JSON.stringify(layers())).not.toMatch(/Inter|Jost|road-shield/)
    expect(read('components/home/HomeMapBand.tsx')).not.toMatch(/buildMapStyle\([^)]*true\)/)
  })
})

describe('the font files', () => {
  const at = (font: string, range: string) => `https://host.test/fonts/${encodeURIComponent(font)}/${range}.pbf`

  it('come from this site for the letters we built, and the files are there', () => {
    for (const font of Object.values(MAP_FONT))
      for (const range of ['0-255', '8192-8447']) {
        const url = mapGlyphUrl(at(font, range), 'https://site.test')
        expect(url).toMatch(/^https:\/\/site\.test\/map-fonts\//)
        expect(existsSync(join(process.cwd(), 'public', new URL(url).pathname)), url).toBe(true)
      }
  })

  it('come from the map host for other letters and other fonts', () => {
    expect(mapGlyphUrl(at(MAP_FONT.medium, '1024-1279'), 'https://site.test')).toBe(at('Noto Sans Medium', '1024-1279'))
    expect(mapGlyphUrl(at('Noto Sans Italic', '0-255'), 'https://site.test')).toBe(at('Noto Sans Italic', '0-255'))
    expect(mapGlyphUrl(at('constructor', '0-255'), 'https://site.test')).toBe(at('constructor', '0-255'))
  })
})

describe('legend', () => {
  const none: LegendMarks = { squares: false, dots: false, groups: false, landmarks: false }
  const legend = (marks: Partial<LegendMarks>, refresh = true) =>
    renderToStaticMarkup(h(MapLegend, { marks: { ...none, ...marks }, refresh }))

  it('draws only the pins in view: gold with a logo, dark without', () => {
    const gold = legend({ squares: true, logoPins: true })
    expect(gold).toContain('data-mark="logo-pin"')
    expect(gold).not.toContain('data-mark="plain-pin"')
    const dark = legend({ squares: true, plainPins: true })
    expect(dark).toContain('data-mark="plain-pin"')
    expect(dark).not.toContain('data-mark="logo-pin"')
    expect(legend({ squares: true, logoPins: true, plainPins: true }).match(/Claimed Business/g)).toHaveLength(1)
  })

  it('names a mark only when it is there, and goes when nothing is', () => {
    expect(legend({ groups: true })).toContain('Group')
    expect(legend({ groups: true })).not.toMatch(/Landmark|Business/)
    expect(legend({})).toBe('')
  })

  it('is unchanged without the refresh', () => {
    const old = legend({ squares: true, logoPins: true, plainPins: true }, false)
    expect(old).not.toContain('data-mark')
    expect(old).toContain('rounded-full bg-white')
  })
})

describe('groups by keyboard', () => {
  const group = (id: number, x: number, y: number, count = 5) => ({
    properties: { cluster_id: id, point_count: count },
    geometry: { type: 'Point', coordinates: [x, y] },
  })
  const point = (x: number, y: number) => ({ x, y, dist: (o: { x: number; y: number }) => Math.hypot(x - o.x, y - o.y) })
  const map = (features: unknown[], layer = true) =>
    ({
      getLayer: () => layer,
      getContainer: () => ({ clientWidth: 400, clientHeight: 600 }),
      queryRenderedFeatures: () => features,
      project: ([x, y]: [number, number]) => point(x, y),
    }) as unknown as MlMap
  const box = (sheetTop: number) =>
    ({
      getBoundingClientRect: () => ({ top: 100 }),
      querySelector: () => ({ getBoundingClientRect: () => ({ top: sheetTop }) }),
    }) as unknown as HTMLElement

  it('reads each group once, in reading order', () => {
    const found = readGroups(map([group(1, 300, 210), group(2, 50, 220), group(1, 300, 210), group(3, 200, 20)]), null)
    expect(found.map((g) => g.id)).toEqual([3, 2, 1])
  })

  it('leaves out groups off the map or under the phone sheet', () => {
    const found = readGroups(map([group(1, 100, 100), group(2, 100, 450), group(3, 900, 100)]), box(500))
    expect(found.map((g) => g.id)).toEqual([1])
  })

  it('has none until the map has drawn them', () => {
    expect(readGroups(map([group(1, 1, 1)], false), null)).toEqual([])
  })

  it('makes the button as wide as the circle', () => {
    expect([2, 10, 30].map(groupSize)).toEqual([34, 42, 54])
  })

  it('counts marks at nearly the same height as one row', () => {
    const order = inReadingOrder([{ x: 90, y: 10 }, { x: 10, y: 40 }, { x: 5, y: 60 }])
    expect(order.map((m) => m.x)).toEqual([10, 90, 5])
  })

  it('knows when nothing moved', () => {
    const a = readGroups(map([group(1, 10, 10)]), null)
    expect(sameGroups(a, readGroups(map([group(1, 10.4, 10)]), null))).toBe(true)
    expect(sameGroups(a, readGroups(map([group(1, 20, 10)]), null))).toBe(false)
  })

  it('picks the mark nearest a finger', () => {
    const near = nearestMark(map([group(1, 115, 100), group(2, 104, 100)]), point(100, 100) as never)
    expect(near?.properties?.cluster_id).toBe(2)
    expect(nearestMark(map([]), point(1, 1) as never)).toBeNull()
  })
})

describe('marks', () => {
  const added = (refresh?: boolean) => {
    const out: Layer[] = []
    addListingLayers({ addSource: () => {}, addLayer: (l: Layer) => out.push(l) } as unknown as MlMap, refresh)
    return out
  }

  it('draws a solid dot with a white ring and a dark edge', () => {
    const ids = added(true).map((l) => l.id)
    expect(ids.indexOf('dot-edges')).toBeGreaterThan(-1)
    expect(ids.indexOf('dot-edges')).toBeLessThan(ids.indexOf('dots'))
    const dots = added(true).find((l) => l.id === 'dots')!
    expect(dots.paint!['circle-opacity']).toBeUndefined()
    expect(dots.paint!['circle-stroke-color']).toBe('#ffffff')
  })

  it('keeps the old dots without the refresh', () => {
    expect(added().map((l) => l.id)).not.toContain('dot-edges')
    expect(added().find((l) => l.id === 'dots')!.paint!['circle-opacity']).toBeDefined()
  })

  it('keeps the preview card and the centring clear of the bigger dot and the name at the side', () => {
    expect(popupOffset('dot', true).left[0]).toBe(SELECTED_DOT_REACH + 12)
    expect(popupOffset('dot').left[0]).toBe(21)
    expect(markLift('tile', true)).toBe(38)
    expect(markLift('tile')).toBe(22)
    const frame = { mapTop: 0, mapBottom: 600, barBottom: null, sheetTop: 400 }
    expect(followOffset(frame, 'tile', true)).toEqual([0, -62])
  })

  it('puts the name on the left, away from the map buttons', () => {
    const css = read('app/globals.css')
    expect(css).toMatch(/\[data-discover='new'\] \.blacq-pin-name \{[^}]*right: calc\(100% \+ 8px\)/)
  })
})
