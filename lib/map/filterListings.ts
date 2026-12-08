import { isOpenNow } from '@/lib/listings/openStatus'
import { listingKind, type ListingKind } from '@/lib/listings/kind'
import { isCreatorTabLink } from '@/lib/listings/type-shortcuts'
import { distanceMiles } from '@/lib/map/distance'
import { LIST_LIMIT } from '@/lib/map/rankListings'
import type { MapFilters, MapListing } from '@/lib/map/types'

export type { MapFilters }

export const NO_FILTERS: MapFilters = {
  openNow: false,
  trustOnly: false,
  categorySlug: '',
  entityType: '',
  query: '',
  near: null,
  ids: null,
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

/** How many filters are switched on. The search text is not counted. */
export function activeFilterCount(f: MapFilters): number {
  return [f.openNow, f.trustOnly, f.categorySlug !== '', f.entityType !== '', f.near !== null, f.ids !== null].filter(
    Boolean
  ).length
}

export function filterListings(listings: readonly MapListing[], f: MapFilters): MapListing[] {
  const q = f.query.trim().toLowerCase()
  const picks = f.ids ? new Set(f.ids) : null
  return listings.filter((l) => {
    if (picks && !picks.has(l.id)) return false
    if (f.openNow && !(l.hours && isOpenNow(l.hours).open)) return false
    if (f.trustOnly && l.trustTier !== 'verified' && l.trustTier !== 'certified') return false
    if (f.categorySlug && l.categorySlug !== f.categorySlug) return false
    // `entityType` holds a kind since ticket 322 (business, creator, event):
    // the map's chips are the same three words as Discover's tabs.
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
