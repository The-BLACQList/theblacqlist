// Ticket 406: the product map and store sheet. The store order ("your stores
// first, then the fewest stops nearby"), the freshness lines, the words above
// and under the map, and the rules: no location ask, no flying, no "In Stock".

import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { MAP_COPY } from '@/components/marketplace/map/copy'
import {
  freshnessLine,
  hasPoint,
  itemsHeading,
  nearPlace,
  orderStores,
  pinSetKey,
  storeMeta,
  type MapItem,
  type MapStore,
} from '@/lib/marketplace/map/storeMap'

const NOW = new Date('2026-12-18T12:00:00Z')

function item(id: string, extra: Partial<MapItem> = {}): MapItem {
  return {
    id,
    name: `Item ${id}`,
    href: null,
    photo: null,
    priceText: null,
    variantId: null,
    brandUpdatedAt: '2026-12-01T15:00:00Z',
    reportedAt: null,
    ...extra,
  }
}

function store(id: string, items: string[], distanceMi: number | null = null, extra: Partial<MapStore> = {}): MapStore {
  return {
    id,
    name: `Store ${id}`,
    street: '8 Oak Ave',
    city: 'Atlanta',
    state: 'GA',
    zip: '30303',
    lat: 33.75,
    lng: -84.39,
    distanceMi,
    items: items.map((i) => item(i)),
    ...extra,
  }
}

const ids = (xs: { id: string }[]) => xs.map((x) => x.id)

describe('orderStores', () => {
  it('puts the shopper’s stores first, in their own order, filled', () => {
    const out = orderStores([store('a', ['1']), store('b', ['2']), store('c', ['3'])], ['c', 'a'])
    expect(ids(out)).toEqual(['c', 'a', 'b'])
    expect(out.map((s) => s.picked)).toEqual([true, true, false])
  })

  it('then takes the fewest stops: the store adding the most uncovered items next', () => {
    const out = orderStores(
      [store('near', ['1'], 0.5), store('wide', ['1', '2', '3'], 4), store('rest', ['4'], 1), store('dup', ['2'], 0.2)],
      []
    )
    // wide covers 3; then rest adds 4; near and dup add nothing new.
    expect(ids(out)).toEqual(['wide', 'rest', 'dup', 'near'])
  })

  it('counts what the shopper’s stores already cover', () => {
    const out = orderStores([store('mine', ['1', '2']), store('x', ['1', '2'], 1), store('y', ['3'], 9)], ['mine'])
    expect(ids(out)).toEqual(['mine', 'y', 'x'])
  })

  it('breaks a tie by distance, unknown distance last, then by name', () => {
    const out = orderStores([store('far', ['1'], 5), store('none', ['2'], null), store('near', ['3'], 1), store('b', ['4'], 1)], [])
    expect(ids(out)).toEqual(['b', 'near', 'far', 'none'])
  })

  it('merges a store listed twice and lists each item once', () => {
    const out = orderStores([store('a', ['1', '2']), store('a', ['2', '3'])], [])
    expect(out).toHaveLength(1)
    expect(ids(out[0]!.items)).toEqual(['1', '2', '3'])
  })

  it('ignores picked ids that have no store here', () => {
    expect(ids(orderStores([store('a', ['1'])], ['gone', 'a']))).toEqual(['a'])
  })
})

describe('hasPoint', () => {
  it('keeps stores without a point off the map', () => {
    expect(hasPoint(store('a', []))).toBe(true)
    expect(hasPoint(store('a', [], null, { lat: null }))).toBe(false)
    expect(hasPoint(store('a', [], null, { lng: Number.NaN }))).toBe(false)
  })
})

