// Track 3b (founder "mix of b and c", 2026-12-15, and the fresh-food direction
// of 2026-12-16): Fresh Near You, Shop by Department, New in the Shop, Shop
// Near You and Makers by City.

import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DEPARTMENTS_ROW, FEATURED_BAND, MAKERS_ROW, NEAR_YOU, NEW_ROW } from '@/components/marketplace/home/copy'
import { DEPARTMENT_ICONS } from '@/components/marketplace/home/ShopDepartmentTiles'
import {
  ALL_DEPARTMENTS,
  DEPARTMENT_LABELS,
  FRESH_DEPARTMENT,
  FRESH_LABEL,
  SHOPPER_DEPARTMENTS,
  shopperDepartmentLabel,
} from '@/lib/marketplace/departments'
import { FRESH_COPY, FRESH_PLACE_KINDS, freshDiscoverHref, freshMapHref } from '@/lib/marketplace/freshPlaceKinds'
import {
  cityProductsHref,
  cleanCity,
  groupMakersByCity,
  MAX_CITY_LENGTH,
  makersLabel,
  withoutShown,
} from '@/lib/marketplace/makersByCity'

const root = path.resolve(__dirname, '..')
const code = (p: string) =>
  fs
    .readFileSync(path.join(root, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const BANNED = /\b(verified|confirmed|all|every|only)\b|100%|[—()]/i
const SMALL = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', '&'])

function expectTitleCase(h: string) {
  for (const [i, word] of h.split(' ').entries()) {
    if (i > 0 && SMALL.has(word)) continue
    expect(word.charAt(0), `${h}: ${word}`).toBe(word.charAt(0).toUpperCase())
  }
}

describe('Fresh Near You', () => {
  it('relabels the fresh department for shoppers and keeps the seller labels', () => {
    expect(FRESH_DEPARTMENT).toBe('produce_meat_seafood')
    expect(shopperDepartmentLabel('produce_meat_seafood')).toBe(FRESH_LABEL)
    expect(FRESH_LABEL).toBe('Fresh Near You')
    expect(DEPARTMENT_LABELS.produce_meat_seafood).toBe('Produce, Meat & Seafood')
    expect(shopperDepartmentLabel('beauty_hair')).toBe('Beauty & Hair')
  })

  it('puts Fresh Near You after the things sold here and before Services', () => {
    expect(SHOPPER_DEPARTMENTS).toHaveLength(ALL_DEPARTMENTS.length)
    expect(new Set(SHOPPER_DEPARTMENTS)).toEqual(new Set(ALL_DEPARTMENTS))
    expect(SHOPPER_DEPARTMENTS.slice(-2)).toEqual(['produce_meat_seafood', 'services'])
    expect(SHOPPER_DEPARTMENTS[0]).toBe('grocery_pantry')
  })

  it('points at farms, grocers and markets in the directory', () => {
    expect(FRESH_PLACE_KINDS.map((k) => k.category)).toEqual([
      'farms-farm-stands',
      'grocery-markets',
      'urban-farming-community-gardens',
    ])
    expect(freshDiscoverHref('farms-farm-stands')).toBe('/discover?category=farms-farm-stands')
    expect(freshMapHref('grocery-markets')).toBe('/map?category=grocery-markets')
  })

  it('leads the fresh page with places to buy and hides the empty Shop card there', () => {
    const page = code('app/(public)/marketplace/d/[department]/page.tsx')
    expect(page).toContain('<FreshPlacesSection />')
    expect(page).toContain('if (fresh && items.length === 0) return null')
    expect(page).toContain('shopperDepartmentLabel(department)')
    expect(page.indexOf('<FreshPlacesSection />')).toBeLessThan(page.indexOf('<DepartmentResults'))
  })

  it('no longer promises produce or meat on Shop Home', () => {
    expect(FEATURED_BAND.body).not.toMatch(/produce|meat|seafood/i)
  })
})

describe('Makers by City', () => {
  it('counts each maker once per city, most makers first, then A to Z', () => {
    const cities = groupMakersByCity([
      { maker: 'Kola', city: 'Atlanta' },
      { maker: 'Kola', city: 'Atlanta' },
      { maker: 'Ade', city: 'Atlanta' },
      { maker: 'Bee', city: 'Detroit' },
      { maker: 'Cee', city: 'Chicago' },
      { maker: 'Nobody', city: null },
      { maker: 'Blank', city: '  ' },
    ])
    expect(cities.map((c) => [c.city, c.makers])).toEqual([
      ['Atlanta', 2],
      ['Chicago', 1],
      ['Detroit', 1],
    ])
    expect(cities[0]?.names).toEqual(['Kola', 'Ade'])
  })

  it('keeps to the limit and three names a card', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ maker: `M${i}`, city: `City ${i % 8}` }))
    expect(groupMakersByCity(rows, 6)).toHaveLength(6)
    const many = Array.from({ length: 5 }, (_, i) => ({ maker: `M${i}`, city: 'Atlanta' }))
    expect(groupMakersByCity(many)[0]?.names).toHaveLength(3)
  })

  it('cleans the city filter and builds the link', () => {
    expect(cleanCity(undefined)).toBeNull()
    expect(cleanCity('   ')).toBeNull()
    expect(cleanCity([' Atlanta ', 'Detroit'])).toBe('Atlanta')
    expect(cleanCity('x'.repeat(100))).toHaveLength(MAX_CITY_LENGTH)
    expect(cityProductsHref('St. Louis')).toBe('/marketplace/products?city=St.%20Louis')
    expect(makersLabel(1)).toBe('1 Maker')
    expect(makersLabel(4)).toBe('4 Makers')
  })

  it('filters both seller and directory items by city', () => {
    const src = code('lib/marketplace/productSearch.ts')
    expect(src).toContain("query.ilike('listings.cities.name', cityPattern)")
    expect(src).toContain("query.ilike('directory_brands.city', cityPattern)")
  })
})

describe('New in the Shop', () => {
  it('leaves out items already in a row above it', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    expect(withoutShown(items, [{ id: 'b' }], 2)).toEqual([{ id: 'a' }, { id: 'c' }])
  })
})

describe('Shop by Department', () => {
  it('has an icon for each department', () => {
    for (const d of ALL_DEPARTMENTS) expect(DEPARTMENT_ICONS[d], d).toBeTruthy()
  })
})

describe('Track 3b copy rules', () => {
  it('puts headings and buttons in Title Case', () => {
    for (const h of [
      DEPARTMENTS_ROW.title,
      NEW_ROW.title,
      NEAR_YOU.eyebrow,
      NEAR_YOU.title,
      NEAR_YOU.stores,
      NEAR_YOU.map,
      MAKERS_ROW.title,
      MAKERS_ROW.invite,
      MAKERS_ROW.inviteCta,
      FRESH_LABEL,
      FRESH_COPY.title,
      FRESH_COPY.seeMore,
      FRESH_COPY.map,
      FRESH_COPY.emptyTitle,
      FRESH_COPY.emptyMap,
      FRESH_COPY.emptyList,
      FRESH_COPY.atStoresTitle,
      ...FRESH_PLACE_KINDS.map((k) => k.title),
    ]) {
      expectTitleCase(h)
    }
  })

  it('uses none of the banned words, em dashes or parentheses', () => {
    for (const line of [
      ...Object.values(DEPARTMENTS_ROW),
      ...Object.values(NEW_ROW),
      ...Object.values(NEAR_YOU),
      ...Object.values(MAKERS_ROW),
      ...Object.values(FRESH_COPY),
      FEATURED_BAND.body,
    ]) {
      expect(line, line).not.toMatch(BANNED)
    }
  })
})
