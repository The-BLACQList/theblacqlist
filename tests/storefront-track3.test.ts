// Track 3c storefront (founder pick "mix of b and c", 2026-12-15): sort,
// sections by department, Shop Policies, Share and the Shops to Know card on
// the Storefronts index.

import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { itemCountLabel, OPENING_SOON } from '@/components/marketplace/home/ShopTileCard'
import { STOREFRONT_COPY } from '@/components/marketplace/storefront/copy'
import { FRESH_LABEL } from '@/lib/marketplace/departments'
import {
  cleanSort,
  OTHER_SECTION,
  sectionsByDepartment,
  shopPolicies,
  sortHref,
  sortRows,
  STOREFRONT_SORTS,
} from '@/lib/marketplace/storefront'

const root = path.resolve(__dirname, '..')
const code = (p: string) =>
  fs
    .readFileSync(path.join(root, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const BANNED = /\b(verified|confirmed|all|every|only)\b|100%|[—()]/i
const SMALL = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'for',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
  '&',
])

function expectTitleCase(h: string) {
  for (const [i, word] of h.split(' ').entries()) {
    if (i > 0 && SMALL.has(word)) continue
    expect(word.charAt(0), `${h}: ${word}`).toBe(word.charAt(0).toUpperCase())
  }
}

const rows = [
  { name: 'Mug', min_price_cents: 1600, created_at: '2026-12-10T00:00:00Z' },
  { name: 'Apron', min_price_cents: 3000, created_at: '2026-12-12T00:00:00Z' },
  { name: 'Card', min_price_cents: 1600, created_at: null },
  { name: 'Box', min_price_cents: null, created_at: '2026-12-11T00:00:00Z' },
]
const names = (r: { name: string }[]) => r.map((x) => x.name)

describe('storefront sort', () => {
  it('sorts newest, by price both ways and A to Z, ties by name', () => {
    expect(names(sortRows(rows, 'newest'))).toEqual(['Apron', 'Box', 'Mug', 'Card'])
    expect(names(sortRows(rows, 'price_low'))).toEqual(['Card', 'Mug', 'Apron', 'Box'])
    expect(names(sortRows(rows, 'price_high'))).toEqual(['Box', 'Apron', 'Card', 'Mug'])
    expect(names(sortRows(rows, 'name'))).toEqual(['Apron', 'Box', 'Card', 'Mug'])
  })

  it('leaves the rows it was given alone', () => {
    const before = names(rows)
    sortRows(rows, 'name')
    expect(names(rows)).toEqual(before)
  })

  it('falls back to Newest for a missing or unknown sort', () => {
    expect(cleanSort(undefined)).toBe('newest')
    expect(cleanSort('cheapest')).toBe('newest')
    expect(cleanSort(['price_high', 'name'])).toBe('price_high')
  })

  it('keeps Newest on the plain shop link', () => {
    expect(sortHref('kola', 'newest')).toBe('/vendors/kola')
    expect(sortHref('kola', 'price_low')).toBe('/vendors/kola?sort=price_low')
  })
})

describe('sections by department', () => {
  it('follows the Shop bar order, keeps item order and puts no department last', () => {
    const sections = sectionsByDepartment([
      { id: '1', department: null },
      { id: '2', department: 'home_kitchen' as const },
      { id: '3', department: 'grocery_pantry' as const },
      { id: '4', department: 'home_kitchen' as const },
      { id: '5', department: 'produce_meat_seafood' as const },
    ])
    expect(sections.map((s) => s.title)).toEqual([
      'Grocery & Pantry',
      'Home & Kitchen',
      FRESH_LABEL,
      OTHER_SECTION,
    ])
    expect(sections[1]?.items.map((i) => i.id)).toEqual(['2', '4'])
  })

  it('gives one section when the shop sells in one department', () => {
    expect(
      sectionsByDepartment([
        { department: 'home_kitchen' as const },
        { department: 'home_kitchen' as const },
      ])
    ).toHaveLength(1)
    expect(sectionsByDepartment([])).toEqual([])
  })
})

