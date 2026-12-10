/**
 * The discover URL contract, in one place.
 *
 * Three server-rendered pages read the same query string and hand it to
 * `queryListings`: `/discover`, `/discover/[citySlug]` and `/search`. Until this
 * file existed each one hand-mapped its own searchParams, and the three had
 * drifted: `/discover` forwarded the full facet set, while the city page and
 * `/search` forwarded only `q`, `type` and `category`.
 *
 * The drift is invisible from the outside, which is what makes it expensive. A
 * visitor who filters on `/discover` and then clicks into a city keeps every
 * facet in the URL, the page silently ignores all but three of them, and the
 * results come back wider than the filters shown beside them. Same for any
 * shared link and any crawled URL. Nothing errors; the page just answers a
 * different question than the one in the address bar. That is the same silent
 * widening `lib/validations/search.ts` refuses to allow at the API boundary.
 *
 * So there is one parse, and pages call it. A page may still narrow the result
 * afterwards (the city page pins `city` to its own slug), but it no longer
 * decides which keys exist.
 *
 * Validation stays where it already is. `parseLocationParams` drops a partial
 * or out-of-range location triple whole, and the CSV keys are deliberately NOT
 * checked against the known values — an unrecognised entry must survive to the
 * query and return nothing, because dropping it here would turn
 * `?location_type=nonsense` into no filter at all and answer with the whole
 * directory under the caller's filter chip.
 */

import type { ListingsParams } from '@/lib/listings/query'
import { parseLocationParams, widerRadius } from '@/lib/listings/location-params'
import { buildPageUrl } from '@/lib/listings/pagination'
import { legacyTypeTab, parseDiscoverTab, tabEntityType } from '@/lib/listings/kind'
import { isCreatorTabLink } from '@/lib/listings/type-shortcuts'

/**
 * Every query-string key a discover-style page reads.
 *
 * A `type` alias rather than an `interface` on purpose: TypeScript gives type
 * aliases of object types an implicit index signature and interfaces none, and
 * `buildPageUrl` takes `Record<string, string | undefined>`. As an interface
 * this does not satisfy that parameter and every page needs a cast to build its
 * own next-page link. Leave it as a type.
 */
export type DiscoverSearchParams = {
  q?: string
  /** Businesses (absent), `creators` or `events` (ticket 322). See lib/listings/kind.ts. */
  tab?: string
  /**
   * A collection on the Businesses tab, shown as a removable chip
   * (`professional` reads "Professionals ×"). `creator`, `event` and
   * `business` are old spellings of a tab; see canonicalTabQuery.
   */
  type?: string
  category?: string
  city?: string
  trust_tier?: string
  location_type?: string
  ownership?: string
  /** Business level CSV: grower, maker, supplier, local. */
  level?: string
  price?: string
  attrs?: string
  open_now?: string
  /**
   * Legacy spelling of `open_now=1`. The homepage "Open now" pill linked to
   * `?open=now` until 2026-09-24 and the parser never read it, so the filter
   * silently did nothing. Old links still circulate; see
   * `canonicalOpenNowQuery`.
   */
  open?: string
  /** "Open to partnerships" (ticket 134). `1` is the only spelling. */
  partners?: string
  /** "Has deals" (part G). `1` is the only spelling. */
  deals?: string
  /** Delivery apps, CSV: `order_on=doordash,instacart` (part D). */
  order_on?: string
  /** A 5-digit zip: pages stocked in a store there or nationwide (part D). */
  sold_near?: string
  /** "Near You" — all three or none. See lib/listings/location-params.ts. */
  lat?: string
  lng?: string
  radius?: string
  sort?: string
  page?: string
  /**
   * Cue's picks, listing ids in Cue's order (ticket 347). The list shows them
   * in place of the search; see lib/listings/cuePicksParam.ts.
   */
  cue?: string
}

