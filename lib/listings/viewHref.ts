// Ticket 346: one search, two views (founder pick 2026-12-10). Moving between
// the list (Discover) and the map keeps the whole search: words, tab, filters
// and Near Me. Only the place in the list (`page`) and a pin to open (`focus`)
// stay behind.
//
// The city travels in a different spot on each side: the path on Discover
// (`/discover/atlanta-ga`), `?city=` on the map. The slugs are the same.

/** A search as a page reads it: the raw URL query, a URLSearchParams, or a record. */
export type ViewQuery =
  | string
  | URLSearchParams
  | Record<string, string | string[] | undefined | null>

/** Where you are in one view, not part of the search itself. */
const VIEW_ONLY_KEYS = ['page', 'focus']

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
export function mapHref(query: ViewQuery, citySlug?: string | null): string {
  const params = searchOnly(query)
  const city = citySlugOrNull(citySlug) ?? citySlugOrNull(params.get('city'))
  params.delete('city')
  if (city) params.set('city', city)
  return withQuery('/map', params)
}

/** Discover showing the same search: the city page when the map names a city. */
export function listHref(query: ViewQuery): string {
  const params = searchOnly(query)
  const city = citySlugOrNull(params.get('city'))
  params.delete('city')
  return withQuery(city ? `/discover/${city}` : '/discover', params)
}
