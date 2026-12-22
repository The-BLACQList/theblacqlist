import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'

import { Container } from '@/components/layout/container'
import { SearchRow } from '@/components/discovery/SearchRow'
import { isFeatureEnabled } from '@/lib/env'
import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { loadListingsByIds, queryListings, LISTINGS_PAGE_SIZE } from '@/lib/listings/query'
import { buildPageUrl } from '@/lib/listings/pagination'
import { parseLocationParams } from '@/lib/listings/location-params'
import {
  buildLocationEscapeUrls,
  parseDiscoverParams,
  parsePage,
  firstSearchValues,
  type DiscoverSearchParams,
} from '@/lib/listings/discover-params'
import { TourWitness } from '@/components/tour/TourWitness'
import { SearchAssist } from '@/components/discovery/SearchAssist'
import { mapHref } from '@/lib/listings/viewHref'
import { parseCuePicks, withoutCuePicks } from '@/lib/listings/cuePicksParam'
import { CueSearchAnswer } from '@/components/discovery/CueSearchAnswer'
import { shouldAssist, wantsCue } from '@/lib/search/assist'
import { logZeroResultSearch } from '@/lib/search/zeroResultLog'
import { UnderstoodNote } from '@/components/discovery/UnderstoodNote'
import { ProductMatches } from '@/components/discovery/ProductMatches'

export const metadata: Metadata = {
  title: 'Search',
  description:
    'Search for Black-owned businesses by name, category, city, or keyword across The BLACQList national directory.',
}

interface SearchPageProps {
  // The same key set /discover reads — see lib/listings/discover-params.ts.
  searchParams: Promise<DiscoverSearchParams>
}