/**
 * Keeps the first value of each query key (ticket 328).
 *
 * Next.js hands a page a repeated key (`?location_type=a&location_type=b`) as
 * a string array, whatever the props type says. Every reader of these keys
 * calls string methods (`.split`, `.trim`), so an array threw and the page
 * showed the error screen. Pages call this right after awaiting searchParams;
 * first value wins, the same as URLSearchParams.get.
 */
export function firstSearchValues<T extends object>(raw: T): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(raw)) {
    out[key] = Array.isArray(value) ? value[0] : value
  }
  return out as T
}

/** Splits a CSV URL value, or undefined when the key is absent or empty. */
function csv(raw: string | undefined): string[] | undefined {
  if (!raw) return undefined
  const values = raw.split(',').filter(Boolean)
  return values.length > 0 ? values : undefined
}

/** 1-based, never below 1 — `?page=0` and `?page=-3` read as the first page. */
export function parsePage(raw: string | undefined): number {
  const page = parseInt(raw ?? '1', 10)
  return Number.isFinite(page) ? Math.max(1, page) : 1
}

/** Every spelling of "open now" that has ever been linked. */
function isOpenNow(params: DiscoverSearchParams): boolean {
  return params.open_now === '1' || params.open_now === 'true' || params.open === 'now'
}

/**
 * True when the URL carries any sidebar filter. Drives the "No results for
 * these filters" empty state, which offers Clear filters; with no filter on,
 * an empty page has nothing to clear. `q`, the Near You keys and `sort` are
 * left out: search and distance have their own empty states.
 */
export function hasFacetFilters(params: DiscoverSearchParams): boolean {
  return Boolean(
    params.type ||
    params.category ||
    params.city ||
    params.trust_tier ||
    params.location_type ||
    params.ownership ||
    params.level ||
    params.price ||
    params.attrs ||
    params.partners ||
    params.deals ||
    params.order_on ||
    params.sold_near ||
    isOpenNow(params)
  )
}

/**
 * The canonical query string when the URL spells "open now" a legacy way, or
 * null when it is already canonical.
 *
 * The parser accepts every spelling, but the sidebar checkbox and the filter
 * chip read `open_now === '1'` straight from the URL. A page answering
 * `?open=now` would filter correctly while the checkbox sat unticked and no
 * chip offered a way to clear it. Redirecting to `open_now=1` keeps the
 * address bar, the controls and the results saying the same thing.
 */
export function canonicalOpenNowQuery(params: DiscoverSearchParams): string | null {
  const legacy = params.open !== undefined || params.open_now === 'true'
  if (!legacy) return null
  return buildPageUrl(
    { ...params, open: undefined, open_now: isOpenNow(params) ? '1' : undefined },
    parsePage(params.page)
  )
}

/**
 * The canonical query string when the URL names a tab the old way, or null
 * when it is already canonical (ticket 322).
 *
 * `?type=creator` becomes `?tab=creators`, `?type=event` becomes
 * `?tab=events`, and `?type=business` (the old Brick & Mortar door) becomes the
 * Businesses tab with no chip. On the Creators and Events tabs a leftover
 * `type` is dropped, since collections belong to Businesses. `?tab=businesses`
 * is the default, so it is dropped too. Same reason as canonicalOpenNowQuery:
 * the address bar, the controls and the results must say the same thing.
 *
 * Ticket 326: `?type=creative` opens Creators, and an old `?category=` link
 * to a Creators category with no tab (`?category=wedding-photography`) opens
 * the Creators tab with the category kept. On Businesses it would show
 * nothing, since those pages left that tab.
 */
function creatorCategoryLink(category: string | undefined): boolean {
  return isCreatorTabLink(category)
}

export function canonicalTabQuery(params: DiscoverSearchParams): string | null {
  const fromType = legacyTypeTab(params.type)
  const fromCategory =
    !params.tab && !params.type && creatorCategoryLink(params.category) ? 'creators' : null
  const tab = fromType ?? fromCategory ?? parseDiscoverTab(params.tab)
  const typeStays = !fromType && tab === 'businesses'
  const canonical = {
    ...params,
    tab: tab === 'businesses' ? undefined : tab,
    type: typeStays ? params.type : undefined,
  }
  if (canonical.tab === params.tab && canonical.type === params.type) return null
  return buildPageUrl(canonical, parsePage(params.page))
}

