// =============================================================================
// Ticket 407: Shop My List results, mapped. The summary line, the group
// order, the collapse at 2, Near You by shop, the map's stores, the stockist
// row on In Your Stores tags, the Back cache and the page's wiring.
// =============================================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { listMapStores, listPriceText } from '@/lib/ai/cue/listMap'
import { LIST_RESULTS_KEY, LIST_RESULTS_TTL_MS, readListResults, writeListResults, type KeptResults } from '@/lib/ai/cue/listResults'
import {
  groupRows,
  LIST_GROUP_ORDER,
  nearStops,
  OPEN_VISIBLE,
  openShown,
  stopCount,
  summaryLine,
  tagsFor,
  wordSet,
  type CatalogItem,
  type ListProduct,
  type ListRow,
  type ListTag,
  type PlacedItem,
} from '@/lib/ai/cue/shopList'
import type { MyStore } from '@/lib/marketplace/myStores/shared'

import { GROUP_COPY, ITEM_COPY, OPEN_COPY } from '@/components/marketplace/list/copy'

const STORE_A = '11111111-1111-4111-8111-111111111111'
const STORE_B = '22222222-2222-4222-8222-222222222222'

function product(id: string, tags: ListTag[], over: Partial<ListProduct> = {}): ListProduct {
  return {
    kind: 'seller',
    id,
    slug: id,
    name: `Item ${id}`,
    brand: `Brand ${id}`,
    department: 'pantry',
    imageUrl: null,
    how: 'ships',
    priceCents: 900,
    lowCents: null,
    highCents: null,
    variants: [{ id: `${id}-v1`, label: null, priceCents: 900, available: 4 }],
    shop: { id: `shop-${id}`, name: `Shop ${id}`, href: `/vendors/${id}`, hours: null },
    tags,
    ...over,
  }
}

const matched = (index: number, p: ListProduct): ListRow => ({ index, line: `line ${index}`, status: 'matched', options: [p] })
const none = (index: number): ListRow => ({ index, line: `missing ${index}`, status: 'none' })

const atStore = (storeId: string, extra: Partial<Extract<ListTag, { kind: 'in_your_stores' }>> = {}): ListTag => ({
  kind: 'in_your_stores',
  storeId,
  brandUpdatedAt: '2026-12-10T00:00:00Z',
  ...extra,
})
const near = (miles: number, lat = 33.75, lng = -84.39): ListTag => ({ kind: 'near_you', miles, point: { lat, lng } })
const ships: ListTag = { kind: 'ships' }

const directory = (id: string, tags: ListTag[]) =>
  product(id, tags, { kind: 'directory', how: 'stores', priceCents: null, lowCents: 600, highCents: 800, variants: [], shop: null })

// Two of the shopper's stores, one Near You shop with two items and one with
// one, two ships, and three we don't have: 10 lines.
const shopX = { id: 'shop-x', name: 'Walk Shop X', href: '/vendors/x', hours: null }
const shopY = { id: 'shop-y', name: 'Walk Shop Y', href: '/vendors/y', hours: null }
function tenRows(): ListRow[] {
  return [
    matched(0, directory('a1', [atStore(STORE_A, { stockistId: 'st-a1', reportedAt: null })])),
    matched(1, directory('b1', [atStore(STORE_B)])),
    matched(2, product('n1', [near(2.4)], { how: 'pickup', shop: shopY })),
    matched(3, product('n2', [near(1.2, 33.7, -84.3)], { how: 'pickup', shop: shopX })),
    matched(4, product('n3', [near(1.2, 33.7, -84.3)], { how: 'pickup', shop: shopX })),
    matched(5, product('s1', [ships])),
    matched(6, product('s2', [ships])),
    none(7),
    none(8),
    none(9),
  ]
}
const tenGrouped = () => groupRows(tenRows(), {}, new Set(), [STORE_A, STORE_B])

describe('the summary line', () => {
  it('reads found of total, stops near you, then can ship', () => {
    expect(summaryLine(tenGrouped())).toBe('7 of 10 Found · 4 Stops Near You · 2 Can Ship to You')
  })

  it('stops count stores and shops, not items', () => {
    const g = tenGrouped()
    expect(stopCount(g)).toBe(4)
    expect(g.near).toHaveLength(3)
  })

  it('drops a part at 0 and says Stop for one', () => {
    const g = groupRows([matched(0, directory('a1', [atStore(STORE_A)])), none(1)], {}, new Set(), [STORE_A])
    expect(summaryLine(g)).toBe('1 of 2 Found · 1 Stop Near You')
    const shipsOnly = groupRows([matched(0, product('s1', [ships]))], {}, new Set(), [])
    expect(summaryLine(shipsOnly)).toBe('1 of 1 Found · 1 Can Ship to You')
  })

  it('keeps the found part when nothing is found', () => {
    expect(summaryLine(groupRows([none(0), none(1)], {}, new Set(), []))).toBe('0 of 2 Found')
  })

  it('leaves removed lines out of the total', () => {
    expect(summaryLine(groupRows(tenRows(), {}, new Set([7, 8, 9]), [STORE_A, STORE_B]))).toBe(
      '7 of 7 Found · 4 Stops Near You · 2 Can Ship to You'
    )
  })
})

