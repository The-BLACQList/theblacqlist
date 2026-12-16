import { describe, expect, it } from 'vitest'

import { MAIN_NAV_LINKS, SHOP_LINK, mainNavLinks } from '@/components/nav/nav-links'
import { SHOP_SEARCH_PLACEHOLDER } from '@/components/marketplace/home/ShopSearchBox'
import { MAX_SEARCH_WORDS, cleanQuery, searchWords, shopSearchHref } from '@/lib/marketplace/productSearchWords'
import { NEW_FOR_DAYS, cardPrice, isNewItem, sellerItem, wayLine } from '@/lib/marketplace/shopItem'

// Track 3, PR 3a: the one Shop card, product search and Shop in the header.

const NOW = new Date('2026-12-16T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString()

describe('isNewItem', () => {
  it('marks items up in the last two weeks', () => {
    expect(NEW_FOR_DAYS).toBe(14)
    expect(isNewItem(daysAgo(0), NOW)).toBe(true)
    expect(isNewItem(daysAgo(13.9), NOW)).toBe(true)
    expect(isNewItem(daysAgo(14), NOW)).toBe(false)
  })

  it('says no for a missing, unreadable or future date', () => {
    expect(isNewItem(null, NOW)).toBe(false)
    expect(isNewItem(undefined, NOW)).toBe(false)
    expect(isNewItem('soon', NOW)).toBe(false)
    expect(isNewItem(daysAgo(-1), NOW)).toBe(false)
  })
})

describe('cardPrice', () => {
  it('shows the price, and the compare-at price only above it', () => {
    expect(cardPrice({ how: { kind: 'ships', cents: 2200 } })).toEqual({ now: '$22.00', was: null })
    expect(cardPrice({ how: { kind: 'ships', cents: 2200 }, wasCents: 2800 })).toEqual({ now: '$22.00', was: '$28.00' })
    expect(cardPrice({ how: { kind: 'pickup', cents: 2200 }, wasCents: 2200 })).toEqual({ now: '$22.00', was: null })
    expect(cardPrice({ how: { kind: 'download', cents: 900 }, wasCents: 500 })).toEqual({ now: '$9.00', was: null })
  })

  it('shows a directory range, never one price or a sale', () => {
    expect(cardPrice({ how: { kind: 'stores', lowCents: 600, highCents: 800 }, wasCents: 1000 })).toEqual({
      now: '$6 to $8',
      was: null,
    })
    expect(cardPrice({ how: { kind: 'stores', lowCents: 650, highCents: 650 } })).toEqual({ now: 'About $6.50', was: null })
    expect(cardPrice({ how: { kind: 'stores', lowCents: 900, highCents: 400 } })?.now).toBe('$4 to $9')
  })

  it('has no price row for a near-you item', () => {
    expect(cardPrice({ how: { kind: 'near', miles: 0.8 } })).toBeNull()
  })
})

describe('wayLine', () => {
  it('says how the item reaches you, with the shop city when known', () => {
    expect(wayLine({ how: { kind: 'ships', cents: 1 }, city: 'Atlanta' })).toBe('Ships From Atlanta')
    expect(wayLine({ how: { kind: 'ships', cents: 1 }, city: null })).toBe('Ships to You')
    expect(wayLine({ how: { kind: 'pickup', cents: 1 }, city: 'Detroit' })).toBe('Pickup in Detroit')
    expect(wayLine({ how: { kind: 'pickup', cents: 1 }, city: null })).toBe('Pickup at the Shop')
    expect(wayLine({ how: { kind: 'download', cents: 1 }, city: 'Atlanta' })).toBe('Instant Download')
    expect(wayLine({ how: { kind: 'stores', lowCents: 1, highCents: 2 }, city: 'Atlanta' })).toBe('Sold at Local Stores')
    expect(wayLine({ how: { kind: 'near', miles: 0.8 }, city: null })).toMatch(/^Near You · /)
  })
})

describe('sellerItem', () => {
  const row = {
    id: 'p1',
    global_slug: 'soy-candle',
    name: 'Soy Candle',
    department: 'home_kitchen',
    cover_image_url: 'https://example.com/c.jpg',
    min_price_cents: 2200,
    compare_at_price_cents: 2800,
    shipping_options: 'shipping',
    product_kind: 'physical',
    created_at: daysAgo(2),
  }

  it('carries the sale price, date and shop', () => {
    expect(sellerItem(row, { name: 'Marigold Candle Works', city: 'Atlanta' })).toEqual({
      kind: 'seller',
      id: 'p1',
      slug: 'soy-candle',
      name: 'Soy Candle',
      department: 'home_kitchen',
      imageUrl: 'https://example.com/c.jpg',
      brand: 'Marigold Candle Works',
      city: 'Atlanta',
      how: { kind: 'ships', cents: 2200 },
      wasCents: 2800,
      createdAt: row.created_at,
    })
  })

  it('drops an unknown department and reads a missing sale price as none', () => {
    const item = sellerItem({ ...row, department: 'mystery', compare_at_price_cents: undefined }, { name: 'S', city: null })
    expect(item.department).toBeNull()
    expect(item.wasCents).toBeNull()
  })
})

describe('searchWords', () => {
  it('splits into distinct lower-case words', () => {
    expect(searchWords('  Shea BUTTER shea ')).toEqual(['shea', 'butter'])
    expect(searchWords("kid's t-shirt")).toEqual(["kid's", 't-shirt'])
  })

  it('drops wildcards and punctuation', () => {
    expect(searchWords('50% off_sale, (candles)')).toEqual(['50', 'off', 'sale', 'candles'])
    expect(searchWords('%%%')).toEqual([])
  })

  it('keeps at most five words and reads blank as none', () => {
    expect(searchWords('a b c d e f g')).toHaveLength(MAX_SEARCH_WORDS)
    expect(searchWords('')).toEqual([])
    expect(searchWords(null)).toEqual([])
  })
})

describe('cleanQuery and the search link', () => {
  it('trims, takes the first value and reads blank as null', () => {
    expect(cleanQuery('  soap ')).toBe('soap')
    expect(cleanQuery(['tea', 'mug'])).toBe('tea')
    expect(cleanQuery('   ')).toBeNull()
    expect(cleanQuery(undefined)).toBeNull()
    expect(cleanQuery('x'.repeat(200))).toHaveLength(80)
  })

  it('links to the Shop results', () => {
    expect(shopSearchHref('shea & honey')).toBe('/marketplace/products?q=shea%20%26%20honey')
  })
})

describe('Shop in the header', () => {
  it('sits after Map while the Shop is open', () => {
    const labels = mainNavLinks({ shop: true }).map((l) => l.label)
    expect(labels).toEqual(['Home', 'Discover', 'Map', 'Shop', 'The Collective', 'For Business'])
    expect(SHOP_LINK.href).toBe('/marketplace')
  })

  it('stays out while the Shop is closed', () => {
    expect(mainNavLinks({ shop: false })).toEqual(MAIN_NAV_LINKS)
  })
})

describe('copy rules', () => {
  const copy = [
    SHOP_SEARCH_PLACEHOLDER,
    wayLine({ how: { kind: 'ships', cents: 1 }, city: null }),
    wayLine({ how: { kind: 'pickup', cents: 1 }, city: null }),
    wayLine({ how: { kind: 'download', cents: 1 }, city: null }),
    wayLine({ how: { kind: 'stores', lowCents: 1, highCents: 2 }, city: null }),
  ]
  it('avoids the banned words and marks', () => {
    for (const line of copy) expect(line).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|—|\(|\)/i)
  })
})
