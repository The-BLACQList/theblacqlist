// Ticket 225: the cart. The pure parts: shipping maths per shop, what
// happens to lines that can't be bought (dropped or lowered, with notices),
// the sign-in merge (no duplicates, never above stock), the signed-out
// browser cart, and every cart route and page 404ing while the Shop is not
// selling. The tables and RLS are in tests/migrations/cart.test.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: () => '203.0.113.9',
}))

import {
  addToLine,
  buildCartView,
  formatCartCents,
  lineCap,
  mergeLines,
  normalizeLines,
  unsellableReason,
} from '@/lib/marketplace/cart/build'
import { LOCAL_CART_KEY, MAX_CART_LINES, MAX_LINE_QUANTITY } from '@/lib/marketplace/cart/constants'
import { localCartCount, readLocalCart, setLocalLine, writeLocalCart } from '@/lib/marketplace/cart/localCart'
import { shopShipping, type ShippingProfileRate } from '@/lib/marketplace/cart/shipping'
import type { CartCatalog, CatalogVariant, StoredLine } from '@/lib/marketplace/cart/types'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const STANDARD: ShippingProfileRate = {
  id: 'p-standard',
  base_cents: 600,
  additional_item_cents: 150,
  free_over_cents: null,
  processing_days_min: 1,
  processing_days_max: 3,
}
const FREE_OVER_50: ShippingProfileRate = {
  id: 'p-free',
  base_cents: 800,
  additional_item_cents: 200,
  free_over_cents: 5000,
  processing_days_min: 2,
  processing_days_max: 5,
}
const PROFILES = new Map([STANDARD, FREE_OVER_50].map((p) => [p.id, p]))

const physical = (quantity: number, unit: number, profile = STANDARD.id) => ({
  productKind: 'physical' as const,
  shippingProfileId: profile,
  quantity,
  lineCents: unit * quantity,
})
const digital = (quantity: number, unit: number) => ({
  productKind: 'digital' as const,
  shippingProfileId: null,
  quantity,
  lineCents: unit * quantity,
})

describe('shopShipping', () => {
  it('1 item pays the base rate', () => {
    const s = shopShipping([physical(1, 2000)], PROFILES)
    expect(s.shippingCents).toBe(600)
    expect(s.freeApplied).toBe(false)
    expect(s.digitalOnly).toBe(false)
    expect(s.shipsIn).toEqual({ min: 1, max: 3 })
  })

  it('3 items pay the base rate plus the extra-item charge for each after the first', () => {
    expect(shopShipping([physical(3, 1000)], PROFILES).shippingCents).toBe(600 + 150 * 2)
    // Units on one profile count together across lines.
    expect(shopShipping([physical(1, 1000), physical(2, 500)], PROFILES).shippingCents).toBe(600 + 150 * 2)
  })

  it('ships free at or over the threshold, and says what the threshold is under it', () => {
    const over = shopShipping([physical(2, 2500, FREE_OVER_50.id)], PROFILES)
    expect(over).toMatchObject({ shippingCents: 0, freeApplied: true, freeOverCents: 5000 })

    const under = shopShipping([physical(1, 4999, FREE_OVER_50.id)], PROFILES)
    expect(under).toMatchObject({ shippingCents: 800, freeApplied: false, freeOverCents: 5000 })
  })

  it('digital items add nothing, and do not count toward free shipping', () => {
    const mixed = shopShipping([physical(1, 1000), digital(3, 1500)], PROFILES)
    expect(mixed.shippingCents).toBe(600)
    expect(mixed.digitalOnly).toBe(false)

    const towardFree = shopShipping([physical(1, 1000, FREE_OVER_50.id), digital(1, 9000)], PROFILES)
    expect(towardFree).toMatchObject({ shippingCents: 800, freeApplied: false })

    const onlyDigital = shopShipping([digital(2, 1500)], PROFILES)
    expect(onlyDigital).toEqual({
      shippingCents: 0,
      freeOverCents: null,
      freeApplied: false,
      shipsIn: null,
      digitalOnly: true,
    })
  })

  it('two profiles in one shop each charge, and ships-in spans both', () => {
    const s = shopShipping([physical(1, 1000), physical(1, 1000, FREE_OVER_50.id)], PROFILES)
    expect(s.shippingCents).toBe(600 + 800)
    expect(s.shipsIn).toEqual({ min: 1, max: 5 })
  })
})

