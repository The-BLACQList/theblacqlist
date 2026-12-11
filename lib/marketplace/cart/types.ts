// Ticket 225. Shapes the cart passes around. CartView is what the /cart page
// and the API answer with; the rest are inputs to building it.

import type { ShippingProfileRate } from './shipping'

/** One cart line as stored: in cart_items, or in localStorage signed out. */
export interface StoredLine {
  variantId: string
  quantity: number
  savedForLater: boolean
}

/** What the catalog says about one variant right now. */
export interface CatalogVariant {
  variantId: string
  productId: string
  listingId: string
  productName: string
  productSlug: string
  /** "Size: S, Color: Red", or null when the product has no options. */
  optionsLabel: string | null
  /** Product name plus option values: "Smoked Pepper Sauce, 5 oz". */
  itemName: string
  priceCents: number | null
  image: { src: string; unoptimized: boolean } | null
  productKind: 'physical' | 'digital'
  shippingProfileId: string | null
  /** Units free to buy: stock less open reservations. null is unlimited. */
  available: number | null
  isActive: boolean
  /** The product is in marketplace_purchasable_products. */
  productPurchasable: boolean
}

export interface CatalogShop {
  listingId: string
  name: string
  slug: string
  /** "Atlanta, GA", or null. */
  place: string | null
  /** RETURN_POLICY_LABELS value, or null when the seller set none. */
  returnsLabel: string | null
}

export interface CartCatalog {
  variants: ReadonlyMap<string, CatalogVariant>
  shops: ReadonlyMap<string, CatalogShop>
  profiles: ReadonlyMap<string, ShippingProfileRate>
}

export type RemovedReason = 'sold_out' | 'unavailable'

export interface CartLine {
  variantId: string
  productName: string
  productSlug: string
  optionsLabel: string | null
  /** Product name plus options, as notices name it. */
  itemName: string
  image: { src: string; unoptimized: boolean } | null
  productKind: 'physical' | 'digital'
  unitCents: number
  quantity: number
  lineCents: number
  /** The most this line may hold: stock, capped at 20. */
  maxQuantity: number
  /** Shown as "{n} left" when stock is low; null otherwise. */
  left: number | null
  /** False only on a saved line that can't be bought right now. */
  available: boolean
}

export interface CartShop {
  listingId: string
  name: string
  slug: string
  place: string | null
  returnsLabel: string | null
  lines: CartLine[]
  units: number
  subtotalCents: number
  shippingCents: number
  freeOverCents: number | null
  freeApplied: boolean
  shipsIn: { min: number; max: number } | null
  digitalOnly: boolean
}

export interface CartView {
  shops: CartShop[]
  saved: CartLine[]
  /** One line each, shown once in the notice box. */
  notices: string[]
  /** Units across shops, saved lines left out. The header count. */
  itemCount: number
  subtotalCents: number
  shippingCents: number
  /** Items plus shipping. Tax is added at checkout. */
  totalCents: number
}
