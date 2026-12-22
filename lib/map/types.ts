import type { DiscoverTab } from '@/lib/listings/kind'
import type { MapCounts } from '@/lib/map/mapCounts'
import type { OffMapCount } from '@/lib/map/offMap'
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

/**
 * The visitor's own position and how far from it to look. Since ticket 347 it
 * lives in the address as Discover's lat, lng and radius, rounded to about a
 * hundred metres (roundCoord), and goes to the search like Discover's Near Me.
 * It is never logged or stored.
 */
export interface NearMe {
  lat: number
  lng: number
  radiusMiles: number
}

/**
 * What the map shows. Everything but `searchIds` and `cueIds` is read from the
 * address (lib/map/urlFilters.ts), so the map and Discover share one search.
 */
export interface MapFilters {
  openNow: boolean
  /** One trust level, as Discover's `trust_tier`: claimed, verified or certified. */
  trustTier: string
  categorySlug: string
  /** A listing kind (lib/listings/kind.ts), not a raw entity_type, since ticket 322. */
  entityType: string
  query: string
  near: NearMe | null
  /**
   * The ids Discover would show for the same address (GET /api/map/search,
   * ticket 347), or null when the map filters on its own: no search is set, or
   * the search did not answer. While set, it stands in for the filters above.
   */
  searchIds: ReadonlySet<string> | null
  /**
   * The businesses Cue just answered with on the map (ticket 335), or null.
   * While set, only these show; the Show All chip clears it.
   */
  cueIds: string[] | null
}

/** A place the search box words point to (ticket 142), from /api/places/lookup. */
export interface MapPlace {
  /** As shown on the row: "Decatur, GA". */
  label: string
  lat: number
  lng: number
  zoom: number
}

/** Everything the search and filter controls need, shared by panel and phone bar. */
/**
 * What the panel and sheet hold besides the cards (ticket 348). The search,
 * tabs and filters are Discover's, in the map's top bar (MapTopBar).
 */
export interface MapViewProps {
  /** The city the camera shows. The panel's picker moves it; it narrows nothing. */
  citySlug: string
  onCity: (slug: string) => void
  /** Cue's picks are showing (`cue=`): a line says so, with Show All. */
  showingCue: boolean
  onShowAll: () => void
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
  /**
   * The list with the map's search (ticket 346): Discover, or Cue's search
   * page for a map opened there. The List | Map switch (ticket 347) and the
   * way out when the map can't load.
   */
  discoverHref?: string
  /**
   * The search's results with no pin (ticket 349), for the "Not on the Map"
   * line. Null with no search, while typing, for Cue's picks or Near Me, and
   * when every result has a pin.
   */
  offMap?: OffMapCount | null
  /** "671 On the Map" and the rest (ticket 438). With the refresh only. */
  counts?: MapCounts | null
  /** The tab the heading names; null for a map from /search, which has every kind. */
  tab?: DiscoverTab | null
  /** Returns to the view a business was opened from. Null when none was. */
  onBack?: (() => void) | null
  /** Discover refresh (ticket 434): Ink on the selected card, underlined links, weights to 600. */
  refresh?: boolean
}
