// Ticket 219: the "Since" line and Add List to Cart, worked out from the Shop
// catalog alone. No Cue call: the lines are matched as typed, with the same
// scoring Shop My List uses (lib/ai/cue/shopList.ts), so a snapshot taken at
// save time and today's catalog are compared the same way.
//
//   * new options: items the lines match now that they didn't last time, plus
//     stores that stock those matches now and didn't then (approved stockists
//     at active stores).
//   * stores no longer listed: snapshot stores that no longer stock any of the
//     matches: closed, or the stockist row went away.
//   * items not available right now: chosen seller items that aren't in the
//     purchasable catalog now, or whose chosen variant is out of stock.

import { chosenVariant, PRODUCT_SEARCH_RESULTS, scoreCatalog, type CatalogItem, type ListVariant } from '@/lib/ai/cue/shopList'

import { itemKey, type ListSnapshot, type SavedListItem, type SinceCounts } from './shared'

type Catalog = readonly CatalogItem[]

/** As Shop My List: the picked variant if in stock, else the first in stock. */
const pickVariant = (item: CatalogItem, variantId: string | undefined): ListVariant | null =>
  chosenVariant({ ...item.product, tags: [] }, variantId)

function byKey(catalog: Catalog): Map<string, CatalogItem> {
  return new Map(catalog.map((c) => [itemKey(c.product.kind, c.product.id), c]))
}

/** The items the lines match now, plus the chosen ones still listed, and their stores. */
export function snapshotOf(items: readonly SavedListItem[], catalog: Catalog): ListSnapshot {
  const index = byKey(catalog)
  const keys = new Set<string>()
  for (const item of items) {
    for (const s of scoreCatalog([item.text], catalog).slice(0, PRODUCT_SEARCH_RESULTS)) {
      keys.add(itemKey(s.item.product.kind, s.item.product.id))
    }
    if (item.chosen_kind && item.chosen_id) {
      const key = itemKey(item.chosen_kind, item.chosen_id)
      if (index.has(key)) keys.add(key)
    }
  }
  const stores = new Set<string>()
  for (const key of keys) for (const storeId of index.get(key)?.stockists.keys() ?? []) stores.add(storeId)
  return { v: 1, items: [...keys].sort(), stores: [...stores].sort() }
}

/** A chosen seller item that can't be bought now. Directory items are never "not available". */
export function isNotAvailable(item: SavedListItem, index: ReadonlyMap<string, CatalogItem>): boolean {
  if (item.chosen_kind !== 'seller' || !item.chosen_id) return false
  const found = index.get(itemKey('seller', item.chosen_id))
  if (!found) return true
  if (!item.chosen_variant_id) return pickVariant(found, undefined) === null
  return !found.product.variants.some(
    (v) => v.id === item.chosen_variant_id && (v.available === null || v.available > 0)
  )
}

export function sinceCounts(
  snapshot: ListSnapshot,
  items: readonly SavedListItem[],
  catalog: Catalog
): SinceCounts {
  const now = snapshotOf(items, catalog)
  const thenItems = new Set(snapshot.items)
  const thenStores = new Set(snapshot.stores)
  const nowStores = new Set(now.stores)
  const index = byKey(catalog)
  return {
    newOptions:
      now.items.filter((k) => !thenItems.has(k)).length + now.stores.filter((s) => !thenStores.has(s)).length,
    storesGone: snapshot.stores.filter((s) => !nowStores.has(s)).length,
    notAvailable: items.filter((i) => isNotAvailable(i, index)).length,
  }
}

export function notAvailableLines(items: readonly SavedListItem[], catalog: Catalog): boolean[] {
  const index = byKey(catalog)
  return items.map((i) => isNotAvailable(i, index))
}

/**
 * Add List to Cart: one variant per line whose chosen item is a seller item
 * that can be bought now. The picked variant when there was one, else the
 * first in stock, as Shop My List does. The rest are counted, never added.
 */
export function cartVariants(
  items: readonly SavedListItem[],
  catalog: Catalog
): { variantIds: string[]; notAvailable: number } {
  const index = byKey(catalog)
  const variantIds: string[] = []
  let notAvailable = 0
  for (const item of items) {
    if (item.chosen_kind !== 'seller' || !item.chosen_id) continue
    if (isNotAvailable(item, index)) {
      notAvailable += 1
      continue
    }
    const v = pickVariant(index.get(itemKey('seller', item.chosen_id))!, item.chosen_variant_id ?? undefined)
    if (v && !variantIds.includes(v.id)) variantIds.push(v.id)
  }
  return { variantIds, notAvailable }
}
