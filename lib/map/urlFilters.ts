/**
 * The map's filters, read from and written to the address (ticket 347).
 *
 * The map and Discover share one search: the same keys mean the same thing
 * on both (q, tab, open_now, trust_tier, category, lat/lng/radius and the
 * rest of Discover's filters). On the map, `city` moves the camera and does
 * not narrow the pins, so panning out still shows the neighbours.
 *
 * Two keys belong to the views rather than the search: `cue` (Cue's picks,
 * lib/listings/cuePicksParam.ts) and `list=search` (the map was opened from
 * /search, which has no tabs, so the map shows every kind the same way).
 *
 * Pure and client-safe.
 */

import { CUE_PICKS_KEY, cuePicksValue, parseCuePicks } from '@/lib/listings/cuePicksParam'
import { DISCOVER_TABS, parseDiscoverTab, tabMeta } from '@/lib/listings/kind'
import { roundCoord, parseLocationFromQuery } from '@/lib/listings/location-params'
import { tabHref } from '@/lib/listings/tabHref'
import { NO_FILTERS } from '@/lib/map/filterListings'
import type { MapFilters } from '@/lib/map/types'

type Query = Pick<URLSearchParams, 'get' | 'forEach'>

/**
 * Keys that never change which listings match: the camera, the page, the
 * order, and Cue's picks (the map shows those itself).
 */
const NOT_SEARCH = new Set(['city', 'page', 'focus', 'sort', CUE_PICKS_KEY])

/** Keys that alone ask nothing of the server: the map knows every pin's kind. */
const VIEW_ONLY = new Set(['tab', 'list'])

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** The map was opened from /search: no tabs, every kind. */
export function fromSearchPage(query: Pick<URLSearchParams, 'get'>): boolean {
  return query.get('list') === 'search'
}

/** The filters the address asks for, Cue's picks included. The search answer starts empty. */
export function mapFiltersFromQuery(query: Query): MapFilters {
  const location = parseLocationFromQuery((key) => query.get(key))
  const openNow = query.get('open_now')
  const tab = query.get('tab')
  return {
    ...NO_FILTERS,
    openNow: openNow === '1' || openNow === 'true' || query.get('open') === 'now',
    trustTier: query.get('trust_tier') ?? '',
    categorySlug: query.get('category') ?? '',
    entityType: fromSearchPage(query) && !tab ? '' : tabMeta(parseDiscoverTab(tab)).kind,
    query: query.get('q') ?? '',
    near: location ? { lat: location.lat, lng: location.lng, radiusMiles: location.radius } : null,
    cueIds: parseCuePicks(query.get(CUE_PICKS_KEY)),
  }
}

/** The city the camera shows, or `fallback` (the whole country) when none or a bad one. */
export function mapCityFromQuery(query: Query, fallback: string): string {
  const city = query.get('city')
  return city && SLUG.test(city) ? city : fallback
}

/**
 * Whether this address leaves it to the map where to open (ticket 446): the
 * bare map, or its Businesses tab. A city, a search, a filter, Near Me, Cue's
 * picks or a pin to open each say what the visit is about, so with any of
 * those the map opens where it always has. So do the other tabs, which can
 * have nothing in a given city.
 */
export function mapOpensOnCity(query: Query): boolean {
  let bare = true
  query.forEach((value, key) => {
    if (value !== '' && key !== 'tab') bare = false
  })
  return bare && parseDiscoverTab(query.get('tab')) === 'businesses'
}

/**
 * The query for GET /api/map/search, or null when the address holds no more
 * than a tab: the map already knows every pin's kind, and asking would cap a
 * bare map at the search's 5,000 ids. Empty keys go and the rest are sorted,
 * so one search has one cache key.
 */
export function mapSearchQuery(query: Query): string | null {
  const params = new URLSearchParams()
  query.forEach((value, key) => {
    if (value !== '' && !NOT_SEARCH.has(key)) params.append(key, value)
  })
  params.sort()
  return [...params.keys()].some((key) => !VIEW_ONLY.has(key)) ? params.toString() : null
}

/**
 * The query for the Quick Bar's facets when the address holds no search
 * (a bare map, or a tab alone; ticket 348). The route answers the same
 * groups, counts, categories and cities without the ids, so the pins stay
 * the map's own.
 */
export function mapFacetsQuery(query: Query): string {
  const params = new URLSearchParams()
  query.forEach((value, key) => {
    if (value !== '' && !NOT_SEARCH.has(key)) params.append(key, value)
  })
  params.set('only', 'facets')
  params.sort()
  return params.toString()
}

/**
 * The address entries for a filter change. An empty string clears its key.
 * The kind is a tab, written by mapTabHref. A distance order goes with its
 * location, as on Discover. Any change to the search lets Cue's picks go.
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
  if (patch.cueIds !== undefined) out[CUE_PICKS_KEY] = cuePicksValue(patch.cueIds ?? [])
  else if (Object.keys(out).length > 0) out[CUE_PICKS_KEY] = ''
  return out
}

/**
 * The map on another tab. Like Discover's tabs it keeps the words, the city
 * and Near Me, and drops the filters that mean nothing on the next tab, and
 * Cue's picks. Picking a tab leaves /search's every-kind view for Discover's.
 */
export function mapTabHref(query: Query, kind: string): string {
  const tab = DISCOVER_TABS.find((t) => t.kind === kind)?.id ?? 'businesses'
  const params: Record<string, string> = {}
  query.forEach((value, key) => {
    params[key] = value
  })
  return tabHref('/map', tab, params)
}

/**
 * The map with the typed words as its search (filter as you type, founder
 * 2026-12-10). Starts from the address as it is now, so a pause after the
 * last key never writes older words. Cue's picks and the page go.
 */
export function typedQueryHref(search: string, words: string): string {
  const params = new URLSearchParams(search)
  const q = words.trim()
  if (q) params.set('q', q)
  else params.delete('q')
  params.delete('page')
  params.delete(CUE_PICKS_KEY)
  const qs = params.toString()
  return qs ? `/map?${qs}` : '/map'
}

/**
 * The map showing Cue's picks over the search in the address. No city tab
 * claims the view (the camera frames the picks), and the page goes.
 */
export function cuePicksHref(search: string, ids: readonly string[]): string {
  const params = new URLSearchParams(search)
  const value = cuePicksValue(ids)
  if (value) params.set(CUE_PICKS_KEY, value)
  else params.delete(CUE_PICKS_KEY)
  params.delete('city')
  params.delete('page')
  const qs = params.toString()
  return qs ? `/map?${qs}` : '/map'
}
