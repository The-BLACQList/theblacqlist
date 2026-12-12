// Ticket 216: the department page's filters, counts and sort (S6 A, founder
// 2026-11-08). Pure and client-safe, so the server's first render and the
// browser's later changes run the same code, and the tests run it on fixtures.
//
// The URL holds the whole filter state, so a reload or a shared link shows the
// same page:
//
//   /marketplace/d/beauty_hair?get=ships,stores&type=hair-care&price=15-35&sort=price
//
// A value we don't know is dropped, never an error, so a broken link shows the
// unfiltered page. Near You also needs a point (lat, lng, rounded to about
// 110 m as on Discover); without a valid one, Near You is dropped too.
//
// Options in one group widen (OR); groups narrow each other (AND). Each
// option's count is what the grid would show if that option were added to the
// other groups' filters, so a lone option's count always equals the grid.

import { DEPARTMENT_TYPES, type ProductDepartment } from './departments'
import { distanceMiles, type LatLng } from '@/lib/map/distance'
import { roundCoord } from '@/lib/listings/location-params'
import { NEAR_MILES } from './myStores/shared'
import type { ShopItem } from './shopItem'

// ─── Options ─────────────────────────────────────────────────────────────────

export const GET_OPTIONS = [
  { value: 'ships', label: 'Ships to You' },
  { value: 'stores', label: 'In Your Stores' },
  { value: 'near', label: 'Near You' },
  { value: 'digital', label: 'Digital' },
] as const
export type GetOption = (typeof GET_OPTIONS)[number]['value']

/** Cents, both ends inclusive. "$15 to $35" holds $15.00 and $35.00. */
export const PRICE_BANDS = [
  { value: 'under-15', label: 'Under $15', min: 0, max: 1499 },
  { value: '15-35', label: '$15 to $35', min: 1500, max: 3500 },
  { value: 'over-35', label: 'Over $35', min: 3501, max: Number.POSITIVE_INFINITY },
] as const
export type PriceBand = (typeof PRICE_BANDS)[number]['value']

// TODO(216): Most Saved joins as the default once products can be saved. There
// is no product save yet, so the page sorts Newest first (ticket 216, Out).
export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price', label: 'Price Low to High' },
] as const
export type SortKey = (typeof SORT_OPTIONS)[number]['value']
export const DEFAULT_SORT: SortKey = 'newest'

export type FilterGroup = 'get' | 'type' | 'price'

// ─── Items ───────────────────────────────────────────────────────────────────

/** One item on a department page: the card plus what the filters read. */
export interface DeptItem {
  item: ShopItem
  /** The product type as saved, one of DEPARTMENT_TYPES or null. */
  type: string | null
  createdAt: string
  /** A seller item's price on both ends; a directory item's range. */
  lowCents: number
  highCents: number
  /** "seller:{listing id}" or "directory:{brand id}", for the brand count. */
  brandKey: string
  ships: boolean
  digital: boolean
  /** Approved stockist stores (physical, active). */
  storeIds: string[]
  /** Where it can be had in person: stockist stores, and the shop for pickup. */
  places: LatLng[]
}

/** What the browser knows that the URL doesn't: the shopper's picked stores. */
export interface FilterContext {
  myStoreIds: ReadonlySet<string>
}

// ─── The URL ─────────────────────────────────────────────────────────────────

export interface DeptFilters {
  get: GetOption[]
  /** Type slugs, e.g. "hair-care". */
  types: string[]
  price: PriceBand[]
  sort: SortKey
  /** Set exactly when `get` has "near". */
  near: LatLng | null
}

export const EMPTY_FILTERS: DeptFilters = { get: [], types: [], price: [], sort: DEFAULT_SORT, near: null }

/** "Skin & Body" → "skin-body" */
export function typeSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** The department's types with their slugs, in the editor's order. */
export function departmentTypes(department: ProductDepartment): Array<{ value: string; label: string }> {
  return DEPARTMENT_TYPES[department].map((label) => ({ value: typeSlug(label), label }))
}

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams

function read(params: RawParams, key: string): string[] {
  const raw = params instanceof URLSearchParams ? params.getAll(key) : params[key]
  const list = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw]
  return list.flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase())
}

/** Known values in the option order, once each. */
function pick<T extends string>(wanted: string[], options: readonly { value: T }[]): T[] {
  return options.filter((o) => wanted.includes(o.value)).map((o) => o.value)
}

function coord(params: RawParams, key: string, limit: number): number | null {
  const [raw] = read(params, key)
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null
}

/** The filters in a URL. Unknown values are dropped, never an error. */
export function parseDeptFilters(params: RawParams, department: ProductDepartment): DeptFilters {
  const lat = coord(params, 'lat', 90)
  const lng = coord(params, 'lng', 180)
  const near = lat !== null && lng !== null ? { lat, lng } : null
  let get = pick(read(params, 'get'), GET_OPTIONS)
  if (!near) get = get.filter((g) => g !== 'near')
  const [sortRaw] = read(params, 'sort')
  return {
    get,
    types: pick(read(params, 'type'), departmentTypes(department)),
    price: pick(read(params, 'price'), PRICE_BANDS),
    sort: pick(sortRaw ? [sortRaw] : [], SORT_OPTIONS)[0] ?? DEFAULT_SORT,
    near: get.includes('near') ? near : null,
  }
}

/** The query string for some filters, in a fixed order. Defaults are left out. */
export function deptQuery(f: DeptFilters): string {
  const q = new URLSearchParams()
  if (f.get.length) q.set('get', f.get.join(','))
  if (f.types.length) q.set('type', f.types.join(','))
  if (f.price.length) q.set('price', f.price.join(','))
  if (f.sort !== DEFAULT_SORT) q.set('sort', f.sort)
  if (f.near && f.get.includes('near')) {
    q.set('lat', String(roundCoord(f.near.lat)))
    q.set('lng', String(roundCoord(f.near.lng)))
  }
  return q.toString()
}

