import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import {
  firstSearchValues,
  parseDiscoverParams,
  type DiscoverSearchParams,
} from '@/lib/listings/discover-params'
import { matchListingIds } from '@/lib/listings/query'
import { isFeatureEnabled } from '@/lib/env'
import { countOffMap } from '@/lib/map/mapCounts'
import { readNoPoint } from '@/lib/map/offMapServer'

/** Per visitor per minute. A filter tap is one call; a cached answer costs none. */
const PER_IP_LIMIT = 120

/** Shared answers stay fresh for 5 minutes, like a Discover page's data. */
const SHARED_CACHE = 'public, s-maxage=300, stale-while-revalidate=900'

/**
 * The map's search (ticket 345): every id Discover would show for the same
 * params, plus what the Quick Bar needs (facet groups and counts, categories,
 * cities). The map keeps its cached pins (/api/map/listings) and shows only
 * these, so the map and the list are one search in two views.
 *
 * Params are Discover's own (lib/listings/discover-params.ts), read the way
 * the Discover page reads them, tabs included (or the way /search reads
 * them, without tabs, for `list=search`).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const allowed = await checkRateLimit({
    bucket: 'map_search',
    identifier: getClientIp(req.headers),
    limit: PER_IP_LIMIT,
  })
  if (!allowed) {
    return NextResponse.json({ error: 'Too many requests.', code: 'RATE_LIMITED' }, { status: 429 })
  }

  const url = new URL(req.url)
  const raw = Object.fromEntries(url.searchParams) as DiscoverSearchParams
  const params = firstSearchValues(raw)
  // A map opened from /search (`list=search`, ticket 347) reads it the way
  // /search does: no tabs, every kind.
  const tabs = url.searchParams.get('list') !== 'search'
  // A bare map's Quick Bar (ticket 348) asks for the facets alone: the map
  // keeps its own pins, so the ids stay home.
  const facetsOnly = url.searchParams.get('only') === 'facets'
  const listingParams = parseDiscoverParams(params, { withFacets: true, tabs })

  const supabase = await createClient()
  const [match, { data: cities }, { data: categories }, noPoint] = await Promise.all([
    matchListingIds(listingParams, supabase),
    supabase.from('cities').select('name, slug').order('name'),
    supabase.from('categories').select('id, name, slug, parent_id').eq('is_active', true),
    // Ticket 438: the matches the map can't draw, counted rather than worked out.
    isFeatureEnabled('discoverRefresh') ? readNoPoint(supabase) : null,
  ])

  const unavailable = !!(match.radiusUnavailable || match.filtersUnavailable)
  // A visitor's own position is never stored in a shared cache, and an outage
  // is never cached as an answer.
  const shared = listingParams.lat === undefined && !unavailable

  return NextResponse.json(
    {
      ids: facetsOnly ? [] : match.ids,
      total: match.total,
      ...(noPoint ? { offMap: countOffMap(match.ids, noPoint) } : {}),
      ...(match.understood ? { understood: match.understood } : {}),
      ...(match.radiusUnavailable ? { radiusUnavailable: true } : {}),
      ...(match.filtersUnavailable ? { filtersUnavailable: true } : {}),
      groups: match.facets?.groups ?? [],
      counts: match.facets?.counts ?? { attribute: {}, price: {}, openNow: 0 },
      categories: categories ?? [],
      cities: cities ?? [],
      // The Quick Bar's flagged buttons (ticket 348). Read here, per request,
      // because /map itself is a static page.
      showDeals: isFeatureEnabled('coupons'),
      showOrderWhereSold: isFeatureEnabled('orderWhereSold'),
    },
    { headers: { 'Cache-Control': shared ? SHARED_CACHE : 'private, no-store' } }
  )
}