describe('Shop Policies', () => {
  const profile = {
    base_cents: 599,
    free_over_cents: null,
    processing_days_min: 1,
    processing_days_max: 2,
  }

  it('lists shipping, returns with the note and pickup in the city', () => {
    const p = shopPolicies({
      ships: true,
      pickup: true,
      city: 'Atlanta',
      profile,
      returnPolicy: '30_days',
      returnNote: ' Unworn only. ',
    })
    expect(p.map((x) => x.kind)).toEqual(['shipping', 'returns', 'pickup'])
    expect(p[0]?.lines).toEqual(['Ships in 1 to 2 business days', 'Shipping $5.99'])
    expect(p[1]?.lines).toEqual(['Returns: Within 30 Days', 'Unworn only.'])
    expect(p[2]?.lines).toEqual(['Pick up from the shop in Atlanta.'])
  })

  it('leaves out what the shop has not set', () => {
    expect(
      shopPolicies({
        ships: true,
        pickup: false,
        city: null,
        profile: null,
        returnPolicy: null,
        returnNote: 'x',
      })
    ).toEqual([])
    expect(
      shopPolicies({
        ships: false,
        pickup: false,
        city: null,
        profile,
        returnPolicy: 'bogus',
        returnNote: null,
      })
    ).toEqual([])
  })
})

describe('Storefronts index cards', () => {
  it('says Opening Soon for a shop with nothing to buy yet', () => {
    expect(itemCountLabel(0)).toBe(OPENING_SOON)
    expect(itemCountLabel(1)).toBe('1 Item')
    expect(itemCountLabel(12)).toBe('12 Items')
  })

  it('uses the Shops to Know card and keeps the vendor-typed OR sells rule', () => {
    const page = code('app/(public)/vendors/(index)/page.tsx')
    expect(page).toContain('<ShopTileCard shop={s} heading="h2" />')
    expect(page).toContain('entity_type.eq.vendor,id.in.(')
    expect(page).toContain('loadFailed')
  })
})

describe('storefront page wiring', () => {
  const page = code('app/(public)/vendors/[slug]/page.tsx')

  it('sorts before building cards and splits into sections', () => {
    expect(page).toContain('cleanSort(query.sort)')
    expect(page.indexOf('sortRows(storefront.products, sort)')).toBeGreaterThan(-1)
    expect(page).toContain('sectionsByDepartment(products)')
    expect(page).toContain('<ShareShopButton')
  })

  it('keeps the test ids the e2e and earlier tracks rely on', () => {
    for (const id of [
      'storefront-banner',
      'storefront-logo',
      'storefront-away',
      'storefront-about',
      'storefront-products',
      'storefront-policies',
    ]) {
      expect(page, id).toContain(id)
    }
  })

  it('shares natively when it can, else copies the link', () => {
    const share = code('components/marketplace/storefront/ShareShopButton.tsx')
    expect(share).toContain('navigator.share')
    expect(share).toContain('navigator.clipboard')
    expect(share).toContain('AbortError')
  })
})

describe('Track 3c storefront copy rules', () => {
  const fixed = [
    STOREFRONT_COPY.shop,
    STOREFRONT_COPY.share,
    STOREFRONT_COPY.shareShop('Kola'),
    STOREFRONT_COPY.copied,
    STOREFRONT_COPY.products,
    STOREFRONT_COPY.services,
    STOREFRONT_COPY.sortBy,
    STOREFRONT_COPY.about,
    STOREFRONT_COPY.policies,
    STOREFRONT_COPY.awayTitle,
    STOREFRONT_COPY.awayFrom('Kola'),
    STOREFRONT_COPY.awayChip,
    STOREFRONT_COPY.emptyTitle,
    STOREFRONT_COPY.back,
    OPENING_SOON,
    OTHER_SECTION,
    ...STOREFRONT_SORTS.map((s) => s.label),
  ]

  it('puts headings, buttons and labels in Title Case', () => {
    for (const h of fixed) expectTitleCase(h)
  })

  it('uses none of the banned words, em dashes or parentheses', () => {
    for (const line of [...fixed, STOREFRONT_COPY.copyFailed, STOREFRONT_COPY.emptyBody('Kola'), STOREFRONT_COPY.awayBuy]) {
      expect(line, line).not.toMatch(BANNED)
    }
  })
})