// A catalog built by hand: shop A sells v1 (stock 3) and v2 (unlimited,
// digital); shop B sells v3 (stock 10, free over $50).
function variant(over: Partial<CatalogVariant> & { variantId: string }): CatalogVariant {
  return {
    productId: 'prod',
    listingId: 'shop-a',
    productName: 'Shea Butter',
    productSlug: 'shea-butter',
    optionsLabel: null,
    itemName: 'Shea Butter',
    priceCents: 1000,
    image: null,
    productKind: 'physical',
    shippingProfileId: STANDARD.id,
    available: null,
    isActive: true,
    productPurchasable: true,
    ...over,
  }
}

function catalog(variants: CatalogVariant[]): CartCatalog {
  return {
    variants: new Map(variants.map((v) => [v.variantId, v])),
    shops: new Map([
      ['shop-a', { listingId: 'shop-a', name: 'Shop A', slug: 'shop-a', place: 'Atlanta, GA', returnsLabel: '30-day returns' }],
      ['shop-b', { listingId: 'shop-b', name: 'Shop B', slug: 'shop-b', place: null, returnsLabel: null }],
    ]),
    profiles: PROFILES,
  }
}

const V1 = variant({ variantId: id(1), itemName: 'Shea Butter, 8 oz', available: 3 })
const V2 = variant({ variantId: id(2), itemName: 'Recipe Book', productKind: 'digital', shippingProfileId: null, priceCents: 1500 })
const V3 = variant({ variantId: id(3), listingId: 'shop-b', itemName: 'Candle', available: 10, priceCents: 3000, shippingProfileId: FREE_OVER_50.id })
const CATALOG = catalog([V1, V2, V3])

const line = (variantId: string, quantity: number, savedForLater = false): StoredLine => ({
  variantId,
  quantity,
  savedForLater,
})

describe('unsellableReason and lineCap', () => {
  it('names why a variant cannot be bought', () => {
    expect(unsellableReason(V1)).toBeNull()
    expect(unsellableReason(undefined)).toBe('unavailable')
    expect(unsellableReason({ ...V1, available: 0 })).toBe('sold_out')
    expect(unsellableReason({ ...V1, isActive: false })).toBe('unavailable')
    expect(unsellableReason({ ...V1, priceCents: null })).toBe('unavailable')
    expect(unsellableReason({ ...V1, productPurchasable: false })).toBe('unavailable')
  })

  it('caps a line at stock, and at 20', () => {
    expect(lineCap(V1)).toBe(3)
    expect(lineCap(V2)).toBe(MAX_LINE_QUANTITY)
    expect(lineCap({ ...V3, available: 99 })).toBe(MAX_LINE_QUANTITY)
  })
})

describe('normalizeLines', () => {
  it('two lines for one variant become one, still capped at stock (sweep)', () => {
    const out = normalizeLines([line(id(1), 2), line(id(3), 1), line(id(1), 2), line(id(1), 1, true)], CATALOG)
    expect(out.lines).toEqual([line(id(1), 3), line(id(3), 1), line(id(1), 1, true)])
    expect(out.lowered).toEqual([{ variantId: id(1), quantity: 3 }])
  })

  it('a variant set to 0 is dropped on the next read, with a notice', () => {
    const cat = catalog([{ ...V1, available: 0 }, V2, V3])
    const out = normalizeLines([line(id(1), 2), line(id(3), 1)], cat)
    expect(out.lines).toEqual([line(id(3), 1)])
    expect(out.removed).toEqual([{ variantId: id(1), reason: 'sold_out' }])
    expect(out.notices).toEqual(['Shea Butter, 8 oz sold out and was removed.'])
  })

  it('a line above stock is lowered to stock, with "{item} now has {n} left"', () => {
    const out = normalizeLines([line(id(1), 5)], CATALOG)
    expect(out.lines).toEqual([line(id(1), 3)])
    expect(out.lowered).toEqual([{ variantId: id(1), quantity: 3 }])
    expect(out.notices).toEqual(['Shea Butter, 8 oz now has 3 left.'])
  })

  it('an item taken down is removed with its own notice; a deleted variant goes quietly as "An item"', () => {
    const cat = catalog([{ ...V1, productPurchasable: false }, V2, V3])
    const out = normalizeLines([line(id(1), 1), line(id(9), 1)], cat)
    expect(out.lines).toEqual([])
    expect(out.notices).toEqual([
      'Shea Butter, 8 oz is no longer available and was removed.',
      'An item is no longer available and was removed.',
    ])
  })

  it('a saved line that cannot be bought stays saved, with no notice', () => {
    const cat = catalog([{ ...V1, available: 0 }, V2, V3])
    const out = normalizeLines([line(id(1), 2, true)], cat)
    expect(out.lines).toEqual([line(id(1), 2, true)])
    expect(out.notices).toEqual([])
  })

  it('leaves good lines alone', () => {
    const lines = [line(id(1), 3), line(id(2), 20), line(id(3), 1)]
    expect(normalizeLines(lines, CATALOG)).toEqual({ lines, removed: [], lowered: [], notices: [] })
  })
})