describe('the group order', () => {
  it('is In Your Stores, Near You, Ships to You, We Don’t Have These Yet', () => {
    expect(LIST_GROUP_ORDER).toEqual(['stores', 'near', 'ships', 'open'])
    expect(LIST_GROUP_ORDER.map((g) => GROUP_COPY[g])).toEqual(['In Your Stores', 'Near You', 'Ships to You', 'We Don’t Have These Yet'])
  })

  it('the page renders the groups in that order', () => {
    const src = readFileSync(join(process.cwd(), 'components/marketplace/list/ShopMyList.tsx'), 'utf8')
    expect(src).toMatch(/LIST_GROUP_ORDER\.map/)
  })
})

describe('We Don’t Have These Yet collapses at 2', () => {
  it('shows 2, with the rest behind Show N More', () => {
    expect(OPEN_VISIBLE).toBe(2)
    expect(openShown([1, 2, 3, 4, 5], false)).toEqual({ shown: [1, 2], more: 3 })
    expect(OPEN_COPY.showMore(3)).toBe('Show 3 More')
  })

  it('shows them all once expanded, and never collapses 2 or fewer', () => {
    expect(openShown([1, 2, 3], true)).toEqual({ shown: [1, 2, 3], more: 0 })
    expect(openShown([1, 2], false)).toEqual({ shown: [1, 2], more: 0 })
    expect(openShown([], false)).toEqual({ shown: [], more: 0 })
  })
})

describe('Near You by shop', () => {
  it('one stop per shop, the shop with the most items first', () => {
    const stops = nearStops(tenGrouped().near)
    expect(stops.map((s) => s.shop.id)).toEqual(['shop-x', 'shop-y'])
    expect(stops[0]!.items.map((i) => i.product.id)).toEqual(['n2', 'n3'])
    expect(stops[0]!.miles).toBe(1.2)
    expect(stops[0]!.point).toEqual({ lat: 33.7, lng: -84.3 })
  })

  it('nearer first on a tie, then by name', () => {
    const items: PlacedItem[] = [
      { row: none(0), product: product('p', [near(3)], { shop: { ...shopY, name: 'B Shop' } }) },
      { row: none(1), product: product('q', [near(1)], { shop: { ...shopX, name: 'Z Shop' } }) },
    ]
    expect(nearStops(items).map((s) => s.shop.name)).toEqual(['Z Shop', 'B Shop'])
  })
})

describe('the map’s stores', () => {
  const mine: MyStore[] = [
    { id: STORE_A, name: 'Walk Store A', banner: null, address: '1 Main St', city: 'Decatur', state: 'GA', lat: 33.77, lng: -84.29 },
    { id: STORE_B, name: 'Walk Store B', banner: null, address: '2 Oak St', city: 'Atlanta', state: 'GA', lat: null, lng: null },
  ]

  it('pins the shopper’s stores first, then the Near You shops', () => {
    const stores = listMapStores(tenGrouped(), mine)
    expect(stores.map((s) => s.id)).toEqual([STORE_A, STORE_B, 'shop:shop-x', 'shop:shop-y'])
    expect(stores.map((s) => s.picked)).toEqual([true, true, false, false])
  })

  it('carries the store’s address and the stockist’s dates; Near You items are pickup', () => {
    const [a, , x] = listMapStores(tenGrouped(), mine)
    expect(a).toMatchObject({ name: 'Walk Store A', street: '1 Main St', lat: 33.77, lng: -84.29 })
    expect(a!.items[0]).toMatchObject({ id: 'a1', brandUpdatedAt: '2026-12-10T00:00:00Z', reportedAt: null, priceText: listPriceText(directory('a1', [])) })
    expect(x).toMatchObject({ name: 'Walk Shop X', distanceMi: 1.2, lat: 33.7, lng: -84.3 })
    expect(x!.items.every((i) => i.pickup === true)).toBe(true)
  })

  it('offers Add only for a seller item with one in-stock variant', () => {
    const [, , x] = listMapStores(tenGrouped(), mine)
    expect(x!.items[0]!.variantId).toBe('n2-v1')
    const [a] = listMapStores(tenGrouped(), mine)
    expect(a!.items[0]!.variantId).toBeNull()
  })

  it('leaves out a store the shopper no longer has, and ships and open rows', () => {
    const stores = listMapStores(tenGrouped(), [mine[0]!])
    expect(stores.map((s) => s.id)).toEqual([STORE_A, 'shop:shop-x', 'shop:shop-y'])
  })
})

