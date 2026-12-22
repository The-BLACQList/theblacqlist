import type { Metadata } from 'next'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'

import { Container } from '@/components/layout/container'
import { SearchRow } from '@/components/discovery/SearchRow'
import {
  TopRowFilters,
  TopRowFiltersData,
  TopRowFiltersProvider,
} from '@/components/discovery/TopRowFilters'
import { cn } from '@/lib/utils'
import { discoverTitle } from '@/components/discovery/DiscoverBanner'
import { QuickBar, QuickBarSkeleton } from '@/components/discovery/QuickBar'
import { SortMenu } from '@/components/discovery/SortMenu'
import { ActiveFilterChips } from '@/components/discovery/ActiveFilterChips'
import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { UnderstoodNote } from '@/components/discovery/UnderstoodNote'
import { SearchAssist } from '@/components/discovery/SearchAssist'
import { mapHref } from '@/lib/listings/viewHref'
import { parseCuePicks, withoutCuePicks } from '@/lib/listings/cuePicksParam'
import { DiscoverPlaceLine } from '@/components/discovery/place/DiscoverPlaceLine'
import { PlaceBar } from '@/components/discovery/place/PlaceBar'
import { SharedPointProvider } from '@/components/discovery/place/SharedPoint'
import { DiscoverTabs } from '@/components/discovery/DiscoverTabs'
import { TabEmptyState } from '@/components/discovery/TabEmptyState'
import { CreatorsPointer } from '@/components/discovery/CreatorsPointer'
import { countCreatorMatches } from '@/lib/listings/creatorsPointer'
import { parseDiscoverTab, tabEntityType, tabMeta } from '@/lib/listings/kind'
import { barShown, categoryOnBar, creatorMenuSlugs } from '@/lib/listings/quickBar'
import { tabHref } from '@/lib/listings/tabHref'
import { shouldAssist } from '@/lib/search/assist'
import { loadListingsByIds, queryListings, LISTINGS_PAGE_SIZE } from '@/lib/listings/query'
import { buildPageUrl } from '@/lib/listings/pagination'
import { parseLocationParams } from '@/lib/listings/location-params'
import {
  buildLocationEscapeUrls,
  canonicalDiscoverQuery,
  parseDiscoverParams,
  hasFacetFilters,
  parsePage,
  firstSearchValues,
  type DiscoverSearchParams,
} from '@/lib/listings/discover-params'
import { discoverForYouOn } from '@/lib/discover/flag'
import { ALL_BUSINESSES_ID, browsingAll } from '@/lib/discover/place'
import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/env'

export const metadata: Metadata = {
  title: 'Discover Black-Owned Businesses',
  description:
    'Browse Black-owned businesses across every city, industry, and category. Filter by identity, amenities, price, and hours. Find exactly what you need and support who matters.',
}

interface DiscoverPageProps {
  // The full key set lives in lib/listings/discover-params.ts, which is also
  // what maps it onto queryListings. This page was the only one that read every
  // key; the city page and /search read three of them and dropped the rest.
  searchParams: Promise<DiscoverSearchParams>
}

