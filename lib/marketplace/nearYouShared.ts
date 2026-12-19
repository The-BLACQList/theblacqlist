// Ticket 405 (round 8b "B, Mapped", founder 2026-12-18): Find It Near You on
// the Shop home. What the server hands the browser, and how the browser picks
// the chips and the store rows. Pure and client-safe, so it is unit-tested;
// the read is lib/marketplace/nearYou.ts.
//
// The page is cached for everyone, so the server sends the newest approved
// stockist rows at stores with a point, and the browser narrows them to the
// shopper's stores (214) and the stores within 25 miles of them. With no
// stores picked it shows the newest rows anywhere. It never asks for the
// shopper's location.

import { NEAR_MILES } from './myStores/shared'
import { placeDistance, type PagePlace, type PickedPlace } from './productPageShared'
import { orderStores, type MapStore, type PlacedStore } from './map/storeMap'

/** Chips, at most. */
export const NEAR_YOU_CHIPS = 8

/** A product with at least one store on the map. */
export interface NearProduct {
  id: string
  kind: 'seller' | 'directory'
  href: string
  name: string
  /** The brand for a directory item, the shop for a seller item. */
  brand: string
  photo: string | null
  /** "$9.00", or "$6 to $8" for a directory item. */
  priceText: string | null
  /** Set when the item also sells in our cart and ships. */
  ships: {
    priceText: string
    shipsBy: string | null
    /** The one variant Add to Cart adds; null when there are options to choose. */
    variantId: string | null
  } | null
}

/** One approved stockist row at an active physical store with a point. */
export interface NearStockist {
  stockistId: string
  productId: string
  store: PagePlace
  brandUpdatedAt: string | null
  reportedAt: string | null
}

export interface NearYouData {
  /** Newest stockist row first. */
  products: NearProduct[]
  stockists: NearStockist[]
}

/** 'yours': measured from the shopper's stores. 'anywhere': no stores picked. */
export type NearMode = 'yours' | 'anywhere'

interface Reach {
  picked: boolean
  miles: number | null
}

/** How a stockist's store sits for this shopper, or null when it is too far. */
function reach(s: NearStockist, picks: readonly PickedPlace[], pickedIds: ReadonlySet<string>): Reach | null {
  if (pickedIds.has(s.store.id)) return { picked: true, miles: 0 }
  const d = placeDistance(s.store, { kind: 'none' }, picks)
  if (!d || d.miles > NEAR_MILES) return null
  return { picked: false, miles: d.miles }
}

/**
 * The chips: products stocked at the shopper's stores first, then by their
 * nearest store, at most NEAR_YOU_CHIPS. With no stores picked, the newest
 * rows anywhere. An empty list draws "No Stock Lists Near You Yet."
 */
export function nearChips(data: NearYouData, picks: readonly PickedPlace[]): { mode: NearMode; products: NearProduct[] } {
  if (picks.length === 0) return { mode: 'anywhere', products: data.products.slice(0, NEAR_YOU_CHIPS) }
  const pickedIds = new Set(picks.map((p) => p.id))
  const best = new Map<string, Reach>()
  for (const s of data.stockists) {
    const r = reach(s, picks, pickedIds)
    if (!r) continue
    const prev = best.get(s.productId)
    if (!prev || (r.picked && !prev.picked) || (r.picked === prev.picked && (r.miles ?? Infinity) < (prev.miles ?? Infinity))) {
      best.set(s.productId, r)
    }
  }
  const order = new Map(data.products.map((p, i) => [p.id, i]))
  const products = data.products
    .filter((p) => best.has(p.id))
    .sort((a, b) => {
      const ra = best.get(a.id)!
      const rb = best.get(b.id)!
      if (ra.picked !== rb.picked) return ra.picked ? -1 : 1
      const dm = (ra.miles ?? Infinity) - (rb.miles ?? Infinity)
      return dm !== 0 ? dm : order.get(a.id)! - order.get(b.id)!
    })
  return { mode: 'yours', products: products.slice(0, NEAR_YOU_CHIPS) }
}

/** A store row: the placed store and the stockist row behind it. */
export interface NearRow {
  store: PlacedStore
  stockist: NearStockist
}

/**
 * The selected product's stores, in the 406 order: the shopper's stores
 * first, then nearer. In 'yours' mode only stores within 25 miles. Each
 * store carries the product as its one item, for the map and its sheet.
 * `reported` holds rows this shopper just reported, with the time.
 */
export function nearRows(
  product: NearProduct,
  data: NearYouData,
  picks: readonly PickedPlace[],
  reported: Readonly<Record<string, string>> = {}
): NearRow[] {
  const pickedIds = new Set(picks.map((p) => p.id))
  const byStore = new Map<string, NearStockist>()
  const stores: MapStore[] = []
  for (const s of data.stockists) {
    if (s.productId !== product.id || byStore.has(s.store.id)) continue
    const r = picks.length === 0 ? null : reach(s, picks, pickedIds)
    if (picks.length > 0 && !r) continue
    const stockist = reported[s.stockistId] ? { ...s, reportedAt: reported[s.stockistId]! } : s
    byStore.set(s.store.id, stockist)
    stores.push({
      id: s.store.id,
      name: s.store.name,
      street: s.store.street,
      city: s.store.city,
      state: s.store.state,
      zip: s.store.zip,
      lat: s.store.lat,
      lng: s.store.lng,
      distanceMi: r && !r.picked ? r.miles : null,
      items: [
        {
          id: product.id,
          name: product.name,
          href: product.href,
          photo: product.photo,
          priceText: product.priceText,
          variantId: product.ships?.variantId ?? null,
          brandUpdatedAt: stockist.brandUpdatedAt,
          reportedAt: stockist.reportedAt,
        },
      ],
    })
  }
  return orderStores(stores, picks.map((p) => p.id)).map((store) => ({ store, stockist: byStore.get(store.id)! }))
}

/** "Thanks. We'll check with Brand B." */
export function reportThanks(brand: string): string {
  return `Thanks. We’ll check with ${brand}.`
}
