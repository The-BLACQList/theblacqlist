/**
 * One list, three kinds (ticket 322).
 *
 * [Decision — founder, 2026-12-06] Discover has three tabs: Businesses,
 * Creators, Events. Jobs stays off. Restaurants, services, professionals,
 * makers and vendors are all Businesses; the words that used to be
 * types are now collections inside the Businesses tab (a removable chip such
 * as "Professionals ×", from lib/listings/type-shortcuts.ts).
 *
 * The Business-or-Creator line (ticket 326, founder 2026-12-06, "People who
 * make work"): a Creator is a person whose work or talent you hire or follow.
 * Photographers, designers, artists, musicians, dancers, writers, content
 * makers and influencers are Creators. A place is a Business: a museum, a
 * theater, a dance studio, a bookstore, a print shop. A maker of products
 * (candles, body care, a clothing line) is a Business with a Maker role.
 * This replaces the 322 line ("a wedding photographer is a Business").
 *
 * The category decides for a craft page, which keeps its own `entity_type`
 * (usually `business`): lib/listings/type-shortcuts.ts isCreatorTabCategory.
 * A creator, event or job `entity_type` still decides on its own.
 *
 * Pure and client-safe.
 */

import { isCreatorTabCategory } from '@/lib/listings/type-shortcuts'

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

/**
 * The kind of listing. `entity_type` first (creator, event, job), then the
 * category: a page filed under a Creators-tab category is a Creator. Pass the
 * parent's slug for a subcategory. Anything else is a Business.
 */
export function listingKind(
  entityType: string | null | undefined,
  categorySlug?: string | null,
  parentSlug?: string | null
): ListingKind {
  if (entityType === 'creator') return 'creator'
  if (entityType === 'event') return 'event'
  if (entityType === 'job') return 'job'
  if (isCreatorTabCategory(categorySlug, parentSlug)) return 'creator'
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
 * `creative` opens Creators too (ticket 326): the crafts it stood for live
 * there now.
 * `business` was the Brick & Mortar door's spelling of "every business", which
 * is the Businesses tab itself, so it lands there with no chip. Every other
 * type stays in the URL and shows as a collection chip; null means that.
 */
export function legacyTypeTab(type: string | null | undefined): DiscoverTab | null {
  if (type === 'creator' || type === 'creative') return 'creators'
  if (type === 'event') return 'events'
  if (type === 'business') return 'businesses'
  return null
}
