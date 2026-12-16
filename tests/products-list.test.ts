// Shop round 2, 2b: the seller's products list.

import { describe, expect, it } from 'vitest'

import {
  PRODUCT_SORT_LABELS,
  PRODUCT_TABS,
  PRODUCT_TAB_EMPTY,
  PRODUCT_TAB_LABELS,
  copyName,
  inTab,
  listHref,
  matchesQuery,
  pageOf,
  parseListParams,
  parseQuickEdit,
  parseStock,
  productPrice,
  productStock,
  quickEditVariant,
  sortProducts,
  tabCounts,
  type ListProduct,
  type ListVariant,
} from '@/lib/marketplace/productsList'
import { attentionItems } from '@/lib/marketplace/sellerShopHome'

const v = (over: Partial<ListVariant> = {}): ListVariant => ({
  id: 'v1',
  price_cents: 2000,
  option1_value: null,
  option2_value: null,
  sku: null,
  stock_mode: 'tracked',
  quantity: 5,
  low_stock_threshold: null,
  is_active: true,
  ...over,
})

const p = (over: Partial<ListProduct> = {}): ListProduct => ({
  id: 'p1',
  name: 'Daisy Earrings',
  status: 'active',
  stage: 'live',
  product_type: 'earrings',
  price_cents: 2000,
  updated_at: '2026-12-10T12:00:00Z',
  variants: [v()],
  ...over,
})

describe('tabs', () => {
  const products = [
    p({ id: 'live' }),
    p({ id: 'draft', status: 'draft', stage: 'draft' }),
    p({ id: 'review', stage: 'in_review' }),
    p({ id: 'fix', stage: 'not_approved' }),
    p({ id: 'low', variants: [v({ quantity: 1, low_stock_threshold: 2 })] }),
    p({ id: 'out', variants: [v({ quantity: 0 })] }),
    p({ id: 'old', status: 'archived', stage: 'archived', variants: [v({ quantity: 0 })] }),
    p({ id: 'draft-out', status: 'draft', stage: 'draft', variants: [v({ quantity: 0 })] }),
  ]

  it('counts each tab, keeping archived out of Current', () => {
    expect(tabCounts(products)).toEqual({
      all: 7,
      active: 3,
      drafts: 2,
      in_review: 1,
      needs_changes: 1,
      low_stock: 1,
      sold_out: 1,
      archived: 1,
    })
  })

  it('matches Shop Home: stock tabs count products that are selling or in review', () => {
    const ids = (tab: (typeof PRODUCT_TABS)[number]) => products.filter((x) => inTab(x, tab)).map((x) => x.id)
    expect(ids('sold_out')).toEqual(['out'])
    expect(ids('low_stock')).toEqual(['low'])
    expect(inTab(p({ stage: 'in_review', variants: [v({ quantity: 0 })] }), 'sold_out')).toBe(true)
  })

  it('opens the tab each Shop Home link names', () => {
    const hrefs = attentionItems({ drafts: 1, notApproved: 1, proofsDue: 1, soldOut: 1, lowStock: 1 }).map((i) => i.href)
    for (const href of hrefs) {
      const qs = Object.fromEntries(new URL(href, 'https://x.test').searchParams)
      const tab = parseListParams(qs).tab
      if (qs.tab) expect(tab).toBe(qs.tab)
      else expect(tab).toBe('all')
    }
  })
})

describe('stock and price', () => {
  it('adds tracked units, and reads unlimited as no number', () => {
    expect(productStock([v({ quantity: 3 }), v({ quantity: 4 })])).toEqual({ state: 'ok', total: 7 })
    expect(productStock([v({ quantity: 3 }), v({ quantity: 9, is_active: false })]).total).toBe(3)
    expect(productStock([v({ stock_mode: 'unlimited', quantity: 0 })])).toEqual({ state: 'ok', total: null })
    expect(productStock([v({ quantity: -2 })]).total).toBe(0)
  })

  it('shows the lowest active price', () => {
    expect(productPrice(p({ variants: [v({ price_cents: 3000 }), v({ price_cents: 1500 })] }))).toBe(1500)
    expect(productPrice(p({ variants: [v({ price_cents: 900, is_active: false })], price_cents: 1200 }))).toBe(1200)
  })
})

