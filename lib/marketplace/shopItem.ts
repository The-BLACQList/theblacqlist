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
  /** Track 3: the seller's compare-at price. Above the price it shows struck through. */
  wasCents?: number | null
  /** Track 3: when the item went up, for the New badge. */
  createdAt?: string | null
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

// ─── Track 3: the one card (founder pick "mix of b and c", 2026-12-15) ───────
//
// Shop name, item name, a price row with a struck-through compare-at price on
// sale, and one way-you-get-it line: "Ships From Atlanta". A New badge marks
// items up in the last NEW_FOR_DAYS days.

/** An item up for fewer days than this wears the New badge. */
export const NEW_FOR_DAYS = 14

export function isNewItem(createdAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!createdAt) return false
  const t = Date.parse(createdAt)
  if (Number.isNaN(t)) return false
  const age = now.getTime() - t
  return age >= 0 && age < NEW_FOR_DAYS * 86_400_000
}

/** The card's price row. `was` is set only when the item is on sale. */
export function cardPrice(item: Pick<ShopItem, 'how' | 'wasCents'>): { now: string; was: string | null } | null {
  const how = item.how
  switch (how.kind) {
    case 'ships':
    case 'pickup':
    case 'download': {
      const was = item.wasCents && item.wasCents > how.cents ? sellerPrice(item.wasCents) : null
      return { now: sellerPrice(how.cents), was }
    }
    case 'stores': {
      const low = Math.min(how.lowCents, how.highCents)
      const high = Math.max(how.lowCents, how.highCents)
      return { now: low === high ? `About ${storePrice(low)}` : `${storePrice(low)} to ${storePrice(high)}`, was: null }
    }
    case 'near':
      return null
  }
}

/** The card's way-you-get-it line, without the price. */
export function wayLine(item: Pick<ShopItem, 'how' | 'city'>): string {
  switch (item.how.kind) {
    case 'ships':
      return item.city ? `Ships From ${item.city}` : 'Ships to You'
    case 'pickup':
      return item.city ? `Pickup in ${item.city}` : 'Pickup at the Shop'
    case 'download':
      return 'Instant Download'
    case 'stores':
      return 'Sold at Local Stores'
    case 'near':
      return `Near You · ${distanceLabel(item.how.miles)}`
  }
}

/** The columns a seller card reads from the purchasable view. */
export interface SellerCardRow {
  id: string
  global_slug: string
  name: string
  department: string | null
  cover_image_url: string | null
  min_price_cents: number
  compare_at_price_cents?: number | null
  shipping_options: string | null
  product_kind?: string | null
  created_at?: string | null
}

/** One seller item as a Shop card, from a purchasable row and its shop. */
export function sellerItem(r: SellerCardRow, shop: { name: string; city: string | null }): ShopItem {
  return {
    kind: 'seller',
    id: r.id,
    slug: r.global_slug,
    name: r.name,
    department: isProductDepartment(r.department) ? r.department : null,
    imageUrl: r.cover_image_url,
    brand: shop.name,
    city: shop.city,
    how: sellerHow(r),
    wasCents: r.compare_at_price_cents ?? null,
    createdAt: r.created_at ?? null,
  }
}

/** A directory_products row with its brand, as the Shop card reads it. */
export interface DirectoryCardRow {
  id: string
  name: string
  global_slug: string
  department: string | null
  image_path: string | null
  price_low_cents: number
  price_high_cents: number
  created_at: string | null
  directory_brands: unknown
}

/** Track 3c: one directory item as a Shop card. The image path is resolved by the caller. */
export function directoryItem(r: DirectoryCardRow, imageUrl: string | null): ShopItem {
  const brand = r.directory_brands as { name: string; city: string | null } | null
  return {
    kind: 'directory',
    id: r.id,
    slug: r.global_slug,
    name: r.name,
    department: isProductDepartment(r.department) ? r.department : null,
    imageUrl,
    brand: brand?.name ?? '',
    city: brand?.city ?? null,
    how: { kind: 'stores', lowCents: r.price_low_cents, highCents: r.price_high_cents },
    createdAt: r.created_at,
  }
}
