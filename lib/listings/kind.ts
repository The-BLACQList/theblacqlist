/**
 * One list, three kinds (ticket 322).
 *
 * [Decision — founder, 2026-12-06] Discover has three tabs: Businesses,
 * Creators, Events. Jobs stays off. Restaurants, services, professionals,
 * creatives, makers and vendors are all Businesses; the words that used to be
 * types are now collections inside the Businesses tab (a removable chip such
 * as "Professionals ×", from lib/listings/type-shortcuts.ts).
 *
 * The Business-or-Creator line (founder pick 2A): someone paid by clients to
 * make work is a Business. Someone who builds their own audience and partners
 * with brands is a Creator. A wedding photographer is a Business; a food
 * reviewer on YouTube is a Creator.
 *
 * `entity_type` alone decides the kind. That holds because a creator page only
 * ever takes a Creators & Influencers category and a business page never does
 * (lib/listings/creatorCategories.ts), so the type and the category cannot
 * disagree.
 *
 * Pure and client-safe.
 */

export type ListingKind = 'business' | 'creator' | 'event' | 'job'

export type DiscoverTab = 'businesses' | 'creators' | 'events'

export interface DiscoverTabMeta {
  id: DiscoverTab
  label: string
  kind: Exclude<ListingKind, 'job'>
  /** The search box placeholder on this tab. */
  searchLabel: string
}

/** In tab order. Businesses opens first. */
export const DISCOVER_TABS: readonly DiscoverTabMeta[] = [
  { id: 'businesses', label: 'Businesses', kind: 'business', searchLabel: 'Search Businesses' },
  { id: 'creators', label: 'Creators', kind: 'creator', searchLabel: 'Search Creators' },
  { id: 'events', label: 'Events', kind: 'event', searchLabel: 'Search Events' },
]

export const DEFAULT_DISCOVER_TAB: DiscoverTab = 'businesses'

/** The kind of listing, from its `entity_type`. Anything unknown is a Business. */
export function listingKind(entityType: string | null | undefined): ListingKind {
  if (entityType === 'creator') return 'creator'
  if (entityType === 'event') return 'event'
  if (entityType === 'job') return 'job'
  return 'business'
}

/** `?tab=` read leniently: anything unknown is the Businesses tab. */
export function parseDiscoverTab(raw: string | string[] | undefined | null): DiscoverTab {
  const value = Array.isArray(raw) ? raw[0] : raw
  return DISCOVER_TABS.some((t) => t.id === value) ? (value as DiscoverTab) : DEFAULT_DISCOVER_TAB
}

export function tabMeta(tab: DiscoverTab): DiscoverTabMeta {
  return DISCOVER_TABS.find((t) => t.id === tab) ?? DISCOVER_TABS[0]!
}

/**
 * The `entity_type` a tab asks the search for. The Businesses tab asks for no
 * single type: it is everything that is not a creator, an event or a job, and
 * the query narrows it with `businessesOnly` (lib/listings/facets.ts).
 */
export function tabEntityType(tab: DiscoverTab): 'creator' | 'event' | undefined {
  if (tab === 'creators') return 'creator'
  if (tab === 'events') return 'event'
  return undefined
}

/**
 * Where an old `?type=` link lands now (founder 2026-12-06: old links keep
 * working). `creator` opens the Creators tab and `event` the Events tab.
 * `business` was the Brick & Mortar door's spelling of "every business", which
 * is the Businesses tab itself, so it lands there with no chip. Every other
 * type stays in the URL and shows as a collection chip; null means that.
 */
export function legacyTypeTab(type: string | null | undefined): DiscoverTab | null {
  if (type === 'creator') return 'creators'
  if (type === 'event') return 'events'
  if (type === 'business') return 'businesses'
  return null
}
