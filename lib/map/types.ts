import type { WeeklyHours } from '@/types'

export type TrustTier = 'unclaimed' | 'claimed' | 'verified' | 'certified'

/** One business on the map, flattened from the /api/map/listings GeoJSON. */
export interface MapListing {
  id: string
  name: string
  entityType: string
  href: string
  category: string | null
  categorySlug: string | null
  citySlug: string | null
  cityName: string | null
  /** Street line, state code and zip, for the directions link. */
  street: string | null
  state: string | null
  zip: string | null
  trustTier: TrustTier
  logoSrc: string | null
  /**
   * Ticket 244: the page is claimed and on Starter or up, so its pin is the
   * logo tile. Free claimed pages get the plain numbered tile.
   */
  logoPin: boolean
  ownershipLabel: string
  avgRating: number | null
  reviewCount: number
  isFeatured: boolean
  isSponsored: boolean
  priceRange: string | null
  hours: WeeklyHours | null
  coverSrc: string | null
  lng: number
  lat: number
}

export const TIER_LABEL: Record<TrustTier, string> = {
  certified: 'Certified',
  verified: 'Verified',
  claimed: 'Claimed',
  unclaimed: 'Unclaimed',
}

/** The visitor's own position and how far from it to look. Never leaves the browser. */
export interface NearMe {
  lat: number
  lng: number
  radiusMiles: number
}

export interface MapFilters {
  openNow: boolean
  trustOnly: boolean
  categorySlug: string
  /** A listing kind (lib/listings/kind.ts), not a raw entity_type, since ticket 322. */
  entityType: string
  query: string
  near: NearMe | null
  /**
   * The businesses Cue just answered with on the map (ticket 335), or null.
   * While set, only these show; the Show All chip clears it.
   */
  ids: string[] | null
}

/** A place the search box words point to (ticket 142), from /api/places/lookup. */
export interface MapPlace {
  /** As shown on the row: "Decatur, GA". */
  label: string
  lat: number
  lng: number
  zoom: number
}

export interface MapOption {
  value: string
  label: string
}

/** Everything the search and filter controls need, shared by panel and phone bar. */
export interface MapFilterProps {
  filters: MapFilters
  onFilters: (patch: Partial<MapFilters>) => void
  categories: MapOption[]
  entityTypes: MapOption[]
  citySlug: string
  onCity: (slug: string) => void
  /** Asks the browser for a position and turns Near me on. */
  onNearMe: () => void
  /** Changes the Near me radius and refits the map to it. */
  onRadius: (miles: number) => void
  /** True while the browser is still working out where the visitor is. */
  locating: boolean
  /** The place the search words name, after Enter. Null when they name none. */
  placeHit: MapPlace | null
  /** Enter in the search box: asks whether the words name a place. */
  onPlaceSearch: () => void
  /** Moves the map to `placeHit` and clears the search. */
  onGoToPlace: () => void
}

/** What the results list (desktop panel or phone sheet) needs. */
export interface MapResultsProps {
  /** Ranked listings in view, trusted first. Nearest first while Near me is on. */
  listings: MapListing[]
  /** The business whose square or dot the pointer is on, so its card lights up. */
  hoverId: string | null
  inViewCount: number
  loading: boolean
  loadError: boolean
  selectedId: string | null
  onHover: (id: string | null) => void
  onSelect: (listing: MapListing) => void
  /** Set while Near me is on: cards show their distance, and the empty state offers a wider radius. */
  near: NearMe | null
  onRadius: (miles: number) => void
  /** Discover with the map's search, for the way out when the map can't load (ticket 346). */
  discoverHref?: string
}
