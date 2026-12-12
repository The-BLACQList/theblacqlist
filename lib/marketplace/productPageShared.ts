// Ticket 217: what the product page knows and says, shared by the server
// loader (lib/marketplace/productPage.ts), the browser parts and the tests.
// Pure and client-safe: no server imports, no React.
//
// Two kinds of item share one page (ticket 211 slugs):
//   * a seller item, sold here through the cart (amended 2026-11-13): a buy
//     box, no outbound Buy, and Where to Buy lists the seller's own ways to get
//     it (the cart, pickup at the shop, stores that stock it);
//   * a directory item, a brand we list but don't sell for: the brand's price
//     range, Add to My List, and Where to Buy with stores and online shops.

import { distanceMiles, type LatLng } from '@/lib/map/distance'

import { distanceLabel, NEAR_MILES } from './myStores/shared'
import { stockistFreshness, type StockistFreshness } from './stockistFreshness'
import { sellerPrice, storePrice } from './shopItem'

// ─── Shapes the loader hands the page ────────────────────────────────────────

/** A physical place on the page: a stockist store, or the shop for pickup. */
export interface PagePlace {
  id: string
  name: string
  street: string | null
  city: string | null
  state: string | null
  zip: string | null
  lat: number | null
  lng: number | null
}

/** One approved stockist row at an active physical store. */
export interface PageStockist {
  stockistId: string
  store: PagePlace
  brandUpdatedAt: string | null
  reportedAt: string | null
}

/** One approved stockist row at an active online store (directory items). */
export interface PageOnlineStore {
  stockistId: string
  storeId: string
  name: string
  url: string
}

/** A variant as the buy box sees it. `available` null = unlimited. */
export interface BuyVariant {
  id: string
  option1: string | null
  option2: string | null
  label: string | null
  priceCents: number
  available: number | null
}

/** A shopper's picked store, with its point when we have one. */
export interface PickedPlace {
  id: string
  name: string
  address: string | null
  city: string | null
  state: string | null
  lat?: number | null
  lng?: number | null
}

// ─── Tabs ────────────────────────────────────────────────────────────────────

export type WhereTab = 'yours' | 'nearby' | 'online'
export const WHERE_TABS: readonly WhereTab[] = ['yours', 'nearby', 'online']

const TAB_NAMES: Record<WhereTab, { long: string; short: string }> = {
  yours: { long: 'Your Stores', short: 'Your Stores' },
  nearby: { long: 'Other Stores Near You', short: 'Nearby' },
  online: { long: 'Online', short: 'Online' },
}

/** "Your Stores · 2", or the phone's short name "Nearby · 3". */
export function tabLabel(tab: WhereTab, count: number, short = false): string {
  return `${short ? TAB_NAMES[tab].short : TAB_NAMES[tab].long} · ${count}`
}

/**
 * The tab the page opens on. A seller item opens on Online, where its own shop
 * is, unless it's pickup at the shop and nothing else. A directory item opens
 * on Your Stores, or on Online when no stores are picked.
 */
export function defaultTab(kind: 'seller' | 'directory', hasPicks: boolean, sellerOnline = true): WhereTab {
  if (kind === 'seller') return sellerOnline ? 'online' : 'nearby'
  return hasPicks ? 'yours' : 'online'
}

/** Arrow keys, Home and End across the tablist, wrapping at the ends. */
export function nextTab(current: WhereTab, key: string): WhereTab | null {
  const i = WHERE_TABS.indexOf(current)
  const n = WHERE_TABS.length
  if (key === 'ArrowRight') return WHERE_TABS[(i + 1) % n]!
  if (key === 'ArrowLeft') return WHERE_TABS[(i - 1 + n) % n]!
  if (key === 'Home') return WHERE_TABS[0]!
  if (key === 'End') return WHERE_TABS[n - 1]!
  return null
}

// ─── Store rows ──────────────────────────────────────────────────────────────

function pointOf(p: { lat?: number | null; lng?: number | null }): LatLng | null {
  return typeof p.lat === 'number' && typeof p.lng === 'number' ? { lat: p.lat, lng: p.lng } : null
}

/** Where distances are measured from. */
export type Origin = { kind: 'you'; point: LatLng } | { kind: 'none' }

export interface Distance {
  miles: number
  /** The picked store it is measured from; null when measured from the shopper. */
  from: string | null
}

export type YourRow =
  | { kind: 'listed'; stockist: PageStockist; distance: Distance | null }
  | { kind: 'missing'; pick: PickedPlace }

export interface NearbyRow {
  kind: 'stockist' | 'pickup'
  place: PagePlace
  stockist: PageStockist | null
  distance: Distance | null
}

/**
 * How far a place is: from the shopper when they shared their location, else
 * from the nearest picked store with a point. Null when neither is known.
 */
