// Ticket 215: what a Shop card says. Pure, so the home rows, the department
// pages (216) and the product page rows (217) word an item the same way.
//
// A card mixes two kinds of item:
//   * a seller item, sold here through the cart: "Ships to you · $9.00";
//   * a directory item, a brand we list but don't sell for: only ever the
//     brand's range, "$6 to $8 at stores", never one price.
// "Near you · 0.8 mi" is for a directory item at a store the shopper picked (217).

import { DEPARTMENT_LABELS, isProductDepartment, type ProductDepartment } from './departments'
import { distanceLabel } from './myStores/shared'

export type HowYouGetIt =
  | { kind: 'ships'; cents: number }
  | { kind: 'pickup'; cents: number }
  | { kind: 'download'; cents: number }
  | { kind: 'stores'; lowCents: number; highCents: number }
  | { kind: 'near'; miles: number }

export interface ShopItem {
  kind: 'seller' | 'directory'
  id: string
  slug: string
  name: string
  department: ProductDepartment | null
  imageUrl: string | null
  brand: string
  city: string | null
  how: HowYouGetIt
}

/** Exact money for an item sold here: "$9.00". */
export function sellerPrice(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

/** A brand's store price: "$6", or "$6.50" when there are cents. */
export function storePrice(cents: number): string {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })
}

/** "$6 to $8 at stores". A range whose ends match reads "About $8 at stores". */
export function storeRangeLine(lowCents: number, highCents: number): string {
  const low = Math.min(lowCents, highCents)
  const high = Math.max(lowCents, highCents)
  if (low === high) return `About ${storePrice(low)} at stores`
  return `${storePrice(low)} to ${storePrice(high)} at stores`
}

/** The one how-you-get-it line on a card. */
export function howLine(how: HowYouGetIt): string {
  switch (how.kind) {
    case 'ships':
      return `Ships to you · ${sellerPrice(how.cents)}`
    case 'pickup':
      return `Pickup at the shop · ${sellerPrice(how.cents)}`
    case 'download':
      return `Instant download · ${sellerPrice(how.cents)}`
    case 'stores':
      return storeRangeLine(how.lowCents, how.highCents)
    case 'near':
      return `Near you · ${distanceLabel(how.miles)}`
  }
}

/** "Made by Brand B · Atlanta", or without the city when we don't have one. */
export function madeByLine(brand: string, city: string | null): string {
  return city ? `Made by ${brand} · ${city}` : `Made by ${brand}`
}

export function departmentLabel(department: string | null): string | null {
  return isProductDepartment(department) ? DEPARTMENT_LABELS[department] : null
}

/** A seller item's line from the purchasable view's columns. */
export function sellerHow(row: {
  product_kind?: string | null
  shipping_options: string | null
  min_price_cents: number
}): HowYouGetIt {
  if (row.product_kind === 'digital' || row.shipping_options === 'digital') {
    return { kind: 'download', cents: row.min_price_cents }
  }
  if (row.shipping_options === 'pickup') return { kind: 'pickup', cents: row.min_price_cents }
  return { kind: 'ships', cents: row.min_price_cents }
}

/** Where a card goes. Seller and directory items share one URL space (ticket 211). */
export function productHref(slug: string): string {
  return `/marketplace/products/${encodeURIComponent(slug)}`
}

/** A department's page (216). Services keep their own page. */
export function departmentHref(department: ProductDepartment | 'services'): string {
  return department === 'services' ? '/marketplace/services' : `/marketplace/d/${department}`
}
