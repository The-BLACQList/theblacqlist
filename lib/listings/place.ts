import type { LocationType } from '@/types'

/**
 * The town a listing shows (ticket 506).
 *
 * A listing in one of our open cities links to that city, and shows it. One
 * anywhere else has no city to link to, only the town and state typed on its
 * own details. Those pages used to say "Online" or show no place at all.
 *
 * An online-only or ships-nationwide business with no city stays without a
 * town: its typed town is where the owner is, not somewhere to visit.
 */

export interface PlaceName {
  name: string
  /** Two-letter code, or '' when we don't have one. */
  state_abbr: string
}

const NO_TOWN = new Set<string>(['virtual', 'national'] satisfies LocationType[])

export function ownTown(
  locationType: string,
  cityText: string | null | undefined,
  state: string | null | undefined
): PlaceName | null {
  if (NO_TOWN.has(locationType)) return null
  const name = cityText?.trim()
  return name ? { name, state_abbr: state?.trim() ?? '' } : null
}

interface Placed {
  location_type: LocationType
  city: PlaceName | null
  /** Cards carry the town here. */
  town?: PlaceName | null
  /** Pages carry it on their details. */
  details?: { city_name: string | null; state_abbr: string | null }
}

/** The linked city when there is one, else the listing's own town. */
export function listingPlace(entity: Placed): PlaceName | null {
  if (entity.city) return { name: entity.city.name, state_abbr: entity.city.state_abbr }
  if (entity.town) return entity.town
  return ownTown(entity.location_type, entity.details?.city_name, entity.details?.state_abbr)
}

/** "Baton Rouge, LA", or null when there is no place to name. */
export function placeLabel(entity: Placed): string | null {
  const place = listingPlace(entity)
  if (!place) return null
  return place.state_abbr ? `${place.name}, ${place.state_abbr}` : place.name
}
