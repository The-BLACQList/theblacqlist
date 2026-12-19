// Ticket 407 (round 8b "B, Mapped", founder 2026-12-18): the 406 map on
// Shop My List. Pins are the stops: the shopper's stores in In Your Stores
// and the shops in Near You. Ships to You and We Don't Have These Yet have
// no pin. Pure and client-safe, so it is unit-tested.

import { orderStores, type MapItem, type MapStore, type PlacedStore } from '@/lib/marketplace/map/storeMap'
import type { MyStore } from '@/lib/marketplace/myStores/shared'
import { rangeText } from '@/lib/marketplace/productPageShared'
import { productHref, sellerPrice } from '@/lib/marketplace/shopItem'

import { bestTag, chosenVariant, nearStops, type GroupedList, type ListProduct } from './shopList'

/** "$6 to $8" for a directory item, "$9.00" for a seller item. */
export function listPriceText(p: ListProduct): string | null {
  if (p.lowCents !== null && p.highCents !== null) return rangeText(p.lowCents, p.highCents)
  return p.priceCents !== null ? sellerPrice(p.priceCents) : null
}

/** The variant a store sheet's Add adds: a seller item with one in-stock variant. */
function oneVariant(p: ListProduct): string | null {
  if (p.kind !== 'seller') return null
  const inStock = p.variants.filter((v) => v.available === null || v.available > 0)
  return inStock.length === 1 ? (chosenVariant(p, undefined)?.id ?? null) : null
}

function mapItem(p: ListProduct, dates: Pick<MapItem, 'brandUpdatedAt' | 'reportedAt' | 'pickup'>): MapItem {
  return {
    id: p.id,
    name: p.name,
    href: productHref(p.slug),
    photo: p.imageUrl,
    priceText: listPriceText(p),
    variantId: oneVariant(p),
    ...dates,
  }
}

/**
 * The map's stores, in the 406 order: the shopper's stores first (their own
 * order), then the Near You shops, fewest stops first. A store or shop with
 * no point is left to its row; ProductMap draws only stores with a point.
 */
export function listMapStores(g: GroupedList, myStores: readonly MyStore[]): PlacedStore[] {
  const byId = new Map(myStores.map((s) => [s.id, s]))
  const stores: MapStore[] = []
  for (const { storeId, items } of g.stores) {
    const s = byId.get(storeId)
    if (!s) continue
    stores.push({
      id: s.id,
      name: s.name,
      street: s.address,
      city: s.city,
      state: s.state,
      zip: null,
      lat: s.lat ?? null,
      lng: s.lng ?? null,
      distanceMi: null,
      items: items.map(({ product }) => {
        const tag = bestTag(product)
        const t = tag?.kind === 'in_your_stores' ? tag : null
        return mapItem(product, { brandUpdatedAt: t?.brandUpdatedAt ?? null, reportedAt: t?.reportedAt ?? null })
      }),
    })
  }
  for (const stop of nearStops(g.near)) {
    stores.push({
      id: `shop:${stop.shop.id}`,
      name: stop.shop.name,
      street: null,
      city: null,
      state: null,
      zip: null,
      lat: stop.point?.lat ?? null,
      lng: stop.point?.lng ?? null,
      distanceMi: stop.miles,
      items: stop.items.map(({ product }) => mapItem(product, { brandUpdatedAt: null, reportedAt: null, pickup: true })),
    })
  }
  return orderStores(
    stores,
    g.stores.map((s) => s.storeId)
  )
}