async function SearchResults({ searchParams }: { searchParams: SearchPageProps['searchParams'] }) {
  // Discover and Map Refresh (ticket 434). Off, everything below is today's.
  const refresh = isFeatureEnabled('discoverRefresh')
  const params = firstSearchValues(await searchParams)
  const query = params.q?.trim() ?? ''

  if (!query) {
    return (
      <div className="py-16 text-center">
        <p className="font-headline text-xl text-brand-black mb-2">What are you looking for?</p>
        <p className="font-subhead text-sm text-charcoal">
          Enter a name, category, or keyword above to search the directory.
        </p>
        <p className="font-subhead text-sm text-charcoal mt-4">
          Or{' '}
          <Link
            href="/discover"
            className={`text-amber underline underline-offset-2 ${refresh ? 'hover:text-brand-black' : 'hover:text-light-gold'}`}
          >
            browse all businesses
          </Link>{' '}
          to explore by category or type.
        </p>
      </div>
    )
  }

  const page = parsePage(params.page)

  const listingParams = {
    ...parseDiscoverParams(params),
    // `query` is the trimmed form the empty-state check above already ran on.
    q: query,
  }
  const cueIds = parseCuePicks(params.cue)
  const [result, picked] = await Promise.all([
    queryListings(listingParams),
    cueIds ? loadListingsByIds(cueIds) : Promise.resolve([]),
  ])
  // The map opened from here comes back here (`list=search`, ticket 347).
  const viewHref = mapHref(params, null, 'search')

  // Anonymous zero-result log (ticket 142). Skipped when a radius or deep
  // filter could not run: that zero is an outage, not a gap in the directory.
  // A rescued search is logged too (ticket 317), with what matched as typed.
  logZeroResultSearch({
    query,
    resultCount: result.understood?.literalTotal ?? result.total,
    rescued: result.understood
      ? { shown: result.total, category: result.understood.category?.slug }
      : null,
    page,
    citySlug: params.city,
    categorySlug: params.category,
    degraded: Boolean(result.radiusUnavailable || result.filtersUnavailable),
  })

  const nextPageUrl =
    result.total > page * LISTINGS_PAGE_SIZE ? buildPageUrl(params, page + 1) : undefined

  // Read again for the empty-state copy; parseDiscoverParams ran the same parse
  // for the query itself. Both escape links keep `q` — dropping the location is
  // not the same as abandoning the search.
  const location = parseLocationParams(params)
  const { widerRadiusUrl, clearLocationUrl } = buildLocationEscapeUrls(params, '/search')

  // Fewer than three exact matches: ask the follow-up questions too
  // (lib/services/searchAssist.ts), so a search never ends in a blank.
  const assist = shouldAssist({
    q: query,
    total: result.total,
    page,
    radiusUnavailable: result.radiusUnavailable,
    filtersUnavailable: result.filtersUnavailable,
  }) ? (
    <SearchAssist
      params={listingParams}
      exactTotal={result.total}
      mapHref={viewHref}
      refresh={refresh}
    />
  ) : undefined

  // The answer above the grid, for searches that read like a question or came
  // back thin (wantsCue). Keyword searches stay free and instant. Mounted
  // whatever the AI flag says (ticket 255): /api/cue answers with Cue when it
  // can and with the quick answer from our listings when it can't, so the
  // strip never vanishes. Keyed on the words and place so a new search starts
  // a fresh answer.
  const cue =
    wantsCue({ q: query, total: result.total, page }) ? (
      <CueSearchAnswer
        key={`${query}|${location?.lat ?? ''},${location?.lng ?? ''}`}
        query={query}
        near={location ? { lat: location.lat, lng: location.lng } : null}
      />
    ) : null

  return (
    <>
      {/* Tour evidence: a real search ran in this render. Sits after the
          empty-query early return — visiting /search is not searching. */}
      <TourWitness step="search_ran" />
      {cue}
      {/* "See Results Below" in the answer strip jumps here. */}
      <div id="search-results" tabIndex={-1} className="scroll-mt-24 outline-none" />
      <UnderstoodNote understood={result.understood} />
      {/* Track 3: matching Shop items on the first page, once the Shop is open. */}
      {page === 1 && picked.length === 0 && isFeatureEnabled('marketplaceOpen') && (
        <Suspense fallback={null}>
          <ProductMatches q={query} />
        </Suspense>
      )}
      {picked.length > 0 ? (
        // Cue's picks, carried from the map or Cue's answer (ticket 347).
        <DiscoveryGrid
          entities={picked}
          total={picked.length}
          refresh={refresh}
          query={query}
          showDistance
          mapViewHref={viewHref}
          origin={location ? { lat: location.lat, lng: location.lng } : null}
          cuePicksShowAllHref={withoutCuePicks('/search', params)}
        />
      ) : (
      <DiscoveryGrid
        entities={result.entities}
        total={result.total}
        refresh={refresh}
        query={query}
        nextPageUrl={nextPageUrl}
        currentPage={page}
        radiusMiles={location?.radius ?? null}
        showDistance
        mapViewHref={viewHref}
        origin={location ? { lat: location.lat, lng: location.lng } : null}
        radiusUnavailable={result.radiusUnavailable ?? false}
        filtersUnavailable={result.filtersUnavailable ?? false}
        widerRadiusUrl={widerRadiusUrl}
        clearLocationUrl={clearLocationUrl}
        clearFiltersUrl={`/search?q=${encodeURIComponent(query)}`}
        assist={assist}
      />
      )}
    </>
  )
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const refresh = isFeatureEnabled('discoverRefresh')
  const params = firstSearchValues(await searchParams)
  return (
    // As tall as its loader, so the footer never jumps in on a short page (ticket 272).
    <div className="min-h-screen" data-discover={refresh ? 'new' : undefined}>
      {/* Search bar */}
      <div className="border-b border-charcoal/10 bg-white">
        <Container className={refresh ? 'py-2 md:py-2.5' : 'py-4'}>
          {/* The page has no visible title (the search bar is the page), but
              screen readers and the document outline still need an h1. */}
          <h1 className="sr-only">Search businesses</h1>
          <Suspense>
            {/* List | Map at the end of the row, as on Discover and the map
                (ticket 348). No search yet, nothing to map. */}
            <SearchRow
              placeholder="Search businesses, categories, or cities…"
              targetPath="/search"
              view="list"
              viewHref={params.q?.trim() ? mapHref(params, null, 'search') : undefined}
              refresh={refresh}
            />
          </Suspense>
        </Container>
      </div>

      {/* Results */}
      <Container className={refresh ? 'pt-8 pb-24' : 'py-8'}>
        <Suspense fallback={<DiscoveryGrid entities={[]} total={0} isLoading refresh={refresh} />}>
          <SearchResults searchParams={searchParams} />
        </Suspense>
      </Container>
    </div>
  )
}
