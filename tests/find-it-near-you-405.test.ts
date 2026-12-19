// Ticket 405: Find It Near You on the Shop home. The chip and row choices are
// pure (nearYouShared.ts); the section and the page are checked as source.

import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { FIND_NEAR } from '@/components/marketplace/home/copy'
import {
  NEAR_YOU_CHIPS,
  nearChips,
  nearRows,
  reportThanks,
  type NearProduct,
  type NearStockist,
  type NearYouData,
} from '@/lib/marketplace/nearYouShared'
import type { PickedPlace } from '@/lib/marketplace/productPageShared'

const code = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8')

// Atlanta-ish points: B is about 1.4 mi from A, C about 6 mi, FAR about 600 mi.
const POINTS = {
  a: { lat: 33.749, lng: -84.388 },
  b: { lat: 33.769, lng: -84.37 },
  c: { lat: 33.83, lng: -84.39 },
  far: { lat: 40.71, lng: -74.0 },
} as const

function product(id: string, over: Partial<NearProduct> = {}): NearProduct {
  return { id, kind: 'directory', href: `/marketplace/products/${id}`, name: `Item ${id}`, brand: `Brand ${id}`, photo: null, priceText: '$6', ships: null, ...over }
}

function stockist(id: string, productId: string, store: keyof typeof POINTS, over: Partial<NearStockist> = {}): NearStockist {
  return {
    stockistId: id,
    productId,
    brandUpdatedAt: '2026-12-01T00:00:00Z',
    reportedAt: null,
    store: { id: `store-${store}`, name: `Store ${store.toUpperCase()}`, street: '1 Main St', city: 'Atlanta', state: 'GA', zip: '30303', ...POINTS[store] },
    ...over,
  }
}

const pick = (store: keyof typeof POINTS): PickedPlace => ({
  id: `store-${store}`,
  name: `Store ${store.toUpperCase()}`,
  address: '1 Main St',
  city: 'Atlanta',
  state: 'GA',
  ...POINTS[store],
})

const DATA: NearYouData = {
  // Newest first.
  products: [product('far'), product('near'), product('mine'), product('both')],
  stockists: [
    stockist('s1', 'far', 'far'),
    stockist('s2', 'near', 'c'),
    stockist('s3', 'mine', 'a'),
    stockist('s4', 'both', 'b'),
    stockist('s5', 'both', 'a'),
    stockist('s6', 'both', 'far'),
  ],
}

describe('nearChips', () => {
  it('with no stores picked, shows the newest products anywhere', () => {
    const { mode, products } = nearChips(DATA, [])
    expect(mode).toBe('anywhere')
    expect(products.map((p) => p.id)).toEqual(['far', 'near', 'mine', 'both'])
  })

  it('with stores picked, puts products at them first, then nearest, and leaves out the far ones', () => {
    const { mode, products } = nearChips(DATA, [pick('a')])
    expect(mode).toBe('yours')
    // mine and both are at the picked store (newest order between them), near is ~6 mi away.
    expect(products.map((p) => p.id)).toEqual(['mine', 'both', 'near'])
  })

  it('is empty when nothing is within 25 miles of the shopper’s stores', () => {
    const data: NearYouData = { products: [product('far')], stockists: [stockist('s1', 'far', 'far')] }
    expect(nearChips(data, [pick('a')]).products).toEqual([])
  })

  it('caps the chips', () => {
    const many = Array.from({ length: 12 }, (_, i) => `p${i}`)
    const data: NearYouData = { products: many.map((id) => product(id)), stockists: many.map((id, i) => stockist(`s${i}`, id, 'a')) }
    expect(nearChips(data, []).products).toHaveLength(NEAR_YOU_CHIPS)
    expect(nearChips(data, [pick('a')]).products).toHaveLength(NEAR_YOU_CHIPS)
  })
})

describe('nearRows', () => {
  it('lists the shopper’s store first, marked picked, then nearer stores, and drops far ones', () => {
    const rows = nearRows(product('both'), DATA, [pick('a')])
    expect(rows.map((r) => [r.store.id, r.store.picked])).toEqual([
      ['store-a', true],
      ['store-b', false],
    ])
    expect(rows[0]!.store.distanceMi).toBeNull()
    expect(rows[1]!.store.distanceMi).toBeGreaterThan(1)
    expect(rows[1]!.store.distanceMi).toBeLessThan(2)
  })

  it('with no stores picked, shows every store for the product with no distance', () => {
    const rows = nearRows(product('both'), DATA, [])
    expect(rows).toHaveLength(3)
    expect(rows.every((r) => r.store.distanceMi === null && !r.store.picked)).toBe(true)
  })

  it('carries the product to the map sheet, with Add only for one variant', () => {
    const p = product('both', { kind: 'seller', ships: { priceText: '$9.00', shipsBy: 'Ships by Tue, Dec 22', variantId: 'v1' } })
    const [row] = nearRows(p, DATA, [pick('a')])
    expect(row!.store.items).toEqual([
      expect.objectContaining({ id: 'both', name: 'Item both', href: '/marketplace/products/both', variantId: 'v1', reportedAt: null }),
    ])
  })

  it('a row the shopper just reported reads as reported', () => {
    const [row] = nearRows(product('mine'), DATA, [pick('a')], { s3: '2026-12-19T15:00:00Z' })
    expect(row!.stockist.reportedAt).toBe('2026-12-19T15:00:00Z')
    expect(row!.store.items[0]!.reportedAt).toBe('2026-12-19T15:00:00Z')
  })
})

describe('Find It Near You copy and wiring', () => {
  it('thanks the shopper in the ticket’s words', () => {
    expect(reportThanks('Brand B')).toBe('Thanks. We’ll check with Brand B.')
  })

  it('says it plainly when there is nothing near', () => {
    expect(FIND_NEAR.emptyTitle).toBe('No Stock Lists Near You Yet.')
    expect(FIND_NEAR.chipsYours).toBe('Stocked Near You:')
  })

  it('never asks for the shopper’s location and never hides', () => {
    const src = code('components/marketplace/home/FindItNearYou.tsx')
    expect(src).not.toMatch(/geolocation/)
    expect(src).toContain('<SuggestStoreButton />')
    expect(src).toContain('<PickStoresButton')
    expect(src).not.toMatch(/return null/)
  })

  it('reads the rows on the server with the page and drops the old drawing', () => {
    const page = code('app/(public)/marketplace/(index)/page.tsx')
    expect(page).toContain('loadNearYou()')
    expect(page).toContain('<FindItNearYou data={nearYou} />')
    expect(fs.existsSync(path.join(process.cwd(), 'components/marketplace/home/ShopNearYou.tsx'))).toBe(false)
    const loader = code('lib/marketplace/nearYou.ts')
    expect(loader).toContain("import 'server-only'")
    expect(loader).toContain(".eq('stores.kind', 'physical')")
    expect(loader).toContain(".not('stores.lat', 'is', null)")
  })
})