export function placeDistance(place: PagePlace, origin: Origin, picks: readonly PickedPlace[]): Distance | null {
  const at = pointOf(place)
  if (!at) return null
  if (origin.kind === 'you') return { miles: distanceMiles(origin.point, at), from: null }
  let best: Distance | null = null
  for (const pick of picks) {
    const p = pointOf(pick)
    if (!p) continue
    const miles = distanceMiles(p, at)
    if (!best || miles < best.miles) best = { miles, from: pick.name }
  }
  return best
}

/**
 * The two store tabs. Your Stores: each picked store, listed ones first, then
 * the picked stores not on the brand's list. Nearby: the other stockists
 * within 25 miles, nearest first, and the shop when it offers pickup (always
 * shown, with its distance when we can tell it).
 */
export function buildStoreRows(args: {
  stockists: readonly PageStockist[]
  picks: readonly PickedPlace[]
  origin: Origin
  pickup?: PagePlace | null
}): { yours: YourRow[]; nearby: NearbyRow[] } {
  const { stockists, picks, origin } = args
  const byStore = new Map(stockists.map((s) => [s.store.id, s]))
  const picked = new Set(picks.map((p) => p.id))

  const listed: YourRow[] = []
  const missing: YourRow[] = []
  for (const pick of picks) {
    const s = byStore.get(pick.id)
    if (s) {
      listed.push({
        kind: 'listed',
        stockist: s,
        distance: origin.kind === 'you' ? placeDistance(s.store, origin, []) : null,
      })
    } else {
      missing.push({ kind: 'missing', pick })
    }
  }

  const nearby: NearbyRow[] = []
  for (const s of stockists) {
    if (picked.has(s.store.id)) continue
    const distance = placeDistance(s.store, origin, picks)
    if (!distance || distance.miles > NEAR_MILES) continue
    nearby.push({ kind: 'stockist', place: s.store, stockist: s, distance })
  }
  nearby.sort((a, b) => a.distance!.miles - b.distance!.miles)
  if (args.pickup) {
    nearby.unshift({ kind: 'pickup', place: args.pickup, stockist: null, distance: placeDistance(args.pickup, origin, picks) })
  }

  return { yours: [...listed, ...missing], nearby }
}

/** True when Nearby can be worked out: a shared location or a picked store with a point. */
export function canMeasure(origin: Origin, picks: readonly PickedPlace[]): boolean {
  return origin.kind === 'you' || picks.some((p) => pointOf(p) !== null)
}

// ─── Row words ───────────────────────────────────────────────────────────────

const SHORT_DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** "Dec 12, 2026" */
export function shortDate(iso: string): string {
  return SHORT_DATE.format(new Date(iso))
}

/** "Kroger · 725 Ponce De Leon Ave NE" */
export function storeLine(place: Pick<PagePlace, 'name' | 'street'>): string {
  return place.street ? `${place.name} · ${place.street}` : place.name
}

/** "2.1 mi" or "2.1 mi from Kroger Edgewood" */
export function distanceText(d: Distance): string {
  return d.from ? `${distanceLabel(d.miles)} from ${d.from}` : distanceLabel(d.miles)
}

/** "2.1 mi · Reported by the brand · updated Dec 12, 2026" */
export function stockistMeta(s: PageStockist, distance: Distance | null): string {
  const parts: string[] = []
  if (distance) parts.push(distanceText(distance))
  parts.push(s.brandUpdatedAt ? `Reported by the brand · updated ${shortDate(s.brandUpdatedAt)}` : 'Reported by the brand')
  return parts.join(' · ')
}

export function rowFreshness(s: PageStockist, now: Date = new Date()): StockistFreshness {
  return stockistFreshness({ brand_updated_at: s.brandUpdatedAt, reported_missing_at: s.reportedAt }, now)
}

/** The note a shopper can send a store that doesn't carry the item yet. Nothing is stored. */
export function askToCarryNote(args: { store: string; product: string; brand: string; url: string }): string {
  return `Hi ${args.store}, I shop with you and would love to find ${args.product} by ${args.brand} on your shelves. Here it is on The BLACQList: ${args.url}`
}

// ─── Prices and the buy box ──────────────────────────────────────────────────

/** "$5 to $7.25". Matching ends read "About $8". */
export function rangeText(lowCents: number, highCents: number): string {
  const low = Math.min(lowCents, highCents)
  const high = Math.max(lowCents, highCents)
  return low === high ? `About ${storePrice(low)}` : `${storePrice(low)} to ${storePrice(high)}`
}

/** "From $16.00" when the variants differ in price, else "$16.00". */
export function fromPrice(variants: readonly Pick<BuyVariant, 'priceCents' | 'available'>[]): string | null {
  const open = variants.filter((v) => v.available !== 0)
  if (open.length === 0) return null
  const prices = open.map((v) => v.priceCents)
  const low = Math.min(...prices)
  return Math.max(...prices) > low ? `From ${sellerPrice(low)}` : sellerPrice(low)
}