describe('In Your Stores tags carry the stockist row', () => {
  const base: CatalogItem = {
    product: { ...directory('mug', []), tags: undefined } as unknown as Omit<ListProduct, 'tags'>,
    nameWords: wordSet('mug'),
    otherWords: wordSet(null),
    stockists: new Map([[STORE_A, '2026-12-01T00:00:00Z']]),
    pickupPoint: null,
    pickup: false,
  }
  const ctx = { storeIds: new Set([STORE_A]), point: null }

  it('adds the row id and report date when the row is known', () => {
    const tags = tagsFor({ ...base, stockistRows: new Map([[STORE_A, { id: 'row-1', reportedAt: '2026-12-15T00:00:00Z' }]]) }, ctx)
    expect(tags[0]).toEqual({
      kind: 'in_your_stores',
      storeId: STORE_A,
      brandUpdatedAt: '2026-12-01T00:00:00Z',
      stockistId: 'row-1',
      reportedAt: '2026-12-15T00:00:00Z',
    })
  })

  it('keeps the 218 shape without it', () => {
    expect(tagsFor(base, ctx)[0]).toEqual({ kind: 'in_your_stores', storeId: STORE_A, brandUpdatedAt: '2026-12-01T00:00:00Z' })
  })
})

describe('Back keeps the same results', () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const kept = (): KeptResults => ({
    lines: ['line 0', 'line 1'],
    checked: ['line 0', 'line 1', 'line 2'],
    stores: [STORE_A],
    rows: tenRows().slice(0, 3),
    picks: { 1: 0 },
    removed: [2],
    skipped: [],
    variantPicks: { s1: 's1-v1' },
    reported: { 'st-a1': '2026-12-19T10:00:00Z' },
  })

  it('round-trips for exactly the same lines', () => {
    writeListResults(kept(), 1_000)
    expect(readListResults(['line 0', 'line 1'], 2_000)).toEqual(kept())
  })

  it('misses for other lines, an old check or a broken entry', () => {
    writeListResults(kept(), 1_000)
    expect(readListResults(['line 0'], 2_000)).toBeNull()
    expect(readListResults(['line 1', 'line 0'], 2_000)).toBeNull()
    expect(readListResults(['line 0', 'line 1'], 1_000 + LIST_RESULTS_TTL_MS + 1)).toBeNull()
    store.set(LIST_RESULTS_KEY, '{not json')
    expect(readListResults(['line 0', 'line 1'], 2_000)).toBeNull()
  })

  it('never keeps an empty check', () => {
    writeListResults({ ...kept(), rows: [] }, 1_000)
    expect(readListResults(['line 0', 'line 1'], 2_000)).toBeNull()
  })

  it('stays quiet with no storage', () => {
    vi.stubGlobal('window', {
      get sessionStorage(): Storage {
        throw new Error('blocked')
      },
    })
    expect(() => writeListResults(kept())).not.toThrow()
    expect(readListResults(['line 0', 'line 1'])).toBeNull()
  })
})

describe('the page', () => {
  const src = readFileSync(join(process.cwd(), 'components/marketplace/list/ShopMyList.tsx'), 'utf8')

  it('shows the 406 map with list stores, after Near You on a phone and sticky on desktop', () => {
    expect(src).toMatch(/listMapStores\(grouped, myStores\.stores\)/)
    expect(src).toMatch(/<ProductMap/)
    expect(src).toMatch(/g === 'near' && !twoCol && map/)
    expect(src).toMatch(/sticky top-24/)
  })

  it('reports a stockist the 405 way, and only on the shopper’s tap', () => {
    expect(src).toMatch(/\/api\/marketplace\/stockists\/\$\{encodeURIComponent\(stockistId\)\}\/report/)
    expect(src).toMatch(/res\.status === 429/)
    expect(src).not.toMatch(/useEffect\([^)]*report\(/)
  })

  it('keeps and restores the check for Back, and opens a saved list by its link', () => {
    expect(src).toMatch(/writeListResults\(/)
    expect(src).toMatch(/readListResults\(lines\)/)
    expect(src).toMatch(/get\('saved'\)/)
    const lists = readFileSync(join(process.cwd(), 'components/account/lists/SavedLists.tsx'), 'utf8')
    expect(lists).toMatch(/\/marketplace\/list\?saved=\$\{list\.id\}/)
  })

  it('the open rows use the amber Suggest a Brand and Remove from List', () => {
    expect(src).toMatch(/<SuggestBrandButton department=\{null\} departmentLabel=\{null\} tone="amber" \/>/)
    expect(src).toMatch(/className=\{amberBtn\} onClick=\{onRemove\}/)
  })

  it('uses the 407 wording', () => {
    expect(ITEM_COPY.addAll(4)).toBe('Add 4 to Cart')
    expect(ITEM_COPY.notThere).toBe('Tell Us It’s Not There')
    expect(OPEN_COPY.noMatchNote).toBe('Cue shows items from our listings.')
  })
})
