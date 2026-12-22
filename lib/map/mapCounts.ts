/**
 * The map's two counts (ticket 438, behind the Discover refresh): "671 On the
 * Map", then "94 more have no map location." Together they are the list's
 * total for the same search and city.
 *
 * The second is counted, never one total less the other: the route finds the
 * matches with no point (lib/map/offMapServer.ts) and sends them by city, since
 * on the map a city moves the camera and is not part of the search.
 *
 * The words hold for every one of them. Most are storefronts with no point
 * yet, but some serve an area or sell online and never will have one, so the
 * line does not say "yet".
 *
 * Pure and client-safe.
 */
import type { DiscoverTab } from '@/lib/listings/kind'

/** Matches with no point, by city slug. Matches with no city sit under ''. */
export type OffMapByCity = Record<string, number>

export interface MapCounts {
  /** Matches with a pin, in the address's city when it names one. */
  onMap: number
  /** Matches with no pin, for the same search and city. Null while not known. */
  off: number | null
}

const count = (n: number) => n.toLocaleString('en-US')

interface Match {
  id: string
  citySlug: string | null
}

/** The matches that have no point, by city. */
export function countOffMap(ids: readonly string[], noPoint: readonly Match[]): OffMapByCity {
  const cityOf = new Map(noPoint.map((l) => [l.id, l.citySlug ?? '']))
  const out: OffMapByCity = {}
  for (const id of ids) {
    const city = cityOf.get(id)
    if (city !== undefined) out[city] = (out[city] ?? 0) + 1
  }
  return out
}

/** Every city's when `city` is null. Null when the server sent no count. */
export function offMapIn(byCity: unknown, city: string | null): number | null {
  if (!byCity || typeof byCity !== 'object') return null
  const counts = byCity as OffMapByCity
  if (city !== null) return Object.hasOwn(counts, city) ? counts[city]! : 0
  return Object.values(counts).reduce((sum, n) => sum + n, 0)
}

/** "671 On the Map", "12 Events On the Map", "1 Creator On the Map". */
export function onMapHeading(n: number, tab: DiscoverTab | null): string {
  const kind =
    tab === 'events' ? (n === 1 ? 'Event ' : 'Events ') : tab === 'creators' ? (n === 1 ? 'Creator ' : 'Creators ') : ''
  return `${count(n)} ${kind}On the Map`
}

/** "94 more have no map location." */
export function offMapWords(off: number, onMap: number): string {
  const more = onMap > 0 ? ' more' : ''
  return off === 1 ? `1${more} has no map location.` : `${count(off)}${more} have no map location.`
}