/** Adds or removes one option. Removing Near You forgets the point too. */
export function toggleFilter(f: DeptFilters, group: FilterGroup, value: string, near?: LatLng | null): DeptFilters {
  const flip = <T extends string>(list: T[], order: readonly { value: T }[]): T[] => {
    const next = list.includes(value as T) ? list.filter((v) => v !== value) : [...list, value as T]
    return pick(next, order)
  }
  if (group === 'get') {
    const get = flip(f.get, GET_OPTIONS)
    const on = get.includes('near')
    const point = on ? (near ?? f.near) : null
    if (on && !point) return f
    return { ...f, get, near: point }
  }
  if (group === 'price') return { ...f, price: flip(f.price, PRICE_BANDS) }
  return { ...f, types: f.types.includes(value) ? f.types.filter((v) => v !== value) : [...f.types, value] }
}

export function clearFilters(f: DeptFilters): DeptFilters {
  return { ...EMPTY_FILTERS, sort: f.sort }
}

export function activeCount(f: DeptFilters): number {
  return f.get.length + f.types.length + f.price.length
}

// ─── Matching ────────────────────────────────────────────────────────────────

function matchGet(d: DeptItem, option: GetOption, f: DeptFilters, ctx: FilterContext): boolean {
  switch (option) {
    case 'ships':
      return d.ships
    case 'digital':
      return d.digital
    case 'stores':
      return d.storeIds.some((id) => ctx.myStoreIds.has(id))
    case 'near': {
      const point = f.near
      return point !== null && d.places.some((p) => distanceMiles(point, p) <= NEAR_MILES)
    }
  }
}

function matchPrice(d: DeptItem, band: PriceBand): boolean {
  const b = PRICE_BANDS.find((p) => p.value === band)!
  const low = Math.min(d.lowCents, d.highCents)
  const high = Math.max(d.lowCents, d.highCents)
  return low <= b.max && high >= b.min
}

function matchGroup(d: DeptItem, group: FilterGroup, f: DeptFilters, ctx: FilterContext): boolean {
  if (group === 'get') return f.get.length === 0 || f.get.some((g) => matchGet(d, g, f, ctx))
  if (group === 'type') return f.types.length === 0 || (d.type !== null && f.types.includes(typeSlug(d.type)))
  return f.price.length === 0 || f.price.some((p) => matchPrice(d, p))
}

const GROUPS: FilterGroup[] = ['get', 'type', 'price']

/** The items the grid shows, before sorting. */
export function applyFilters(items: readonly DeptItem[], f: DeptFilters, ctx: FilterContext): DeptItem[] {
  return items.filter((d) => GROUPS.every((g) => matchGroup(d, g, f, ctx)))
}

/**
 * Each option's count: the other groups' filters, plus this one option. With
 * nothing else picked in its group, that is exactly what the grid would show.
 */
export function optionCounts(
  items: readonly DeptItem[],
  f: DeptFilters,
  ctx: FilterContext
): Record<FilterGroup, Record<string, number>> {
  const out: Record<FilterGroup, Record<string, number>> = { get: {}, type: {}, price: {} }
  for (const group of GROUPS) {
    const rest = items.filter((d) => GROUPS.every((g) => g === group || matchGroup(d, g, f, ctx)))
    if (group === 'get') {
      for (const o of GET_OPTIONS) out.get[o.value] = rest.filter((d) => matchGet(d, o.value, f, ctx)).length
    } else if (group === 'price') {
      for (const o of PRICE_BANDS) out.price[o.value] = rest.filter((d) => matchPrice(d, o.value)).length
    } else {
      for (const d of rest) {
        if (d.type === null) continue
        const slug = typeSlug(d.type)
        out.type[slug] = (out.type[slug] ?? 0) + 1
      }
    }
  }
  return out
}

export function sortItems(items: readonly DeptItem[], sort: SortKey): DeptItem[] {
  const newest = (a: DeptItem, b: DeptItem) => b.createdAt.localeCompare(a.createdAt) || a.item.id.localeCompare(b.item.id)
  if (sort === 'price') return [...items].sort((a, b) => a.lowCents - b.lowCents || newest(a, b))
  return [...items].sort(newest)
}

// ─── Words ───────────────────────────────────────────────────────────────────

/** "148 products from 36 Black-owned brands" */
export function countLine(items: readonly DeptItem[]): string {
  const n = items.length
  const m = new Set(items.map((d) => d.brandKey)).size
  return `${n} ${n === 1 ? 'product' : 'products'} from ${m} Black-owned ${m === 1 ? 'brand' : 'brands'}`
}

/** "64 results" */
export function resultsLine(n: number): string {
  return `${n} ${n === 1 ? 'result' : 'results'}`
}

export interface Chip {
  group: FilterGroup
  value: string
  label: string
}

/** The active filters, as removable chips, in group order. */
export function filterChips(f: DeptFilters, department: ProductDepartment): Chip[] {
  const types = departmentTypes(department)
  return [
    ...f.get.map((v) => ({ group: 'get' as const, value: v, label: GET_OPTIONS.find((o) => o.value === v)!.label })),
    ...f.types.map((v) => ({ group: 'type' as const, value: v, label: types.find((t) => t.value === v)?.label ?? v })),
    ...f.price.map((v) => ({ group: 'price' as const, value: v, label: PRICE_BANDS.find((o) => o.value === v)!.label })),
  ]
}