async function DiscoverContent({
  searchParams,
}: {
  searchParams: DiscoverPageProps['searchParams']
}) {
  // Discover and Map Refresh (ticket 434). Off, everything below is today's.
  const refresh = isFeatureEnabled('discoverRefresh')
  const params = firstSearchValues(await searchParams)
  const page = parsePage(params.page)
  const tab = parseDiscoverTab(params.tab)

  // All-or-nothing: a partial or out-of-range location is dropped whole rather
  // than passed through, because the RPC treats a NULL in the triple as "no
  // radius filter" and would answer the entire directory under a Near You label.
  // Read again here for the empty-state links below; parseDiscoverParams runs
  // the same parse for the query itself.
  const location = parseLocationParams(params)

  const supabase = await createClient()
  const listingParams = parseDiscoverParams(params, { withFacets: true, tabs: true })
  const cueIds = parseCuePicks(params.cue)
  const [result, { data: cities }, { data: categories }, creatorMatches, picked] = await Promise.all([
    queryListings(listingParams),
    supabase.from('cities').select('name, slug').order('name'),
    // Parents and subcategories both: the sidebar nests them into a tree, and
    // the chips need a subcategory's name or they show its raw slug.
    supabase.from('categories').select('id, name, slug, parent_id').eq('is_active', true),
    // A Businesses search also counts its Creators matches for the pointer
    // (ticket 326). Never throws; 0 shows nothing.
    tab === 'businesses' ? countCreatorMatches(listingParams) : Promise.resolve(0),
    // Cue's picks, carried from the map (ticket 347).
    cueIds ? loadListingsByIds(cueIds) : Promise.resolve([]),
  ])
  const viewHref = mapHref(params)

  const groups = result.facets?.groups ?? []
  const counts = result.facets?.counts ?? { attribute: {}, price: {}, openNow: 0 }

  const nextPageUrl =
    result.total > page * LISTINGS_PAGE_SIZE ? buildPageUrl(params, page + 1) : undefined

  // The two ways out of an empty or failed radius search. Shared with the city
  // page and /search, which now receive the radius keys too.
  const { widerRadiusUrl, clearLocationUrl } = buildLocationEscapeUrls(params, '/discover')

  // Fewer than three exact matches: ask the follow-up questions too
  // (lib/services/searchAssist.ts), so a search never ends in a blank.
  const assist = shouldAssist({
    q: params.q,
    total: result.total,
    page,
    radiusUnavailable: result.radiusUnavailable,
    filtersUnavailable: result.filtersUnavailable,
  }) ? (
    <SearchAssist
      params={parseDiscoverParams(params, { tabs: true })}
      exactTotal={result.total}
      mapHref={viewHref}
      refresh={refresh}
    />
  ) : undefined

  // Nothing on the tab at all, not a search or filter that missed (ticket 322).
  const tabIsEmpty =
    result.total === 0 &&
    page === 1 &&
    !params.q &&
    !location &&
    !hasFacetFilters(params) &&
    !result.radiusUnavailable &&
    !result.filtersUnavailable

  // What the Quick Bar shows as pressed buttons and rows gets no chip
  // ("Chips Only for Picks", ticket 323).
  const shown = barShown(tab, {
    locationTypes: params.location_type?.split(',').filter(Boolean) ?? [],
    creatorAttrSlugs: creatorMenuSlugs(groups),
    type: params.type ?? null,
    categoryOnBar: categoryOnBar(categories ?? [], {
      tab,
      activeSlug: params.category ?? null,
      type: params.type ?? null,
    }),
  })

  return (
    <>
      {/* The Quick Bar (ticket 323): All Filters pinned left, the tab's own
          quick filters, then the category rows. No sidebar at any width. */}
      {refresh && (
        <TopRowFiltersData
          data={{
            total: result.total,
            showDeals: isFeatureEnabled('coupons'),
            showOrderWhereSold: isFeatureEnabled('orderWhereSold'),
            cities: cities ?? [],
            categories: categories ?? [],
            groups,
            counts,
          }}
        />
      )}
      <div className={cn('border-b border-charcoal/10 bg-white', refresh && 'max-md:hidden')}>
        <Container>
          <QuickBar
            showDeals={isFeatureEnabled('coupons')}
            showOrderWhereSold={isFeatureEnabled('orderWhereSold')}
            tab={tab}
            total={result.total}
            refresh={refresh}
            cities={cities ?? []}
            categories={categories ?? []}
            groups={groups}
            counts={counts}
          />
        </Container>
      </div>

      <Container className={refresh ? 'pt-3 pb-24 md:pt-4' : 'pt-1 pb-8 md:pt-4'}>
        {discoverForYouOn() && tab === 'businesses' && browsingAll(params) && (
          // Where the place line's All Businesses link lands (ticket 441). Out
          // of sight until the rows above it give it something to head off (443).
          <h2 id={ALL_BUSINESSES_ID} tabIndex={-1} className="sr-only scroll-mt-4">
            All Businesses
          </h2>
        )}
        {refresh && (
          // Phones have no Quick Bar (ticket 437), so every pick is a chip here.
          <ActiveFilterChips
            className="mb-2 md:hidden"
            refresh
            groups={groups}
            categories={categories ?? []}
            cities={cities ?? []}
          />
        )}
        <ActiveFilterChips
          className={refresh ? 'mb-2 max-md:hidden' : 'mb-2'}
          hideKeys={shown.keys}
          hideAttrs={shown.attrs}
          refresh={refresh}
          groups={groups}
          categories={categories ?? []}
          cities={cities ?? []}
        />

        {/* A thin search filled by a rescue says so (ticket 317). */}
        <UnderstoodNote understood={result.understood} />
        {tab === 'businesses' && (
          <CreatorsPointer count={creatorMatches} basePath="/discover" params={params} />
        )}
        {picked.length > 0 ? (
          <DiscoveryGrid
            entities={picked}
            total={picked.length}
            refresh={refresh}
            query={params.q}
            showDistance
            mapViewHref={viewHref}
            origin={location ? { lat: location.lat, lng: location.lng } : null}
            tab={tab}
            cuePicksShowAllHref={withoutCuePicks('/discover', params)}
          />
        ) : tab !== 'businesses' && tabIsEmpty ? (
          <TabEmptyState tab={tab} basePath="/discover" />
        ) : (
        <DiscoveryGrid
          entities={result.entities}
          total={result.total}
          refresh={refresh}
          query={params.q}
          nextPageUrl={nextPageUrl}
          currentPage={page}
          radiusMiles={location?.radius ?? null}
          showDistance
          mapViewHref={viewHref}
          origin={location ? { lat: location.lat, lng: location.lng } : null}
          radiusUnavailable={result.radiusUnavailable ?? false}
          filtersUnavailable={result.filtersUnavailable ?? false}
          levels={params.level?.split(',')}
          filtersActive={hasFacetFilters(params)}
          widerRadiusUrl={widerRadiusUrl}
          clearLocationUrl={clearLocationUrl}
          clearFiltersUrl={tabHref('/discover', tab, {})}
          assist={assist}
          tab={tab}
          controls={<SortMenu refresh={refresh} />}
        />
        )}
      </Container>
    </>
  )
}

