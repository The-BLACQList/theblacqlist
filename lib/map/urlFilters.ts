/**
 * The map's filters, read from and written to the address (ticket 347).
 *
 * The map and Discover share one search: the same keys mean the same thing
 * on both (q, tab, open_now, trust_tier, category, lat/lng/radius and the
 * rest of Discover's filters). On the map, `city` moves the camera and does
 * not narrow the pins, so panning out still shows the neighbours.
 *
 * Pure and client-safe.
 */

import { DISCOVER_TABS, parseDiscoverTab, tabMeta } from '@/lib/listings/kind'
import { roundCoord, parseLocationFromQuery } from '@/lib/listings/location-params'
import { tabHref } from '@/lib/listings/tabHref'
import { NO_FILTERS } from '@/lib/map/filterListings'
import type { MapFilters } from '@/lib/map/types'

type Query = Pick<URLSearchParams, 'get' | 'forEach'>

/** Keys that never change which listings match: the camera, the page, the order. */
const NOT_SEARCH = new Set(['city', 'page', 'focus', 'sort'])

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** The filters the address asks for. Cue's picks and the search answer start empty. */
export function mapFiltersFromQuery(query: Query): MapFilters {
  const location = parseLocationFromQuery((key) => query.get(key))
  const openNow = query.get('open_now')
  return {
    ...NO_FILTERS,
    openNow: openNow === '1' || openNow === 'true' || query.get('open') === 'now',
    trustTier: query.get('trust_tier') ?? '',
    categorySlug: query.get('category') ?? '',
    entityType: tabMeta(parseDiscoverTab(query.get('tab'))).kind,
    query: query.get('q') ?? '',
    near: location ? { lat: location.lat, lng: location.lng, radiusMiles: location.radius } : null,
  }
}

/** The city the camera shows, or `fallback` (the whole country) when none or a bad one. */
export function mapCityFromQuery(query: Query, fallback: string): string {
  const city = query.get('city')
  return city && SLUG.test(city) ? city : fallback
}

function searchParams(query: Query): URLSearchParams {
  const out = new URLSearchParams()
  query.forEach((value, key) => {
    if (value !== '' && !NOT_SEARCH.has(key)) out.append(key, value)
  })
  out.sort()
  return out
}

/**
 * Names the search, so Cue's picks can tell when it changed. The city is not
 * part of it: Cue's answer moves the camera to the whole country by itself.
 */
export function mapSearchKey(query: Query): string {
  return searchParams(query).toString()
}

/**
 * The query for GET /api/map/search, or null when the address holds no more
 * than a tab: the map already knows every pin's kind, and asking would cap a
 * bare map at the search's 5,000 ids.
 */
export function mapSearchQuery(query: Query): string | null {
  const params = searchParams(query)
  return [...params.keys()].some((key) => key !== 'tab') ? params.toString() : null
}

/**
 * The address entries for a filter change. An empty string clears its key.
 * The kind is a tab, written by mapTabHref, and Cue's picks never reach the
 * address. A distance order goes with its location, as on Discover.
 */
export function filterEntries(
  patch: Partial<MapFilters>,
  currentSort: string | null
): Record<string, string> {
  const out: Record<string, string> = {}
  if (patch.openNow !== undefined) out.open_now = patch.openNow ? '1' : ''
  if (patch.trustTier !== undefined) out.trust_tier = patch.trustTier
  if (patch.categorySlug !== undefined) out.category = patch.categorySlug
  if (patch.query !== undefined) out.q = patch.query.trim()
  if (patch.near !== undefined) {
    const near = patch.near
    out.lat = near ? String(roundCoord(near.lat)) : ''
    out.lng = near ? String(roundCoord(near.lng)) : ''
    out.radius = near ? String(near.radiusMiles) : ''
    if (!near && currentSort === 'distance') out.sort = ''
  }
  return out
}

/**
 * The map on another tab. Like Discover's tabs it keeps the words, the city
 * and Near Me, and drops the filters that mean nothing on the next tab.
 */
export function mapTabHref(query: Query, kind: string): string {
  const tab = DISCOVER_TABS.find((t) => t.kind === kind)?.id ?? 'businesses'
  const params: Record<string, string> = {}
  query.forEach((value, key) => {
    params[key] = value
  })
  return tabHref('/map', tab, params)
}
