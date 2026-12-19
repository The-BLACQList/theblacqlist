// Ticket 406: the product map's stores, their order and their words. Pure and
// client-safe: the product page (217), Find It Near You (405) and the list
// results (407) all build a MapStore list and hand it to ProductMap.
//
// Round 8b map rules (founder 2026-12-18, Creative Studio's wording):
//   * One teardrop per store. No photos, counts or badges on pins.
//   * "Map rule: your stores first, then the fewest stops nearby."
//   * Freshness lines never say "In Stock".

import { distanceLabel } from '@/lib/marketplace/myStores/shared'
import { shortDate } from '@/lib/marketplace/productPageShared'
import { stockistFreshness, type StockistFreshness } from '@/lib/marketplace/stockistFreshness'

/** One item a store has, as the store sheet lists it. */
export interface MapItem {
  id: string
  name: string
  /** The product page, or null when the sheet is already on it. */
  href: string | null
  photo: string | null
  priceText: string | null
  /** A seller variant the shopper can add from the sheet. Directory items have none. */
  variantId: string | null
  /** The stockist row's dates (213). Null for the shop's own pickup. */
  brandUpdatedAt: string | null
  reportedAt: string | null
  /** The shop itself, for pickup: no stock list behind it. */
  pickup?: boolean
}

/** A physical store with the wanted items it has. */
export interface MapStore {
  id: string
  name: string
  street: string | null
  city: string | null
  state: string | null
  zip: string | null
  lat: number | null
  lng: number | null
  /** Miles from the shopper's ZIP or nearest store, when known. */
  distanceMi: number | null
  items: MapItem[]
}

export interface PlacedStore extends MapStore {
  /** One of the shopper's stores (214). */
  picked: boolean
}

export function hasPoint<T extends Pick<MapStore, 'lat' | 'lng'>>(s: T): s is T & { lat: number; lng: number } {
  return typeof s.lat === 'number' && typeof s.lng === 'number' && Number.isFinite(s.lat) && Number.isFinite(s.lng)
}

/** One entry per store id, with each store's items listed once. */
function merged(stores: readonly MapStore[]): MapStore[] {
  const byId = new Map<string, MapStore>()
  for (const s of stores) {
    const prev = byId.get(s.id)
    const items = [...(prev?.items ?? []), ...s.items]
    const seen = new Set<string>()
    byId.set(s.id, {
      ...(prev ?? s),
      items: items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true))),
    })
  }
  return [...byId.values()]
}

/** Nearer first; a store with no distance goes after one with a distance. Then by name. */
function nearer(a: MapStore, b: MapStore): number {
  if (a.distanceMi !== b.distanceMi) {
    if (a.distanceMi === null) return 1
    if (b.distanceMi === null) return -1
    return a.distanceMi - b.distanceMi
  }
  return a.name.localeCompare(b.name)
}

/**
 * "Your stores first, then the fewest stops nearby." The shopper's stores come
 * first, in their own order. The rest follow greedily: each next store is the
 * one that adds the most items not yet covered, nearer first on a tie, so the
 * first few stops cover as much of the list as they can.
 */
export function orderStores(stores: readonly MapStore[], pickedIds: readonly string[]): PlacedStore[] {
  const rank = new Map(pickedIds.map((id, i) => [id, i]))
  const all = merged(stores)
  const mine = all.filter((s) => rank.has(s.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
  const covered = new Set(mine.flatMap((s) => s.items.map((i) => i.id)))
  const out: PlacedStore[] = mine.map((s) => ({ ...s, picked: true }))

  let rest = all.filter((s) => !rank.has(s.id))
  while (rest.length > 0) {
    let best = rest[0]!
    let bestGain = -1
    for (const s of rest) {
      const gain = s.items.filter((i) => !covered.has(i.id)).length
      if (gain > bestGain || (gain === bestGain && nearer(s, best) < 0)) {
        best = s
        bestGain = gain
      }
    }
    for (const i of best.items) covered.add(i.id)
    out.push({ ...best, picked: false })
    rest = rest.filter((s) => s.id !== best.id)
  }
  return out
}

export interface FreshnessLine {
  kind: StockistFreshness | 'pickup'
  text: string
}

/**
 * The line under an item at a store. Current rows say who reported it; stale
 * and reported rows say so, with an icon beside them (never colour alone).
 */
export function freshnessLine(item: Pick<MapItem, 'brandUpdatedAt' | 'reportedAt' | 'pickup'>, now: Date = new Date()): FreshnessLine {
  if (item.pickup) return { kind: 'pickup', text: 'Pickup at the Shop' }
  const kind = stockistFreshness({ brand_updated_at: item.brandUpdatedAt, reported_missing_at: item.reportedAt }, now)
  if (kind === 'reported') {
    return {
      kind,
      text: item.reportedAt ? `A Shopper Said It’s Not There · ${shortDate(item.reportedAt)}` : 'A Shopper Said It’s Not There',
    }
  }
  if (kind === 'stale') return { kind, text: 'Older · Not Updated in 3 Months' }
  return {
    kind,
    text: item.brandUpdatedAt ? `Reported by the Brand · Updated ${shortDate(item.brandUpdatedAt)}` : 'Reported by the Brand',
  }
}

/** "Near Atlanta, GA", from the shopper's first store with a city. Null with none. */
export function nearPlace(stores: ReadonlyArray<{ city: string | null; state: string | null }>): string | null {
  const s = stores.find((x) => x.city?.trim())
  if (!s) return null
  const city = s.city!.trim()
  const state = s.state?.trim()
  return state ? `${city}, ${state}` : city
}

/** "8 Oak Ave, Atlanta, GA" */
export function storeAddress(s: Pick<MapStore, 'street' | 'city' | 'state'>): string {
  const cityState = [s.city?.trim(), s.state?.trim()].filter(Boolean).join(', ')
  return [s.street?.trim(), cityState].filter(Boolean).join(', ')
}

/** "1.4 mi · 8 Oak Ave, Atlanta, GA" */
export function storeMeta(s: Pick<MapStore, 'street' | 'city' | 'state' | 'distanceMi'>): string {
  const parts: string[] = []
  if (typeof s.distanceMi === 'number') parts.push(distanceLabel(s.distanceMi))
  const where = storeAddress(s)
  if (where) parts.push(where)
  return parts.join(' · ')
}

/** "1 Item Listed on The BLACQList" */
export function itemsHeading(n: number): string {
  return `${n} ${n === 1 ? 'Item' : 'Items'} Listed on The BLACQList`
}

/** Changes only when the set of pins moves, so the view fits once per set. */
export function pinSetKey(stores: ReadonlyArray<Pick<PlacedStore, 'id' | 'lat' | 'lng' | 'picked'>>): string {
  return stores.map((s) => `${s.id}:${s.lat}:${s.lng}:${s.picked ? 1 : 0}`).join('|')
}
