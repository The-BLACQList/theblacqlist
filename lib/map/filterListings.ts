import { isOpenNow } from '@/lib/listings/openStatus'
import { listingKind, type ListingKind } from '@/lib/listings/kind'
import { isCreatorTabLink } from '@/lib/listings/type-shortcuts'
import { distanceMiles } from '@/lib/map/distance'
import { LIST_LIMIT } from '@/lib/map/rankListings'
import type { MapFilters, MapListing } from '@/lib/map/types'

export type { MapFilters }

export const NO_FILTERS: MapFilters = {
  openNow: false,
  trustTier: '',
  categorySlug: '',
  entityType: '',
  query: '',
  near: null,
  searchIds: null,
  cueIds: null,
}

/**
 * A pin's kind, as Discover's tabs count it. A page filed under a Creators-tab
 * category (a photographer, a designer) is a Creator (ticket 326). A map row
 * has its category's slug and no parent, so it reads the full slug list.
 */
export function mapListingKind(l: Pick<MapListing, 'entityType' | 'categorySlug'>): ListingKind {
  const kind = listingKind(l.entityType)
  return kind === 'business' && isCreatorTabLink(l.categorySlug) ? 'creator' : kind
}

/**
 * How many filters are switched on. The search text is not counted, and
 * neither is the kind: one of the three tabs is always on (ticket 347).
 */
export function activeFilterCount(f: MapFilters): number {
  const on = [f.openNow, f.trustTier, f.categorySlug, f.near, f.cueIds]
  return on.filter((v) => v !== false && v !== '' && v !== null).length
}

/**
 * The pins to draw. Cue's picks win while they show (ticket 335). Otherwise,
 * when the search answered (ticket 347), the pins are the ids Discover would
 * show for the same address, less any off-tab row (an event under a business
 * category), which the grid drops too when it loads its cards. With no
 * answer (no search set, or the search failed), the map filters on its own.
 */
export function filterListings(listings: readonly MapListing[], f: MapFilters): MapListing[] {
  if (f.cueIds) {
    const picks = new Set(f.cueIds)
    return listings.filter((l) => picks.has(l.id))
  }
  const found = f.searchIds
  if (found) {
    return listings.filter(
      (l) => found.has(l.id) && (!f.entityType || mapListingKind(l) === f.entityType)
    )
  }
  const q = f.query.trim().toLowerCase()
  return listings.filter((l) => {
    if (f.openNow && !(l.hours && isOpenNow(l.hours).open)) return false
    if (f.trustTier && l.trustTier !== f.trustTier) return false
    if (f.categorySlug && l.categorySlug !== f.categorySlug) return false
    // `entityType` holds a kind since ticket 322 (business, creator, event):
    // the map's tabs are the same three words as Discover's.
    if (f.entityType && mapListingKind(l) !== f.entityType) return false
    if (q && !`${l.name} ${l.category ?? ''}`.toLowerCase().includes(q)) return false
    if (f.near && distanceMiles(f.near, l) > f.near.radiusMiles) return false
    return true
  })
}

/** Nearest first, for the list while Near me is on. */
export function sortByDistance(
  listings: readonly MapListing[],
  from: { lat: number; lng: number },
  limit = LIST_LIMIT
): MapListing[] {
  return listings
    .map((l) => ({ l, d: distanceMiles(from, l) }))
    .sort((a, b) => a.d - b.d || a.l.name.localeCompare(b.l.name))
    .slice(0, limit)
    .map(({ l }) => l)
}
