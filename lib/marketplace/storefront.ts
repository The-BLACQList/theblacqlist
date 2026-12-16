// Track 3c storefront (founder pick "mix of b and c", 2026-12-15): sort,
// sections by department and the Shop Policies lines. Pure, so they are
// unit-tested.

import { SHOPPER_DEPARTMENTS, shopperDepartmentLabel, type ProductDepartment } from './departments'
import { returnsLine, shippingPriceLine, shipsInLine } from './productPageShared'

export const STOREFRONT_SORTS = [
  { key: 'newest', label: 'Newest' },
  { key: 'price_low', label: 'Lowest Price' },
  { key: 'price_high', label: 'Highest Price' },
  { key: 'name', label: 'A to Z' },
] as const

export type StorefrontSort = (typeof STOREFRONT_SORTS)[number]['key']

export function cleanSort(s: string | string[] | null | undefined): StorefrontSort {
  const one = Array.isArray(s) ? s[0] : s
  return STOREFRONT_SORTS.some((o) => o.key === one) ? (one as StorefrontSort) : 'newest'
}

export function sortHref(slug: string, sort: StorefrontSort): string {
  return sort === 'newest' ? `/vendors/${slug}` : `/vendors/${slug}?sort=${sort}`
}

interface SortableRow {
  name: string
  min_price_cents: number | null
  created_at: string | null
}

/** A sorted copy. Ties fall back to the name, so the order never jumps. */
export function sortRows<T extends SortableRow>(rows: readonly T[], sort: StorefrontSort): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name)
  const price = (r: T) => r.min_price_cents ?? Number.MAX_SAFE_INTEGER
  const time = (r: T) => (r.created_at ? Date.parse(r.created_at) : 0)
  const copy = [...rows]
  switch (sort) {
    case 'price_low':
      return copy.sort((a, b) => price(a) - price(b) || byName(a, b))
    case 'price_high':
      return copy.sort((a, b) => price(b) - price(a) || byName(a, b))
    case 'name':
      return copy.sort(byName)
    default:
      return copy.sort((a, b) => time(b) - time(a) || byName(a, b))
  }
}

export interface DepartmentSection<T> {
  department: ProductDepartment | null
  title: string
  items: T[]
}

export const OTHER_SECTION = 'More Items'

/**
 * Items in Shop bar order, one section per department, keeping the order
 * given inside each. Items with no department go last.
 */
export function sectionsByDepartment<T extends { department: ProductDepartment | null }>(
  items: readonly T[]
): DepartmentSection<T>[] {
  const groups = new Map<ProductDepartment | null, T[]>()
  for (const item of items) {
    const list = groups.get(item.department) ?? []
    list.push(item)
    groups.set(item.department, list)
  }
  const order: (ProductDepartment | null)[] = [
    ...SHOPPER_DEPARTMENTS.filter((d) => d !== 'services'),
    null,
  ]
  return order.flatMap((d) => {
    const list = groups.get(d)
    if (!list?.length) return []
    return [{ department: d, title: d ? shopperDepartmentLabel(d) : OTHER_SECTION, items: list }]
  })
}

export interface PolicyLine {
  kind: 'shipping' | 'returns' | 'pickup'
  title: string
  lines: string[]
}

/** Shop Policies: what a shopper wants to know before they buy. */
export function shopPolicies(input: {
  ships: boolean
  pickup: boolean
  city: string | null
  profile: {
    base_cents: number
    free_over_cents: number | null
    processing_days_min: number
    processing_days_max: number
  } | null
  returnPolicy: string | null
  returnNote: string | null
}): PolicyLine[] {
  const out: PolicyLine[] = []
  if (input.ships && input.profile) {
    out.push({
      kind: 'shipping',
      title: 'Shipping',
      lines: [
        shipsInLine(input.profile.processing_days_min, input.profile.processing_days_max),
        shippingPriceLine(input.profile),
      ],
    })
  }
  const returns = returnsLine(input.returnPolicy)
  if (returns) {
    const note = input.returnNote?.trim()
    out.push({ kind: 'returns', title: 'Returns', lines: note ? [returns, note] : [returns] })
  }
  if (input.pickup) {
    out.push({
      kind: 'pickup',
      title: 'Pickup',
      lines: [input.city ? `Pick up from the shop in ${input.city}.` : 'Pick up from the shop.'],
    })
  }
  return out
}