export default async function DiscoverPage({ searchParams }: DiscoverPageProps) {
  const refresh = isFeatureEnabled('discoverRefresh')
  const forYou = discoverForYouOn()
  const params = firstSearchValues(await searchParams)

  // Old "Open now" links (`?open=now`, `?open_now=true`) land on the canonical
  // `open_now=1` so the sidebar checkbox and chip match the results. proxy.ts
  // does this first as a real 307; this is the backstop, and it runs after the
  // loading.tsx shell has streamed, so on its own it would be a client hop.
  const canonical = canonicalDiscoverQuery(params)
  if (canonical !== null) redirect(`/discover${canonical}`)
  const tab = parseDiscoverTab(params.tab)
  const title = (
    <h1
      className={`sr-only font-headline text-brand-black md:not-sr-only ${refresh ? 'md:mt-5' : 'md:mb-4'} md:block md:text-3xl`}
    >
      {discoverTitle(tabEntityType(tab) ?? (typeof params.type === 'string' ? params.type : null))}
    </h1>
  )

  const page = (
    // As tall as its loader, so the footer never jumps in on a short page (ticket 272).
    <div className="min-h-screen" data-discover={refresh ? 'new' : undefined}>
      {/* One line of title where the photo banner was (ticket 323), so the
          first results show on a phone's first screen. On phones the title is
          for screen readers only: the tabs say where you are. */}
      <div className="bg-white">
        <Container className={refresh ? 'pt-2 md:pt-2.5' : 'pt-2 md:pt-6'}>
          {!refresh && title}
          <Suspense>
            {/* List | Map at the end of the row, where the map has it too (ticket 348). */}
            <SearchRow
              placeholder={`${tabMeta(tab).searchLabel}…`}
              targetPath="/discover"
              view="list"
              viewHref={mapHref(params)}
              refresh={refresh}
              filters={refresh && <TopRowFilters tab={tab} />}
            />
          </Suspense>
          {/* The row leads with the refresh, where the map has it too (ticket 437). */}
          {refresh && title}
          <DiscoverTabs active={tab} basePath="/discover" params={params} className="md:mt-2" refresh={refresh} />
        </Container>
      </div>

      {/* The city, on Businesses for now (ticket 441); 446 adds the other tabs. */}
      {forYou && tab === 'businesses' && (
        <Suspense fallback={<PlaceBar />}>
          <DiscoverPlaceLine jump={browsingAll(params)} />
        </Suspense>
      )}

      <Suspense
        fallback={
          <>
            <div className={cn('border-b border-charcoal/10 bg-white', refresh && 'max-md:hidden')}>
              <Container>
                <QuickBarSkeleton tab={tab} refresh={refresh} />
              </Container>
            </div>
            <Container className={refresh ? 'pt-3 pb-24 md:pt-4' : 'pt-1 pb-8 md:pt-4'}>
              <DiscoveryGrid entities={[]} total={0} isLoading refresh={refresh} />
            </Container>
          </>
        }
      >
        <DiscoverContent searchParams={searchParams} />
      </Suspense>
    </div>
  )
  if (!refresh) return page
  const row = <TopRowFiltersProvider>{page}</TopRowFiltersProvider>
  return forYou ? <SharedPointProvider>{row}</SharedPointProvider> : row
}
