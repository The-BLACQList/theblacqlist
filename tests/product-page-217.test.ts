// Ticket 217: the product page. The Where to Buy tabs and keys, the store rows
// and distances, the variant pickers, the buy box lines, the gallery's AI
// photo rule, the list line, the click count for a directory product, the
// store suggestion form, the route's gating and the copy rules.

import fs from 'node:fs'
import path from 'node:path'

import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

const tracked = vi.hoisted(() => [] as Array<Record<string, unknown>>)

vi.mock('@/lib/analytics/server', () => ({
  trackServerEvent: async (e: Record<string, unknown>) => {
    tracked.push(e)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
  createServiceClient: () => ({}),
}))

import { listLine } from '@/components/marketplace/product/AddToListButton'
import * as COPY from '@/components/marketplace/product/copy'
import { storeSuggestionBody, storeSuggestionSchema } from '@/lib/marketplace/brandSuggestion'
import { galleryRows } from '@/lib/marketplace/productPage'
import {
  askToCarryNote,
  buildStoreRows,
  canMeasure,
  defaultTab,
  digitalLine,
  findVariant,
  firstSelection,
  fromPrice,
  leftLine,
  nextTab,
  pick,
  pickerGroups,
  quantityCap,
  rangeText,
  returnsLine,
  shippingPriceLine,
  shipsInLine,
  stockistMeta,
  storeLine,
  tabLabel,
  type BuyVariant,
  type PagePlace,
  type PageStockist,
  type PickedPlace,
} from '@/lib/marketplace/productPageShared'

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8')

// Atlanta points: Ponce City Market, Edgewood, and Athens (about 60 mi away).
const PONCE = { lat: 33.7726, lng: -84.3656 }
const EDGEWOOD = { lat: 33.7559, lng: -84.3496 }
const ATHENS = { lat: 33.9519, lng: -83.3576 }

function place(id: string, at: { lat: number; lng: number } | null, street: string | null = null): PagePlace {
  return { id, name: `Store ${id}`, street, city: 'Atlanta', state: 'GA', zip: null, lat: at?.lat ?? null, lng: at?.lng ?? null }
}
function stockist(id: string, at: { lat: number; lng: number } | null): PageStockist {
  return { stockistId: `s-${id}`, store: place(id, at), brandUpdatedAt: '2026-12-01T12:00:00Z', reportedAt: null }
}
function picked(id: string, at: { lat: number; lng: number } | null): PickedPlace {
  return { id, name: `Store ${id}`, address: null, city: 'Atlanta', state: 'GA', lat: at?.lat ?? null, lng: at?.lng ?? null }
}

describe('Where to Buy tabs', () => {
  it('names each tab with its count, short on a phone', () => {
    expect(tabLabel('yours', 2)).toBe('Your Stores · 2')
    expect(tabLabel('nearby', 3)).toBe('Other Stores Near You · 3')
    expect(tabLabel('nearby', 3, true)).toBe('Nearby · 3')
    expect(tabLabel('online', 0, true)).toBe('Online · 0')
  })

  it('opens a seller item on Online, or Nearby when it is pickup at the shop', () => {
    expect(defaultTab('seller', true)).toBe('online')
    expect(defaultTab('seller', false, false)).toBe('nearby')
  })

  it('opens a directory item on Your Stores when stores are picked, else Online', () => {
    expect(defaultTab('directory', true)).toBe('yours')
    expect(defaultTab('directory', false)).toBe('online')
  })

  it('moves with the arrow keys, Home and End, wrapping at the ends', () => {
    expect(nextTab('yours', 'ArrowRight')).toBe('nearby')
    expect(nextTab('online', 'ArrowRight')).toBe('yours')
    expect(nextTab('yours', 'ArrowLeft')).toBe('online')
    expect(nextTab('nearby', 'Home')).toBe('yours')
    expect(nextTab('nearby', 'End')).toBe('online')
    expect(nextTab('nearby', 'Enter')).toBeNull()
  })
})

describe('store rows', () => {
  const stockists = [stockist('a', PONCE), stockist('b', EDGEWOOD), stockist('c', ATHENS), stockist('d', null)]

  it('lists picked stores that carry it first, then the picks that do not', () => {
    const { yours } = buildStoreRows({
      stockists,
      picks: [picked('x', PONCE), picked('a', PONCE)],
      origin: { kind: 'none' },
    })
    expect(yours.map((r) => r.kind)).toEqual(['listed', 'missing'])
    expect(yours[0]).toMatchObject({ kind: 'listed', stockist: { stockistId: 's-a' }, distance: null })
    expect(yours[1]).toMatchObject({ kind: 'missing', pick: { id: 'x' } })
  })

  it('measures Nearby from the nearest picked store, within 25 miles, nearest first', () => {
    const { nearby } = buildStoreRows({ stockists, picks: [picked('x', PONCE)], origin: { kind: 'none' } })
    expect(nearby.map((r) => r.place.id)).toEqual(['a', 'b'])
    expect(nearby[1]!.distance).toMatchObject({ from: 'Store x' })
    expect(nearby[1]!.distance!.miles).toBeGreaterThan(0.5)
    expect(nearby[1]!.distance!.miles).toBeLessThan(2)
  })

  it('measures from the shopper once they share a location, and leaves picked stores out of Nearby', () => {
    const { yours, nearby } = buildStoreRows({
      stockists,
      picks: [picked('a', PONCE)],
      origin: { kind: 'you', point: EDGEWOOD },
    })
    expect(yours[0]).toMatchObject({ kind: 'listed', distance: { from: null } })
    expect(nearby.map((r) => r.place.id)).toEqual(['b'])
    expect(nearby[0]!.distance).toMatchObject({ from: null })
  })

  it('always shows the shop for pickup, first', () => {
    const shop = place('shop', ATHENS)
    const { nearby } = buildStoreRows({ stockists: [], picks: [], origin: { kind: 'none' }, pickup: shop })
    expect(nearby).toEqual([{ kind: 'pickup', place: shop, stockist: null, distance: null }])
  })

  it('can measure with a location or a picked store that has a point', () => {
    expect(canMeasure({ kind: 'none' }, [])).toBe(false)
    expect(canMeasure({ kind: 'none' }, [picked('x', null)])).toBe(false)
    expect(canMeasure({ kind: 'none' }, [picked('x', PONCE)])).toBe(true)
    expect(canMeasure({ kind: 'you', point: PONCE }, [])).toBe(true)
  })

  it('words a row plainly', () => {
    expect(storeLine({ name: 'Kroger', street: '725 Ponce De Leon Ave NE' })).toBe('Kroger · 725 Ponce De Leon Ave NE')
    expect(storeLine({ name: 'Kroger', street: null })).toBe('Kroger')
    expect(stockistMeta(stockist('a', PONCE), null)).toBe('Reported by the brand · updated Dec 1, 2026')
    expect(stockistMeta(stockist('a', PONCE), { miles: 2.1, from: 'Kroger' })).toMatch(/^2\.1 mi from Kroger · Reported/)
  })

  it('writes the ask-to-carry note with the product link', () => {
    const note = askToCarryNote({ store: 'Kroger', product: 'Hot Sauce', brand: 'Auntie Jo', url: 'https://x.test/p' })
    expect(note).toContain('Hot Sauce by Auntie Jo')
    expect(note).toContain('https://x.test/p')
    expect(note).toContain('The BLACQList')
  })
})

describe('prices and buy box lines', () => {
  it('shows the brand range, or About when both ends match', () => {
    expect(rangeText(500, 725)).toBe('$5 to $7.25')
    expect(rangeText(800, 800)).toBe('About $8')
  })

  it('shows From when in-stock variants differ in price', () => {
    const v = (priceCents: number, available: number | null) => ({ priceCents, available })
    expect(fromPrice([v(1600, 3), v(2000, null)])).toBe('From $16.00')
    expect(fromPrice([v(1600, 3), v(2000, 0)])).toBe('$16.00')
    expect(fromPrice([v(1600, 0)])).toBeNull()
  })

  it('writes the shipping and returns lines', () => {
    expect(shipsInLine(3, 5)).toBe('Ships in 3 to 5 business days')
    expect(shipsInLine(1, 1)).toBe('Ships in 1 business day')
    expect(shippingPriceLine({ base_cents: 0, free_over_cents: null })).toBe('Free shipping')
    expect(shippingPriceLine({ base_cents: 500, free_over_cents: 5000 })).toBe('Shipping $5.00 · Free shipping over $50')
    expect(returnsLine('30_days')).toBe('Returns: Within 30 Days')
    expect(returnsLine(null)).toBeNull()
    expect(digitalLine(['pdf', 'PDF', 'zip'])).toBe('Digital download · PDF, ZIP')
    expect(digitalLine([])).toBe('Digital download')
  })

  it('caps the stepper at stock and the line cap', () => {
    expect(quantityCap({ available: null }, 20)).toBe(20)
    expect(quantityCap({ available: 3 }, 20)).toBe(3)
    expect(quantityCap({ available: 0 }, 20)).toBe(0)
    expect(leftLine({ available: 3 }, 1, 5)).toBe('3 left')
    expect(leftLine({ available: 9 }, 1, 5)).toBeNull()
    expect(leftLine({ available: 9 }, 9, 5)).toBe('9 left')
    expect(leftLine({ available: null }, 1, 5)).toBeNull()
  })
})

describe('variant pickers', () => {
  const v = (id: string, option1: string, option2: string, available: number | null): BuyVariant => ({
    id,
    option1,
    option2,
    label: `${option1} / ${option2}`,
    priceCents: 2000,
    available,
  })
  const variants = [v('1', 'Black', 'S', 0), v('2', 'Black', 'M', 2), v('3', 'Gold', 'S', 0), v('4', 'Gold', 'M', 0)]

  it('marks a first value Sold Out when none of its variants are in stock', () => {
    const groups = pickerGroups(variants, { option1: 'Color', option2: 'Size' }, { option1: 'Black', option2: 'M' })
    expect(groups[0]).toEqual({
      name: 'Color',
      values: [
        { value: 'Black', soldOut: false },
        { value: 'Gold', soldOut: true },
      ],
    })
    expect(groups[1]!.values).toEqual([
      { value: 'S', soldOut: true },
      { value: 'M', soldOut: false },
    ])
  })

  it('starts on the first variant in stock', () => {
    expect(firstSelection(variants)).toEqual({ option1: 'Black', option2: 'M' })
    expect(findVariant(variants, { option1: 'Black', option2: 'M' })?.id).toBe('2')
  })

  it('moves the other option to one in stock rather than land on a sold-out pair', () => {
    const more = [...variants, v('5', 'Gold', 'L', 4)]
    expect(pick(more, { option1: 'Black', option2: 'M' }, 0, 'Gold')).toEqual({ option1: 'Gold', option2: 'L' })
    expect(pick(more, { option1: 'Black', option2: 'S' }, 1, 'M')).toEqual({ option1: 'Black', option2: 'M' })
  })
})

describe('gallery', () => {
  const row = (kind: string, position: number, provenance: unknown, review_status = 'ok') => ({
    kind,
    position,
    provenance,
    review_status,
  })

  it('never shows an AI-made Main or Real photo on a physical item', () => {
    const rows = [
      row('real', 1, { kind: 'generated' }),
      row('main', 0, null),
      row('real', 2, { kind: 'edited' }),
      row('styled', 0, { kind: 'generated' }),
      row('real', 3, null, 'removed'),
    ]
    expect(galleryRows(rows, 'physical').map((r) => `${r.kind}${r.position}`)).toEqual(['main0', 'styled0'])
  })

  it('keeps every reviewed photo on a digital item', () => {
    const rows = [row('main', 0, { kind: 'generated' })]
    expect(galleryRows(rows, 'digital')).toHaveLength(1)
  })
})

describe('Add to My List', () => {
  it('adds the name and brand, once', () => {
    expect(listLine('Hot Sauce', 'Auntie Jo')).toBe('Hot Sauce by Auntie Jo')
    expect(listLine('Auntie Jo Hot Sauce', 'Auntie Jo')).toBe('Auntie Jo Hot Sauce')
  })
})

describe('POST /api/marketplace/cta-click for a directory product', () => {
  it('counts an Online tap with the product and store, no listing', async () => {
    tracked.length = 0
    const { POST } = await import('@/app/api/marketplace/cta-click/route')
    const res = await POST(
      new NextRequest('http://localhost/api/marketplace/cta-click', {
        method: 'POST',
        body: JSON.stringify({
          entity_type: 'product',
          entity_id: 'dp1',
          cta_type: 'online-store',
          destination_url: 'https://brand.example/sauce',
          store_id: 'st1',
        }),
      })
    )
    expect(res.status).toBe(200)
    expect(tracked).toEqual([
      expect.objectContaining({
        entity_type: 'product',
        entity_id: 'dp1',
        properties: expect.objectContaining({ listing_id: null, store_id: 'st1', cta_type: 'online-store' }),
      }),
    ])
  })

  it('still needs a listing for a listing or service', async () => {
    tracked.length = 0
    const { POST } = await import('@/app/api/marketplace/cta-click/route')
    const res = await POST(
      new NextRequest('http://localhost/api/marketplace/cta-click', {
        method: 'POST',
        body: JSON.stringify({ entity_type: 'service', entity_id: 's1', destination_url: 'https://x.example' }),
      })
    )
    expect(res.status).toBe(400)
    expect(tracked).toHaveLength(0)
  })

  it('adds no affiliate parameters to the outbound link', () => {
    const src = (read('components/marketplace/product/countClick.ts') + read('components/marketplace/product/ProductWhereToBuy.tsx'))
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n')
    expect(src).not.toMatch(/utm_|affiliate|[?&]ref=/i)
  })
})

describe('Suggest a Store', () => {
  it('needs a store and where it is, and trims the note', () => {
    const ok = storeSuggestionSchema.safeParse({ product_slug: 'hot-sauce', store_name: ' Kroger ', where: 'Edgewood', note: '' })
    expect(ok.success && ok.data).toEqual({ product_slug: 'hot-sauce', store_name: 'Kroger', where: 'Edgewood', note: null })
    expect(storeSuggestionSchema.safeParse({ product_slug: 'Bad Slug', store_name: 'Kroger', where: 'Edgewood' }).success).toBe(false)
    expect(storeSuggestionSchema.safeParse({ product_slug: 'hot-sauce', store_name: 'K', where: 'Edgewood' }).success).toBe(false)
  })

  it('writes a body the feedback inbox can read', () => {
    expect(storeSuggestionBody({ product_name: 'Hot Sauce', store_name: 'Kroger', where: 'Edgewood', note: 'Aisle 4' })).toBe(
      'Store suggestion\nProduct: Hot Sauce\nStore: Kroger\nWhere: Edgewood\nNote: Aisle 4'
    )
  })

  it('reads the product name from the database, never the form', () => {
    const src = read('lib/actions/marketplace/suggestStore.ts')
    expect(src).toContain("from('directory_products')")
    expect(src).not.toMatch(/formData\.get\(['"]product_name/)
  })
})

describe('the route', () => {
  const page = read('app/(public)/marketplace/products/[slug]/page.tsx')

  it('sits behind FEATURE_MARKETPLACE_OPEN and never 404s a sold-out item', () => {
    expect(page).toMatch(/if \(!isFeatureEnabled\('marketplaceOpen'\)\) notFound\(\)/)
    expect(page).toContain("product.kind === 'unavailable'")
    expect(page).toMatch(/robots: \{ index: false, follow: true \}/)
  })

  it('has no outbound Buy on a seller item', () => {
    const buy = read('components/marketplace/product/BuyBox.tsx')
    expect(buy).not.toMatch(/href=\{?['"`]https?:/)
    expect(buy).toContain('/api/cart/items')
  })

  it('shows a seller item only while it can be bought', () => {
    const loader = read('lib/marketplace/productPage.ts')
    expect(loader).toContain('isShopSelling()')
    expect(loader).toContain('PURCHASABLE_PRODUCTS_VIEW')
  })

  // 406 moved the map to components/marketplace/map and put it on phones too,
  // loaded only when it scrolls near the screen.
  it('loads the map lazily and never flies', () => {
    expect(read('components/marketplace/product/ProductWhereToBuy.tsx')).toContain('<ProductMap')
    expect(read('components/marketplace/map/ProductMap.tsx')).toContain('IntersectionObserver')
    expect(read('components/marketplace/map/ProductMapCanvas.tsx')).not.toMatch(/flyTo|easeTo/)
  })

  it('keeps client modules off the server-only stockists module', () => {
    for (const f of fs.readdirSync('components/marketplace/product')) {
      const src = read(`components/marketplace/product/${f}`)
      if (!src.startsWith("'use client'")) continue
      expect(src, f).not.toMatch(/from '@\/lib\/marketplace\/(stockists|productPage)'/)
    }
  })
})

describe('copy rules', () => {
  const strings: string[] = []
  for (const group of Object.values(COPY)) {
    for (const value of Object.values(group)) {
      strings.push(typeof value === 'function' ? (value as (...a: unknown[]) => string)('Kroger', 'Auntie Jo') : value)
    }
  }

  it('has no em dashes, parentheses or banned words', () => {
    for (const s of strings) {
      expect(s, s).not.toMatch(/—|\(|\)/)
      expect(s, s).not.toMatch(/\b(verified|confirmed|all|every|only|100%)\b/i)
      expect(s, s).not.toMatch(/black-owned/i)
    }
  })

  it('never shows a Black-owned badge on the page', () => {
    const src = read('app/(public)/marketplace/products/[slug]/page.tsx')
    expect(src).not.toMatch(/black-owned/i)
  })
})