describe('freshnessLine', () => {
  it('says who reported a current row and when', () => {
    expect(freshnessLine(item('1'), NOW)).toEqual({ kind: 'current', text: 'Reported by the Brand · Updated Dec 1, 2026' })
    expect(freshnessLine(item('1', { brandUpdatedAt: null }), NOW).text).toBe('Reported by the Brand')
  })

  it('marks a row older than 3 months', () => {
    expect(freshnessLine(item('1', { brandUpdatedAt: '2026-08-01T00:00:00Z' }), NOW)).toEqual({
      kind: 'stale',
      text: 'Older · Not Updated in 3 Months',
    })
  })

  it('says a shopper reported it missing', () => {
    const line = freshnessLine(item('1', { reportedAt: '2026-12-12T15:00:00Z' }), NOW)
    expect(line.kind).toBe('reported')
    expect(line.text).toBe('A Shopper Said It’s Not There · Dec 12, 2026')
  })

  it('names the shop’s own pickup', () => {
    expect(freshnessLine(item('1', { pickup: true }), NOW)).toEqual({ kind: 'pickup', text: 'Pickup at the Shop' })
  })
})

describe('the words', () => {
  it('reads "Near {place}" from the shopper’s first store with a city', () => {
    expect(nearPlace([{ city: ' ', state: 'GA' }, { city: 'Decatur', state: 'GA' }])).toBe('Decatur, GA')
    expect(nearPlace([{ city: 'Atlanta', state: null }])).toBe('Atlanta')
    expect(nearPlace([])).toBeNull()
  })

  it('heads the items with the count', () => {
    expect(itemsHeading(1)).toBe('1 Item Listed on The BLACQList')
    expect(itemsHeading(3)).toBe('3 Items Listed on The BLACQList')
  })

  it('puts distance before the address', () => {
    expect(storeMeta(store('a', [], 1.43))).toBe('1.4 mi · 8 Oak Ave, Atlanta, GA')
    expect(storeMeta(store('a', [], null, { street: null }))).toBe('Atlanta, GA')
  })

  it('changes the pin key only when the pins change', () => {
    const a = orderStores([store('a', ['1']), store('b', ['2'])], [])
    expect(pinSetKey(a)).toBe(pinSetKey(orderStores([store('a', ['1']), store('b', ['2'])], [])))
    expect(pinSetKey(a)).not.toBe(pinSetKey(orderStores([store('a', ['1']), store('b', ['2'])], ['b'])))
  })

  it('never says In Stock, uses no em dash, and writes The BLACQList', () => {
    const lines = [
      ...Object.values(MAP_COPY).map((v) => (typeof v === 'function' ? v('Atlanta, GA') : v)),
      freshnessLine(item('1'), NOW).text,
      freshnessLine(item('1', { brandUpdatedAt: '2026-01-01T00:00:00Z' }), NOW).text,
      freshnessLine(item('1', { reportedAt: '2026-12-12T00:00:00Z' }), NOW).text,
      itemsHeading(2),
    ]
    for (const l of lines) {
      expect(l).not.toMatch(/in stock/i)
      expect(l).not.toContain('—')
      expect(l).not.toMatch(/(?<!The )BLACQList/)
    }
    expect(MAP_COPY.rule).toBe('Map rule: your stores first, then the fewest stops nearby.')
  })
})

describe('the map’s rules', () => {
  const dir = path.join(process.cwd(), 'components/marketplace/map')
  const files = fs.readdirSync(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')] as const)

  it('never asks for the shopper’s location', () => {
    for (const [f, src] of files) expect(src, f).not.toContain('navigator.geolocation')
  })

  it('never flies, eases or grows a pin', () => {
    for (const [f, src] of files) expect(src, f).not.toMatch(/flyTo|easeTo|panTo|zoomTo/)
    const css = fs.readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
    const block = css.slice(css.indexOf('Product map: store pins'), css.indexOf('Preview card (maplibre popup)'))
    expect(block).not.toMatch(/\.blacq-pin-selected[^{]*\.blacq-pin-body/)
  })

  it('loads MapLibre only when the map comes near the screen', () => {
    const map = files.find(([f]) => f === 'ProductMap.tsx')![1]
    expect(map).toContain('IntersectionObserver')
    expect(map).toMatch(/dynamic\(\(\) => import\('\.\/ProductMapCanvas'\)/)
    expect(map).not.toMatch(/from 'maplibre-gl'/)
  })
})