describe('search, sort and paging', () => {
  it('searches name, type and SKU, ignoring case', () => {
    const item = p({ variants: [v({ sku: 'DE-GOLD-01' })] })
    expect(matchesQuery(item, 'daisy')).toBe(true)
    expect(matchesQuery(item, 'EARRINGS')).toBe(true)
    expect(matchesQuery(item, 'de-gold')).toBe(true)
    expect(matchesQuery(item, 'candle')).toBe(false)
    expect(matchesQuery(item, '  ')).toBe(true)
  })

  it('sorts four ways, with name as the tie-breaker', () => {
    const rows = [
      p({ id: 'b', name: 'Bowl', updated_at: '2026-12-01T00:00:00Z', price_cents: 3000, variants: [v({ price_cents: 3000, quantity: 1 })] }),
      p({ id: 'a', name: 'apron', updated_at: '2026-12-09T00:00:00Z', price_cents: 1000, variants: [v({ price_cents: 1000, quantity: 8 })] }),
      p({ id: 'c', name: 'Candle', updated_at: '2026-12-05T00:00:00Z', price_cents: 2000, variants: [v({ stock_mode: 'unlimited', price_cents: 2000 })] }),
    ]
    const order = (s: Parameters<typeof sortProducts>[1]) => sortProducts(rows, s).map((r) => r.id)
    expect(order('updated')).toEqual(['a', 'c', 'b'])
    expect(order('name')).toEqual(['a', 'b', 'c'])
    expect(order('price')).toEqual(['a', 'c', 'b'])
    expect(order('stock')).toEqual(['b', 'a', 'c'])
  })

  it('pages 25 at a time and clamps the page number', () => {
    const rows = Array.from({ length: 30 }, (_, i) => i)
    expect(pageOf(rows, 1)).toMatchObject({ page: 1, pages: 2 })
    expect(pageOf(rows, 2).rows).toEqual([25, 26, 27, 28, 29])
    expect(pageOf(rows, 9).page).toBe(2)
    expect(pageOf([], 1)).toEqual({ rows: [], page: 1, pages: 1 })
  })
})

describe('the URL', () => {
  it('reads the params and falls back on anything unknown', () => {
    expect(parseListParams({})).toEqual({ tab: 'all', q: '', sort: 'updated', page: 1, listing: null })
    expect(parseListParams({ tab: 'sold_out', q: ' mug ', sort: 'price', page: '3' })).toMatchObject({
      tab: 'sold_out',
      q: 'mug',
      sort: 'price',
      page: 3,
    })
    expect(parseListParams({ tab: 'nope', sort: 'x', page: '-1', listing: 'abc' })).toEqual({
      tab: 'all',
      q: '',
      sort: 'updated',
      page: 1,
      listing: null,
    })
  })

  it('writes links that keep the other params and drop the defaults', () => {
    const base = parseListParams({})
    expect(listHref(base)).toBe('/dashboard/products')
    expect(listHref(base, { tab: 'drafts' })).toBe('/dashboard/products?tab=drafts')
    const listing = '0b6c0b8e-1111-4222-8333-944444444444'
    expect(listHref({ ...base, listing, q: 'mug', sort: 'name' }, { page: 2 })).toBe(
      `/dashboard/products?listing=${listing}&q=mug&sort=name&page=2`
    )
  })
})

describe('Quick Edit', () => {
  it('covers a product with one size and no options', () => {
    expect(quickEditVariant([v()])?.id).toBe('v1')
    expect(quickEditVariant([v(), v({ id: 'v2' })])).toBeNull()
    expect(quickEditVariant([v({ option1_value: 'Small' })])).toBeNull()
    expect(quickEditVariant([])).toBeNull()
  })

  it('checks the price and stock', () => {
    expect(parseQuickEdit({ price: '$12.50', quantity: '4' })).toEqual({ ok: true, priceCents: 1250, quantity: 4 })
    expect(parseQuickEdit({ price: '12', quantity: null })).toEqual({ ok: true, priceCents: 1200, quantity: null })
    expect(parseQuickEdit({ price: '0', quantity: '4' })).toMatchObject({ ok: false })
    expect(parseQuickEdit({ price: '10', quantity: '2.5' })).toMatchObject({ ok: false })
    expect(parseStock('100000')).toBe(100000)
    expect(parseStock('100001')).toBeNull()
    expect(parseStock('-1')).toBeNull()
    expect(parseStock('')).toBeNull()
  })
})

describe('Duplicate', () => {
  it('names the copy and keeps the 200-character limit', () => {
    expect(copyName('Daisy Earrings')).toBe('Daisy Earrings Copy')
    expect(copyName('x'.repeat(200))).toHaveLength(200)
  })
})

describe('copy rules', () => {
  it('keeps the labels in Title Case without claim words', () => {
    const text = [
      ...Object.values(PRODUCT_TAB_LABELS),
      ...Object.values(PRODUCT_TAB_EMPTY),
      ...Object.values(PRODUCT_SORT_LABELS),
    ].join(' | ')
    expect(text).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|—|\(|\)/i)
  })
})