/**
 * Both canonical fixes at once (open now, then the tab), or null when the URL
 * is already canonical. An empty string means "the bare path".
 */
export function canonicalDiscoverQuery(params: DiscoverSearchParams): string | null {
  const open = canonicalOpenNowQuery(params)
  const afterOpen: DiscoverSearchParams =
    open === null ? params : Object.fromEntries(new URLSearchParams(open))
  return canonicalTabQuery(afterOpen) ?? open
}

/**
 * Maps a discover-style query string onto `queryListings` arguments.
 *
 * `withFacets` is the caller's call: only `/discover` renders the facet sidebar,
 * and loading the counts for a page that has no sidebar is two RPCs of wasted
 * work.
 */
export function parseDiscoverParams(
  params: DiscoverSearchParams,
  options: { withFacets?: boolean; tabs?: boolean } = {}
): ListingsParams {
  // Discover and its city pages have tabs (ticket 322); /search does not.
  const tab = options.tabs ? parseDiscoverTab(params.tab) : null
  const type = tab ? (tabEntityType(tab) ?? (legacyTypeTab(params.type) ? undefined : params.type)) : params.type
  const location = parseLocationParams(params)
  // The distance sort cannot outlive the coordinates it sorts by: with no
  // location the RPC's NULLS-LAST ordering falls through to the next key and
  // the page would claim a proximity order it never applied.
  const sort = location ? params.sort : params.sort === 'distance' ? undefined : params.sort

  return {
    q: params.q,
    type,
    ...(tab === 'businesses' ? { businessesOnly: true } : {}),
    category: params.category,
    city: params.city,
    trust_tier: params.trust_tier,
    location_type: csv(params.location_type),
    ownership: params.ownership,
    level: csv(params.level),
    price: csv(params.price),
    attrs: csv(params.attrs),
    open_now: isOpenNow(params),
    partners: params.partners === '1',
    deals: params.deals === '1',
    order_on: csv(params.order_on),
    sold_near: params.sold_near && /^\d{5}$/.test(params.sold_near) ? params.sold_near : undefined,
    lat: location?.lat,
    lng: location?.lng,
    radius: location?.radius,
    sort,
    page: parsePage(params.page),
    ...(options.withFacets ? { withFacets: true } : {}),
  }
}

/**
 * The two ways out of an empty or failed radius search: the same search one
 * radius wider, and the same search with the location dropped.
 *
 * Both are plain links so they work before any JavaScript loads, and both go
 * back to page 1. `|| basePath` is load-bearing rather than defensive:
 * `buildPageUrl` returns an empty string when nothing is left in the query,
 * which is the ordinary case here since location is usually the only filter,
 * and an empty href renders as nothing at all. At the widest radius there is no
 * "wider area" link either, so the empty state would be a dead end under copy
 * promising two ways out. Never a dead end is the whole point of that screen.
 *
 * Lives here rather than on /discover because the radius keys now reach
 * /discover/[citySlug] and /search too, and an empty state whose escape links
 * exist on one page and not the others is the same drift this file exists to
 * end.
 */
export function buildLocationEscapeUrls(
  params: DiscoverSearchParams,
  basePath: string
): { widerRadiusUrl?: string; clearLocationUrl?: string } {
  const location = parseLocationParams(params)
  if (!location) return {}

  const nextRadius = widerRadius(location.radius)

  return {
    widerRadiusUrl:
      nextRadius !== null
        ? buildPageUrl({ ...params, radius: String(nextRadius) }, 1) || basePath
        : undefined,
    clearLocationUrl:
      buildPageUrl(
        {
          ...params,
          lat: undefined,
          lng: undefined,
          radius: undefined,
          // Dropping the coordinates drops the sort that depended on them.
          sort: params.sort === 'distance' ? undefined : params.sort,
        },
        1
      ) || basePath,
  }
}