/** "Ships in 3 to 5 business days" */
export function shipsInLine(min: number, max: number): string {
  const lo = Math.max(0, Math.min(min, max))
  const hi = Math.max(min, max)
  if (lo === hi) return `Ships in ${hi} business ${hi === 1 ? 'day' : 'days'}`
  return `Ships in ${lo} to ${hi} business days`
}

/** "Shipping $5.00 · Free shipping over $50", "Free shipping" or "Shipping $5.00". */
export function shippingPriceLine(p: { base_cents: number; free_over_cents: number | null }): string {
  if (p.base_cents === 0) return 'Free shipping'
  const base = `Shipping ${sellerPrice(p.base_cents)}`
  return p.free_over_cents !== null ? `${base} · Free shipping over ${storePrice(p.free_over_cents)}` : base
}

const RETURNS_TEXT: Record<string, string> = {
  none: 'Returns: Not Accepted',
  '14_days': 'Returns: Within 14 Days',
  '30_days': 'Returns: Within 30 Days',
}

/** "Returns: Within 30 Days". Null when the shop hasn't set it. */
export function returnsLine(policy: string | null): string | null {
  return policy ? (RETURNS_TEXT[policy] ?? null) : null
}

/** "Digital download · PDF, ZIP", or "Digital download" before a file is known. */
export function digitalLine(formats: readonly string[]): string {
  const list = [...new Set(formats.map((f) => f.toUpperCase()))]
  return list.length ? `Digital download · ${list.join(', ')}` : 'Digital download'
}

/** How many the stepper allows: stock, then the 20 per line cap. */
export function quantityCap(v: Pick<BuyVariant, 'available'>, lineMax: number): number {
  return v.available === null ? lineMax : Math.max(0, Math.min(lineMax, v.available))
}

/** "3 left", shown at low stock or when the shopper reaches the stock cap. */
export function leftLine(v: Pick<BuyVariant, 'available'>, quantity: number, lowAt: number): string | null {
  if (v.available === null || v.available === 0) return null
  return v.available <= lowAt || quantity >= v.available ? `${v.available} left` : null
}

// ─── Variant pickers ─────────────────────────────────────────────────────────

export interface PickerValue {
  value: string
  soldOut: boolean
}

export interface PickerGroup {
  name: string
  values: PickerValue[]
}

export type Selection = { option1: string | null; option2: string | null }

const inStock = (v: BuyVariant) => v.available !== 0

function uniq(list: (string | null)[]): string[] {
  return [...new Set(list.filter((x): x is string => !!x))]
}

/**
 * One group per option the variants use. A first-option value is Sold Out when
 * none of its variants are in stock; a second-option value is Sold Out when
 * the variant with the picked first value and this one isn't, or doesn't exist.
 */
export function pickerGroups(
  variants: readonly BuyVariant[],
  names: { option1: string | null; option2: string | null },
  sel: Selection
): PickerGroup[] {
  const groups: PickerGroup[] = []
  const v1 = uniq(variants.map((v) => v.option1))
  const v2 = uniq(variants.map((v) => v.option2))
  if (v1.length) {
    groups.push({
      name: names.option1 || 'Option',
      values: v1.map((value) => ({
        value,
        soldOut: !variants.some((v) => v.option1 === value && inStock(v)),
      })),
    })
  }
  if (v2.length) {
    groups.push({
      name: names.option2 || 'Option',
      values: v2.map((value) => {
        const match = variants.find((v) => v.option2 === value && (!v1.length || v.option1 === sel.option1))
        return { value, soldOut: !match || !inStock(match) }
      }),
    })
  }
  return groups
}

export function findVariant(variants: readonly BuyVariant[], sel: Selection): BuyVariant | null {
  return variants.find((v) => (v.option1 ?? null) === sel.option1 && (v.option2 ?? null) === sel.option2) ?? null
}

/** The first variant in stock, in the owner's order. */
export function firstSelection(variants: readonly BuyVariant[]): Selection {
  const v = variants.find(inStock) ?? variants[0]
  return { option1: v?.option1 ?? null, option2: v?.option2 ?? null }
}

/**
 * Picking a value. When the new pair is sold out or missing, the other option
 * moves to the first value in stock with it, so the box never lands on a
 * variant that can't be bought when one can.
 */
export function pick(variants: readonly BuyVariant[], sel: Selection, group: 0 | 1, value: string): Selection {
  const next: Selection = group === 0 ? { ...sel, option1: value } : { ...sel, option2: value }
  const hit = findVariant(variants, next)
  if (hit && inStock(hit)) return next
  const fallback = variants.find((v) => inStock(v) && (group === 0 ? v.option1 === value : v.option2 === value))
  return fallback ? { option1: fallback.option1, option2: fallback.option2 } : next
}