describe('addToLine', () => {
  it('adds, and caps at stock with lowered set', () => {
    expect(addToLine(V1, 0, 2, 0)).toEqual({ ok: true, quantity: 2, lowered: false })
    expect(addToLine(V1, 2, 2, 1)).toEqual({ ok: true, quantity: 3, lowered: true })
    expect(addToLine(V2, 19, 5, 1)).toEqual({ ok: true, quantity: 20, lowered: true })
  })

  it('refuses sold out, unavailable, and a 51st line', () => {
    expect(addToLine({ ...V1, available: 0 }, 0, 1, 0)).toEqual({ ok: false, reason: 'sold_out' })
    expect(addToLine(undefined, 0, 1, 0)).toEqual({ ok: false, reason: 'unavailable' })
    expect(addToLine(V1, 0, 1, MAX_CART_LINES)).toEqual({ ok: false, reason: 'line_cap' })
    // A line already in a full cart can still grow.
    expect(addToLine(V1, 1, 1, MAX_CART_LINES)).toEqual({ ok: true, quantity: 2, lowered: false })
  })
})

describe('mergeLines', () => {
  it('never duplicates a line: the larger quantity wins', () => {
    const writes = mergeLines([line(id(3), 2)], [line(id(3), 4)], CATALOG)
    expect(writes).toEqual([line(id(3), 4)])
    expect(mergeLines([line(id(3), 4)], [line(id(3), 2)], CATALOG)).toEqual([])
  })

  it('dedupes the browser copy too, keeping the larger', () => {
    expect(mergeLines([], [line(id(3), 1), line(id(3), 6), line(id(3), 2)], CATALOG)).toEqual([line(id(3), 6)])
  })

  it('never goes above stock', () => {
    expect(mergeLines([line(id(1), 1)], [line(id(1), 8)], CATALOG)).toEqual([line(id(1), 3)])
    expect(mergeLines([], [line(id(1), 8)], CATALOG)).toEqual([line(id(1), 3)])
  })

  it('skips what cannot be bought, and keeps the saved flag on new lines', () => {
    const cat = catalog([{ ...V1, available: 0 }, V2, V3])
    expect(mergeLines([], [line(id(1), 1), line(id(9), 1), line(id(2), 1, true)], cat)).toEqual([
      line(id(2), 1, true),
    ])
  })

  it('stops new lines at 50', () => {
    const many = Array.from({ length: MAX_CART_LINES }, (_, i) => variant({ variantId: id(100 + i) }))
    const cat = catalog([...many, V3])
    const db = many.map((v) => line(v.variantId, 1))
    expect(mergeLines(db, [line(id(3), 1)], cat)).toEqual([])
    expect(mergeLines(db.slice(1), [line(id(3), 1), line(id(100), 1)], cat)).toEqual([line(id(3), 1)])
  })
})

describe('buildCartView', () => {
  it('groups lines by shop with shipping per shop, and keeps saved lines apart', () => {
    const view = buildCartView(
      [line(id(1), 2), line(id(2), 1), line(id(3), 2), line(id(1), 1, true)],
      CATALOG,
      ['note']
    )
    expect(view.shops.map((s) => s.name)).toEqual(['Shop A', 'Shop B'])

    const [a, b] = [view.shops[0]!, view.shops[1]!]
    expect(a).toMatchObject({ units: 3, subtotalCents: 2000 + 1500, shippingCents: 600 + 150, digitalOnly: false })
    expect(a.lines[0]).toMatchObject({ unitCents: 1000, lineCents: 2000, maxQuantity: 3, left: 3, available: true })
    expect(b).toMatchObject({ units: 2, subtotalCents: 6000, shippingCents: 0, freeApplied: true, freeOverCents: 5000 })

    expect(view.saved.map((l) => l.variantId)).toEqual([id(1)])
    expect(view.itemCount).toBe(5)
    expect(view.subtotalCents).toBe(9500)
    expect(view.shippingCents).toBe(750)
    expect(view.totalCents).toBe(10250)
    expect(view.notices).toEqual(['note'])
  })

  it('a digital-only shop ships at $0', () => {
    const view = buildCartView([line(id(2), 2)], CATALOG)
    expect(view.shops[0]).toMatchObject({ digitalOnly: true, shippingCents: 0, shipsIn: null })
  })

  it('formats cents as dollars', () => {
    expect(formatCartCents(600)).toBe('$6.00')
    expect(formatCartCents(123456)).toBe('$1,234.56')
  })
})

