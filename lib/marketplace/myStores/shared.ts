// Ticket 214: My Stores. Names, limits and labels shared by the server, the
// browser and the tests. Client-safe: no server imports.

/** A store as the sheet, the chip and /account show it. */
export interface MyStore {
  id: string
  name: string
  banner: string | null
  address: string | null
  city: string | null
  state: string | null
  /** The store's point, when known (ticket 217: distances on the product page). */
  lat?: number | null
  lng?: number | null
  /** Miles from the ZIP's centre; only on "Stores Near {zip}" rows. */
  distanceMi?: number
}

/** "Stores Near {zip}" reaches this far, in miles. */
export const NEAR_MILES = 25

/** At most this many stores come back for one ZIP. */
export const NEAR_LIMIT = 50

/**
 * Ids in one request. A guard on the request size, not a cap on how many
 * stores a shopper keeps (Q9 C: there is none).
 */
export const MAX_IDS_PER_REQUEST = 200

/** The signed-out picks in localStorage: store ids and nothing else. */
export const LOCAL_STORES_KEY = 'blacqlist.myStores.v1'

/** Set when the shopper taps Not Now, so the sheet isn't offered again on this device. */
export const NOT_NOW_KEY = 'blacqlist.myStores.notNow.v1'

/** Requests per window, per signed-in user or per IP when signed out. */
export const MY_STORES_RATE_LIMIT = 120
export const NEAR_RATE_LIMIT = 30
export const RATE_WINDOW_SECONDS = 600

/** The header chip: "Pick Your Stores", the store's name, or "{n} Stores". */
export function chipLabel(stores: Pick<MyStore, 'name'>[]): string {
  if (stores.length === 0) return 'Pick Your Stores'
  if (stores.length === 1) return stores[0]!.name
  return `${stores.length} Stores`
}

/** "100 Edgewood Ave NE, Atlanta, GA" */
export function storeAddressLine(s: Pick<MyStore, 'address' | 'city' | 'state'>): string {
  return [s.address, s.city, s.state].filter((p) => p && p.trim().length > 0).join(', ')
}

/** "0.4 mi" */
export function distanceLabel(miles: number): string {
  return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`
}

/** "Save My Stores (3)" */
export function saveLabel(count: number): string {
  return count > 0 ? `Save My Stores (${count})` : 'Save My Stores'
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Unique valid uuids, in order, at most MAX_IDS_PER_REQUEST. */
export function cleanIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const v of raw) {
    if (typeof v !== 'string' || !UUID.test(v)) continue
    const id = v.toLowerCase()
    if (seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= MAX_IDS_PER_REQUEST) break
  }
  return out
}
