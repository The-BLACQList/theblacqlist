import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { ChevronRight } from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/env'
import { loadListingsByIds, queryListings, LISTINGS_PAGE_SIZE } from '@/lib/listings/query'
import { buildPageUrl } from '@/lib/listings/pagination'
import { parseLocationParams } from '@/lib/listings/location-params'
import {
  buildLocationEscapeUrls,
  canonicalTabQuery,
  parseDiscoverParams,
  hasFacetFilters,
  parsePage,
  firstSearchValues,
  type DiscoverSearchParams,
} from '@/lib/listings/discover-params'
import { Container } from '@/components/layout/container'
import { pageOpenGraph, pageTwitter } from '@/lib/seo/share'
import { SearchRow } from '@/components/discovery/SearchRow'
import {
  TopRowFilters,
  TopRowFiltersData,
  TopRowFiltersProvider,
} from '@/components/discovery/TopRowFilters'
import { cn } from '@/lib/utils'
import { QuickBar, QuickBarSkeleton } from '@/components/discovery/QuickBar'
import { SortMenu } from '@/components/discovery/SortMenu'
import { ActiveFilterChips } from '@/components/discovery/ActiveFilterChips'
import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { UnderstoodNote } from '@/components/discovery/UnderstoodNote'
import { HappeningNowStrip } from '@/components/discovery/HappeningNowStrip'
import { SearchAssist } from '@/components/discovery/SearchAssist'
import { mapHref } from '@/lib/listings/viewHref'
import { parseCuePicks, withoutCuePicks } from '@/lib/listings/cuePicksParam'
import { shouldAssist } from '@/lib/search/assist'
import { DiscoverTabs } from '@/components/discovery/DiscoverTabs'
import { TabEmptyState } from '@/components/discovery/TabEmptyState'
import { CreatorsPointer } from '@/components/discovery/CreatorsPointer'
import { countCreatorMatches } from '@/lib/listings/creatorsPointer'
import { parseDiscoverTab, tabMeta } from '@/lib/listings/kind'
import { barShown, categoryOnBar, creatorMenuSlugs } from '@/lib/listings/quickBar'
import { tabHref } from '@/lib/listings/tabHref'

// ─── Types ────────────────────────────────────────────────────────────────────

interface PageProps {
  params: Promise<{ citySlug: string }>
  // The same key set /discover reads. This page used to declare four of them,
  // which meant a facet arriving on a shared or crawled URL was dropped in
  // silence and the page answered wider than the address bar said.
  searchParams: Promise<Omit<DiscoverSearchParams, 'city'>>
}

type CityRow = {
  id: string
  name: string
  slug: string
  metro_area: string | null
  states: { name: string; code: string } | null
}

// ─── Data ─────────────────────────────────────────────────────────────────────

async function getCity(slug: string): Promise<CityRow | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('cities')
    .select('id, name, slug, metro_area, states!cities_state_id_fkey(name, code)')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()
  return data as CityRow | null
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { citySlug } = await params
  const city = await getCity(citySlug)
  if (!city) return { title: 'Not Found' }

  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'
  const canonicalUrl = `${BASE_URL}/discover/${citySlug}`

  const locationLabel = city.states ? `${city.name}, ${city.states.code}` : city.name

  // The root template adds " | The BLACQList" (ticket 330: it was here too).
  const title = `Black-Owned Businesses in ${locationLabel}`
  const description = `Discover and support Black-owned businesses in ${locationLabel}. Browse restaurants, salons, professional services, and more on The BLACQList.`
  const share = {
    title,
    description: `Discover Black-owned businesses in ${locationLabel} on The BLACQList.`,
    url: canonicalUrl,
  }

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: pageOpenGraph(share),
    twitter: pageTwitter({ ...share, description }),
  }
}

// ─── Content (awaits searchParams) ────────────────────────────────────────────

