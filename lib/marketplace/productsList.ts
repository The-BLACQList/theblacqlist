// =============================================================================
// The seller's products list (Shop round 2, 2b)
// =============================================================================
// Tabs, search, sort and paging for /dashboard/products, like the listings
// page on Etsy or Shopify. Pure, so the page and the tests read one rule.
//
// The Sold Out and Low Stock tabs count products that are selling or in
// review (status 'active'), the same rule as Shop Home's Needs Attention, so a
// count there matches the tab it links to.
// =============================================================================

import { dollarsToCents } from '@/lib/marketplace/directorySchema'
import { QUANTITY_MAX } from '@/lib/marketplace/productSchema'
import type { ProductStage } from '@/lib/marketplace/productReview'
import { stockState, type StockState, type StockVariant } from '@/lib/marketplace/sellerShopHome'

export const PRODUCT_TABS = [
  'all',
  'active',
  'drafts',
  'in_review',
  'needs_changes',
  'low_stock',
  'sold_out',
  'archived',
] as const
export type ProductTab = (typeof PRODUCT_TABS)[number]

export const PRODUCT_TAB_LABELS: Record<ProductTab, string> = {
  all: 'Current',
  active: 'Active',
  drafts: 'Drafts',
  in_review: 'In Review',
  needs_changes: 'Needs Changes',
  low_stock: 'Low Stock',
  sold_out: 'Sold Out',
  archived: 'Archived',
}

/** What an empty tab says. */
export const PRODUCT_TAB_EMPTY: Record<ProductTab, string> = {
  all: 'No Products Yet',
  active: 'No Active Products Right Now',
  drafts: 'No Drafts Right Now',
  in_review: 'Nothing Is in Review',
  needs_changes: 'Nothing Needs Changes',
  low_stock: 'Nothing Is Running Low',
  sold_out: 'Nothing Is Sold Out',
  archived: 'No Archived Products',
}

export const PRODUCT_SORTS = ['updated', 'name', 'price', 'stock'] as const
export type ProductSort = (typeof PRODUCT_SORTS)[number]

export const PRODUCT_SORT_LABELS: Record<ProductSort, string> = {
  updated: 'Recently Updated',
  name: 'Name A to Z',
  price: 'Price Low to High',
  stock: 'Stock Low to High',
}

export const PRODUCTS_PAGE_SIZE = 25

export interface ListVariant extends StockVariant {
  id: string
  price_cents: number
  option1_value: string | null
  option2_value: string | null
  sku: string | null
}

export interface ListProduct {
  id: string
  name: string
  status: string
  stage: ProductStage
  product_type: string | null
  price_cents: number | null
  updated_at: string
  variants: ListVariant[]
}

/** The stock a row shows: tracked units, or null when any size never runs out. */
export function productStock(variants: readonly ListVariant[]): { state: StockState; total: number | null } {
  const active = variants.filter((v) => v.is_active)
  const unlimited = active.some((v) => v.stock_mode === 'unlimited')
  const total = active.filter((v) => v.stock_mode === 'tracked').reduce((sum, v) => sum + Math.max(0, v.quantity), 0)
  return { state: stockState(variants), total: unlimited ? null : total }
}

/** The lowest active price, falling back to the product's own price. */
export function productPrice(p: Pick<ListProduct, 'price_cents' | 'variants'>): number | null {
  const prices = p.variants.filter((v) => v.is_active).map((v) => v.price_cents)
  return prices.length ? Math.min(...prices) : p.price_cents
}

export function inTab(p: ListProduct, tab: ProductTab): boolean {
  switch (tab) {
    case 'all':
      return p.stage !== 'archived'
    case 'active':
      return p.stage === 'live'
    case 'drafts':
      return p.stage === 'draft'
    case 'in_review':
      return p.stage === 'in_review'
    case 'needs_changes':
      return p.stage === 'not_approved'
    case 'low_stock':
      return p.status === 'active' && productStock(p.variants).state === 'low'
    case 'sold_out':
      return p.status === 'active' && productStock(p.variants).state === 'sold_out'
    case 'archived':
      return p.stage === 'archived'
  }
}

export function tabCounts(products: readonly ListProduct[]): Record<ProductTab, number> {
  const counts = Object.fromEntries(PRODUCT_TABS.map((t) => [t, 0])) as Record<ProductTab, number>
  for (const p of products) for (const t of PRODUCT_TABS) if (inTab(p, t)) counts[t]++
  return counts
}

