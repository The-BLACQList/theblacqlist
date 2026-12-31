import type { Map as MlMap } from 'maplibre-gl'

import { distanceMiles, formatMiles } from '@/lib/map/distance'
import { LANDMARKS, type Landmark, type LandmarkId } from '@/lib/map/landmarks'
import { inReadingOrder } from '@/lib/map/mapGroups'
import type { MapListing } from '@/lib/map/types'

/** Black-Owned Nearby (ticket 461): the closest few, within a walk or a short drive. */
export const NEARBY_COUNT = 3
export const NEARBY_MILES = 1
/** Places of mourning, where we never list businesses: the Kings' tomb, and Emmett Till's funeral (founder, 2026-12-22). */
export const NO_NEARBY: ReadonlySet<LandmarkId> = new Set<LandmarkId>(['mlk-nhp', 'roberts-temple'])

export interface NearbyListing {
  listing: MapListing
  miles: number
}

/**
 * The businesses on the map closest to a landmark, nearest first. Ally and Black
 * Institution pages are left out: the heading says Black-owned, and they are not. A place of
 * mourning gets none.
 */
export function nearbyListings(listings: readonly MapListing[], at: Pick<Landmark, 'id' | 'lat' | 'lng'>): NearbyListing[] {
  if (NO_NEARBY.has(at.id)) return []
  return listings
    .filter((listing) => listing.ownershipLabel === 'black_owned')
    .map((listing) => ({ listing, miles: distanceMiles(at, listing) }))
    .filter(({ miles }) => miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles || a.listing.name.localeCompare(b.listing.name))
    .slice(0, NEARBY_COUNT)
}

/** "0.2 mi", and never "0.0 mi" for the shop next door. */
export function nearbyDistance(miles: number): string {
  return miles < 0.05 ? 'Under 0.1 mi' : formatMiles(miles)
}

/** One landmark in view, in pixels from the map's top left. */
export interface LandmarkMark {
  id: LandmarkId
  x: number
  y: number
}

/** The landmarks the map is drawing, each once, leaving out any under the phone's sheet. */
export function readLandmarks(map: MlMap, box: HTMLElement | null): LandmarkMark[] {
  if (!map.getLayer('landmarks')) return []
  const { clientWidth: width, clientHeight: height } = map.getContainer()
  const rect = box?.getBoundingClientRect()
  const sheet = box?.querySelector('[data-map-sheet]')?.getBoundingClientRect()
  const floor = rect && sheet ? sheet.top - rect.top : height
  const drawn = new Set(map.queryRenderedFeatures({ layers: ['landmarks'] }).map((f) => f.properties?.id as string))
  const marks: LandmarkMark[] = []
  for (const { id, lng, lat } of LANDMARKS) {
    if (!drawn.has(id)) continue
    const { x, y } = map.project([lng, lat])
    if (x >= 0 && x <= width && y >= 0 && y <= floor) marks.push({ id, x, y })
  }
  return inReadingOrder(marks)
}

export function sameLandmarks(a: readonly LandmarkMark[], b: readonly LandmarkMark[]): boolean {
  return (
    a.length === b.length &&
    a.every((m, i) => m.id === b[i]!.id && Math.abs(m.x - b[i]!.x) < 1 && Math.abs(m.y - b[i]!.y) < 1)
  )
}