async function CityContent({
  city,
  searchParams,
}: {
  city: CityRow
  searchParams: PageProps['searchParams']
}) {
  // Discover and Map Refresh (ticket 434). Off, everything below is today's.
  const refresh = isFeatureEnabled('discoverRefresh')
  const params = firstSearchValues(await searchParams)
  const page = parsePage(params.page)
  const tab = parseDiscoverTab(params.tab)

  const supabase = await createClient()
  const listingParams = {
    ...parseDiscoverParams(params, { withFacets: true, tabs: true }),
    // The route segment is the city, and it overrides whatever `?city=` says.
    // A visitor on /discover/atlanta with a stale `?city=houston` in the URL is
    // on the Atlanta page and gets Atlanta.
    city: city.slug,
  }
  const cueIds = parseCuePicks(params.cue)
  const [result, { data: categories }, creatorMatches, picked] = await Promise.all([
    queryListings(listingParams),
    // Same sidebar as /discover, so the same full category list.
    supabase.from('categories').select('id, name, slug, parent_id').eq('is_active', true),
    // The Creators pointer on a Businesses search (ticket 326), in this city.
    tab === 'businesses' ? countCreatorMatches(listingParams) : Promise.resolve(0),
    // Cue's picks, carried from the map (ticket 347).
    cueIds ? loadListingsByIds(cueIds) : Promise.resolve([]),
  ])
  const viewHref = mapHref(params, city.slug)

  const groups = result.facets?.groups ?? []
  const counts = result.facets?.counts ?? { attribute: {}, price: {}, openNow: 0 }

  const nextPageUrl =
    result.total > page * LISTINGS_PAGE_SIZE
      ? // Every param travels to page 2, not just the three this page used to
        // know about — otherwise paging silently widened the result set.
        `/discover/${city.slug}${buildPageUrl({ ...params, city: undefined }, page + 1)}`
      : undefined

  // A city page can still carry a Near You triple: the visitor filtered on
  // /discover and clicked through. The escape links resolve relative to this
  // route, so the base path is the city page, not /discover.
  const basePath = `/discover/${city.slug}`
  const location = parseLocationParams(params)
  const { widerRadiusUrl, clearLocationUrl } = buildLocationEscapeUrls(params, basePath)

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
      params={{ ...parseDiscoverParams(params, { tabs: true }), city: city.slug }}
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
      {/* The same Quick Bar as /discover, minus the city picker in All
          Filters: the route is the city. */}
      {refresh && (
        <TopRowFiltersData
          data={{
            total: result.total,
            showDeals: isFeatureEnabled('coupons'),
            showOrderWhereSold: isFeatureEnabled('orderWhereSold'),
            categories: categories ?? [],
            groups,
            counts,
          }}
        />
      )}
      <div className={cn('border-b border-charcoal/10 bg-white', refresh && 'max-md:hidden')}>
        <Container>
          <QuickBar
            hideCityFilter
            showDeals={isFeatureEnabled('coupons')}
            showOrderWhereSold={isFeatureEnabled('orderWhereSold')}
            tab={tab}
            total={result.total}
            refresh={refresh}
            categories={categories ?? []}
            groups={groups}
            counts={counts}
          />
        </Container>
      </div>

      <Container className={refresh ? 'pt-3 pb-24 md:pt-4' : 'pt-1 pb-8 md:pt-4'}>
        {refresh && (
          // Phones have no Quick Bar (ticket 437), so every pick is a chip here.
          <ActiveFilterChips
            className="mb-2 md:hidden"
            hideCityFilter
            refresh
            groups={groups}
            categories={categories ?? []}
          />
        )}
        <ActiveFilterChips
          className={refresh ? 'mb-2 max-md:hidden' : 'mb-2'}
          hideCityFilter
          hideKeys={shown.keys}
          hideAttrs={shown.attrs}
          refresh={refresh}
          groups={groups}
          categories={categories ?? []}
        />

        {/* A thin search filled by a rescue says so (ticket 317). */}
        <UnderstoodNote understood={result.understood} />
        {tab === 'businesses' && (
          <CreatorsPointer count={creatorMatches} basePath={basePath} params={params} />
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
            cuePicksShowAllHref={withoutCuePicks(basePath, { ...params, city: undefined })}
          />
        ) : tab !== 'businesses' && tabIsEmpty ? (
          <TabEmptyState tab={tab} basePath={basePath} />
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
          clearFiltersUrl={tabHref(basePath, tab, {})}
          assist={assist}
          tab={tab}
          controls={<SortMenu refresh={refresh} />}
        />
        )}
      </Container>
    </>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function CityPage({ params, searchParams }: PageProps) {
  const refresh = isFeatureEnabled('discoverRefresh')
  const { citySlug } = await params
  const city = await getCity(citySlug)
  if (!city) notFound()

  const locationLabel = city.states ? `${city.name}, ${city.states.code}` : city.name

  // Old `?type=creator` / `?type=event` links (ticket 322). proxy.ts sends the
  // real 307; this is the backstop, as on /discover.
  const query = firstSearchValues(await searchParams)
  const canonical = canonicalTabQuery(query)
  if (canonical !== null) redirect(`/discover/${citySlug}${canonical}`)
  const tab = parseDiscoverTab(query.tab)
  const row = (
    <div className={refresh ? 'mb-3 md:mb-5' : 'mt-2 md:mt-4'}>
      <Suspense>
        <SearchRow
          placeholder={`${tabMeta(tab).searchLabel} in ${city.name}…`}
          targetPath={`/discover/${citySlug}`}
          view="list"
          viewHref={mapHref(query, city.slug)}
          refresh={refresh}
          filters={refresh && <TopRowFilters tab={tab} hideCityFilter />}
        />
      </Suspense>
    </div>
  )

  const page = (
    <>
      {/* Search, then the city as a one-line title, then the tabs (ticket
          323: the same compact top as /discover, so the first results show
          on a phone's first screen). Breadcrumb and metro from md up. */}
      <div className="bg-white">
        <Container className={refresh ? 'pt-2 md:pt-2.5' : 'pt-2 md:pt-5'}>
          {/* The row leads with the refresh, where the map has it too (ticket 437). */}
          {refresh && row}
          <nav
            aria-label="Breadcrumb"
            className="hidden items-center gap-1.5 font-subhead text-sm text-charcoal-soft mb-2 md:flex"
          >
            <Link
              href="/discover"
              className={`hover:text-charcoal transition-colors${refresh ? ' -my-3 inline-flex min-h-11 min-w-11 items-center underline underline-offset-2' : ''}`}
            >
              Discover
            </Link>
            <ChevronRight className="size-3" aria-hidden="true" />
            <span className="text-brand-black font-semibold">{locationLabel}</span>
          </nav>
          <h1 className="font-headline text-xl md:text-3xl text-brand-black">
            Black-Owned Businesses in {city.name}
          </h1>
          {city.metro_area && (
            <p className="hidden font-body text-sm text-charcoal-soft mt-1 md:block">{city.metro_area}</p>
          )}
          {!refresh && row}
          <DiscoverTabs
            active={tab}
            basePath={`/discover/${citySlug}`}
            params={query}
            className="md:mt-2"
            refresh={refresh}
          />
        </Container>
      </div>

      {/* Happening now posts (part F). Renders nothing with the flag off or no posts. */}
      <Suspense fallback={null}>
        <HappeningNowStrip cityId={city.id} placeLabel={`in ${city.name}`} />
      </Suspense>

      {/* Listings */}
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
        <CityContent city={city} searchParams={searchParams} />
      </Suspense>
    </>
  )
  return refresh ? (
    <TopRowFiltersProvider>
      <div data-discover="new">{page}</div>
    </TopRowFiltersProvider>
  ) : (
    page
  )
}