/** Name, type or any SKU, ignoring case. */
export function matchesQuery(p: ListProduct, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const hay = [p.name, p.product_type ?? '', ...p.variants.map((v) => v.sku ?? '')].join(' ').toLowerCase()
  return hay.includes(needle)
}

export function sortProducts<T extends ListProduct>(products: readonly T[], sort: ProductSort): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  const stockKey = (p: T) => productStock(p.variants).total ?? Number.POSITIVE_INFINITY
  const priceKey = (p: T) => productPrice(p) ?? Number.POSITIVE_INFINITY
  const rows = [...products]
  switch (sort) {
    case 'updated':
      return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at) || byName(a, b))
    case 'name':
      return rows.sort(byName)
    case 'price':
      return rows.sort((a, b) => priceKey(a) - priceKey(b) || byName(a, b))
    case 'stock':
      return rows.sort((a, b) => stockKey(a) - stockKey(b) || byName(a, b))
  }
}

export function pageOf<T>(rows: readonly T[], page: number, size = PRODUCTS_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages }
}

export interface ListParams {
  tab: ProductTab
  q: string
  sort: ProductSort
  page: number
  listing: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Reads the query string. Anything unknown falls back to the default. */
export function parseListParams(raw: Record<string, string | string[] | undefined>): ListParams {
  const one = (k: string) => {
    const v = raw[k]
    return (Array.isArray(v) ? v[0] : v) ?? ''
  }
  const tab = (PRODUCT_TABS as readonly string[]).includes(one('tab')) ? (one('tab') as ProductTab) : 'all'
  const sort = (PRODUCT_SORTS as readonly string[]).includes(one('sort')) ? (one('sort') as ProductSort) : 'updated'
  const page = Number.parseInt(one('page'), 10)
  const listing = UUID.test(one('listing')) ? one('listing') : null
  return { tab, q: one('q').trim().slice(0, 100), sort, page: Number.isFinite(page) && page > 0 ? page : 1, listing }
}

/** A /dashboard/products link that keeps the other params. Defaults drop out. */
export function listHref(params: ListParams, change: Partial<ListParams> = {}): string {
  const next = { ...params, ...change }
  const qs = new URLSearchParams()
  if (next.listing) qs.set('listing', next.listing)
  if (next.tab !== 'all') qs.set('tab', next.tab)
  if (next.q) qs.set('q', next.q)
  if (next.sort !== 'updated') qs.set('sort', next.sort)
  if (next.page > 1) qs.set('page', String(next.page))
  const s = qs.toString()
  return s ? `/dashboard/products?${s}` : '/dashboard/products'
}

/**
 * Quick Edit covers a product with one size and no options, where a price
 * and a stock number say everything. Anything else opens the editor.
 */
export function quickEditVariant(variants: readonly ListVariant[]): ListVariant | null {
  if (variants.length !== 1) return null
  const v = variants[0]!
  return v.option1_value || v.option2_value ? null : v
}

export type QuickEditInput = { price: string; quantity: string | null }

/** Checks a Quick Edit. quantity is null for unlimited stock. */
export function parseQuickEdit(
  input: QuickEditInput
): { ok: true; priceCents: number; quantity: number | null } | { ok: false; error: string } {
  const priceCents = dollarsToCents(input.price)
  if (!Number.isFinite(priceCents) || priceCents <= 0) return { ok: false, error: 'Enter a price above $0.' }
  if (input.quantity === null) return { ok: true, priceCents, quantity: null }
  const quantity = parseStock(input.quantity)
  if (quantity === null) return { ok: false, error: stockError() }
  return { ok: true, priceCents, quantity }
}

/** A whole number from 0 up to QUANTITY_MAX, or null. */
export function parseStock(value: string): number | null {
  const clean = value.trim()
  if (!/^\d+$/.test(clean)) return null
  const n = Number.parseInt(clean, 10)
  return n <= QUANTITY_MAX ? n : null
}

export const stockError = () => `Stock is a whole number from 0 to ${QUANTITY_MAX.toLocaleString('en-US')}.`

/** "Daisy Earrings" → "Daisy Earrings Copy", kept within the 200-character name limit. */
export function copyName(name: string): string {
  const suffix = ' Copy'
  return `${name.trim().slice(0, 200 - suffix.length)}${suffix}`
}

/** Most products one bulk action touches. */
export const BULK_MAX = 100
