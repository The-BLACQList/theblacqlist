// Ticket 346: one search, two views (founder pick 2026-12-10). Moving between
// the list (Discover) and the map keeps the whole search: words, tab, filters
// and Near Me. Only the place in the list (`page`) and a pin to open (`focus`)
// stay behind.
//
// The city travels in a different spot on each side: the path on Discover
// (`/discover/atlanta-ga`), `?city=` on the map. The slugs are the same.
//
// Ticket 347 (round 2): Cue's picks (`cue=`) travel like the rest of the
// search, and a map opened from Cue's search page carries `list=search`, so
// its List goes back to /search rather than Discover.

/** A search as a page reads it: the raw URL query, a URLSearchParams, or a record. */
export type ViewQuery =
  | string
  | URLSearchParams
  | Record<string, string | string[] | undefined | null>

/** Where you are in one view, not part of the search itself. */
const VIEW_ONLY_KEYS = ['page', 'focus']

/** Which list the map came from, when it is not Discover. */
const LIST_KEY = 'list'

/** The lists the map can go back to. Discover is the default and is never written. */
export type ListView = 'discover' | 'search'

/** The map's own word for "no city", never a real slug. */
const NO_CITY = 'all'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function toParams(query: ViewQuery): URLSearchParams {
  if (typeof query === 'string' || query instanceof URLSearchParams) {
    return new URLSearchParams(query)
  }
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v != null) out.append(key, v)
    }
  }
  return out
}

/** The search alone: no view-only keys, no empty values. */
function searchOnly(query: ViewQuery): URLSearchParams {
  const params = toParams(query)
  const out = new URLSearchParams()
  for (const [key, value] of params) {
    if (value !== '' && !VIEW_ONLY_KEYS.includes(key)) out.append(key, value)
  }
  return out
}

function withQuery(path: string, params: URLSearchParams): string {
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

function citySlugOrNull(value: string | null | undefined): string | null {
  return value && value !== NO_CITY && SLUG.test(value) ? value : null
}

/**
 * The map showing the same search. Pass the city page's slug when the search
 * comes from `/discover/<slug>`; it wins over any `city=` in the query.
 */
export function mapHref(
  query: ViewQuery,
  citySlug?: string | null,
  from: ListView = 'discover'
): string {
  const params = searchOnly(query)
  const city = citySlugOrNull(citySlug) ?? citySlugOrNull(params.get('city'))
  params.delete('city')
  params.delete(LIST_KEY)
  if (city) params.set('city', city)
  if (from === 'search') params.set(LIST_KEY, 'search')
  return withQuery('/map', params)
}

/**
 * The list showing the same search: Cue's search page when the map came from
 * there, else Discover (the city page when the map names a city).
 */
export function listHref(query: ViewQuery): string {
  const params = searchOnly(query)
  const fromSearch = params.get(LIST_KEY) === 'search'
  params.delete(LIST_KEY)
  if (fromSearch) return withQuery('/search', params)
  const city = citySlugOrNull(params.get('city'))
  params.delete('city')
  return withQuery(city ? `/discover/${city}` : '/discover', params)
}

/**
 * Ticket 352: a card's "See on Map". The map showing the same search, opened
 * on that card's pin. The map selects the pin, then drops `focus` from the
 * address, so Back and a shared link show the search, not one business.
 */
export function focusHref(mapViewHref: string, listingId: string): string {
  const url = new URL(mapViewHref, 'https://x.invalid')
  url.searchParams.set('focus', listingId)
  return withQuery(url.pathname, url.searchParams)
}