describe('the signed-out browser cart', () => {
  let store: Map<string, string>
  const events: CustomEvent[] = []

  beforeEach(() => {
    store = new Map()
    events.length = 0
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      dispatchEvent: (e: CustomEvent) => events.push(e),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('keeps ids, quantities and the saved flag, and nothing else', () => {
    setLocalLine(id(1), 2)
    setLocalLine(id(2), 1, true)
    setLocalLine(id(1), 3)
    expect(JSON.parse(store.get(LOCAL_CART_KEY)!)).toEqual({
      lines: [line(id(1), 3), line(id(2), 1, true)],
    })
    expect(localCartCount()).toBe(3)
    expect(events.at(-1)?.detail).toEqual({ count: 3 })
  })

  it('cleans what it reads: bad ids, duplicates, zero, above 20, past 50 lines', () => {
    const lines = [
      { variantId: 'not-a-uuid', quantity: 1 },
      { variantId: id(1), quantity: 99 },
      { variantId: id(1), quantity: 2 },
      { variantId: id(2), quantity: 0 },
      { variantId: id(3), quantity: 1.7, name: 'kept out' },
      ...Array.from({ length: 60 }, (_, i) => ({ variantId: id(100 + i), quantity: 1 })),
    ]
    store.set(LOCAL_CART_KEY, JSON.stringify({ lines }))
    const read = readLocalCart()
    expect(read[0]).toEqual(line(id(1), 20))
    expect(read[1]).toEqual(line(id(3), 1))
    expect(read).toHaveLength(MAX_CART_LINES)
    store.set(LOCAL_CART_KEY, '{oops')
    expect(readLocalCart()).toEqual([])
  })

  it('an empty cart removes the key', () => {
    setLocalLine(id(1), 1)
    writeLocalCart([])
    expect(store.has(LOCAL_CART_KEY)).toBe(false)
    expect(events.at(-1)?.detail).toEqual({ count: 0 })
  })
})

describe('with FEATURE_CART unset, the cart is not there', () => {
  beforeEach(() => {
    vi.stubEnv('FEATURE_CART', '')
    vi.stubEnv('FEATURE_MARKETPLACE_OPEN', 'true')
  })
  afterEach(() => vi.unstubAllEnvs())

  const body = (method: string) =>
    new Request('http://localhost/api/cart', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify({ variantId: id(1), quantity: 1, lines: [] }),
    })

  it('every cart route 404s', async () => {
    const cart = await import('@/app/api/cart/route')
    const items = await import('@/app/api/cart/items/route')
    const quote = await import('@/app/api/cart/quote/route')
    const merge = await import('@/app/api/cart/merge/route')
    const calls = [
      cart.GET(body('GET')),
      items.POST(body('POST')),
      items.PATCH(body('PATCH')),
      items.DELETE(body('DELETE')),
      quote.POST(body('POST')),
      merge.POST(body('POST')),
    ]
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found.', code: 'NOT_FOUND' })
    }
  })

  it('the /cart page 404s', async () => {
    const page = await import('@/app/(public)/cart/page')
    await expect(page.default()).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/)
  })

  it('the header and policies show the cart only while the Shop is selling', () => {
    const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8')
    expect(read('components/nav/public-header.tsx')).toMatch(/const shopSelling = isShopSelling\(\)/)
    expect(read('components/nav/public-header.tsx')).toMatch(/shopSelling && /)
    expect(read('app/(public)/privacy/PrivacyPolicy.tsx')).toMatch(/\{shopCart && \(/)
    expect(read('app/(public)/cookies/CookiePolicy.tsx')).toMatch(/\{shopCart && \(/)
  })
})
