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
import { DiscoverRows, LoadingRows, type ListName } from '@/components/discovery/rows/DiscoverRows'
import { PersonTop, PersonTopLoading } from '@/components/discovery/PersonTop'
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
import { loadEventsInOrder, type EventsInOrder } from '@/lib/discover/eventsData'
import { decideRows, discoverPerson, guessPerson, guessRowKinds, readCreatorRows } from '@/lib/discover/person'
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

/**
 * Everything Discover reads for one address, for the Quick Bar and the list.
 * Who is looking, and Personalized Discover's switch, change nothing in here.
 */
async function loadDiscover(params: DiscoverSearchParams) {
  // Discover and Map Refresh (ticket 434). Off, everything below is today's.
  const refresh = isFeatureEnabled('discoverRefresh')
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

  return {
    refresh,
    params,
    page,
    tab,
    location,
    result,
    cities: cities ?? [],
    categories: categories ?? [],
    creatorMatches,
    picked,
    viewHref,
    groups,
    counts,
    nextPageUrl,
    widerRadiusUrl,
    clearLocationUrl,
    assist,
    tabIsEmpty,
    shown,
  }
}

type DiscoverData = Awaited<ReturnType<typeof loadDiscover>> & { byDate?: EventsInOrder }

/** Events while only browsing. Later pages too, so the order holds from one to the next. */
const goesByDate = (params: DiscoverSearchParams) =>
  parseDiscoverTab(params.tab) === 'events' && browsingAll({ ...params, page: undefined })

/**
 * Events by date, their city's first (ticket 446), in place of the search's own
 * order. The count, the pages and the cards all come from the one order. If it
 * can't be read, the tab is what it was.
 */
async function inDateOrder(
  search: Promise<DiscoverData>,
  dates: Promise<EventsInOrder | null>
): Promise<DiscoverData> {
  const [data, byDate] = await Promise.all([search, dates])
  if (!byDate) return data
  // A paid slot stays where it was, labelled, above the headings. It isn't shown twice.
  const paid = data.result.entities.filter((e) => e.is_sponsored && byDate.ids.has(e.id))
  const paidIds = new Set(paid.map((e) => e.id))
  const total = byDate.ids.size
  return {
    ...data,
    byDate: {
      ...byDate,
      groups: byDate.groups
        .map((g) => ({ ...g, ids: g.ids.filter((id) => !paidIds.has(id)) }))
        .filter((g) => g.ids.length > 0),
    },
    result: { ...data.result, total, entities: [...paid, ...byDate.entities.filter((e) => !paidIds.has(e.id))] },
    nextPageUrl: total > data.page * LISTINGS_PAGE_SIZE ? buildPageUrl(data.params, data.page + 1) : undefined,
    tabIsEmpty: total === 0 && data.page === 1,
  }
}

/** The Quick Bar (ticket 323): all of the tab's quick filters, then the category rows. */
function DiscoverBar({ data }: { data: DiscoverData }) {
  const { refresh, tab, result, cities, categories, groups, counts } = data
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
            cities,
            categories,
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
            cities={cities}
            categories={categories}
            groups={groups}
            counts={counts}
          />
        </Container>
      </div>
    </>
  )
}

/** The chips, notes and cards. `below` when Personalized Discover's rows and the list's heading are above it. */
function DiscoverList({ data, below = false }: { data: DiscoverData; below?: boolean }) {
  const {
    refresh,
    params,
    page,
    tab,
    location,
    result,
    cities,
    categories,
    creatorMatches,
    picked,
    viewHref,
    groups,
    nextPageUrl,
    widerRadiusUrl,
    clearLocationUrl,
    assist,
    tabIsEmpty,
    shown,
    byDate,
  } = data
  // With a sort picked, the menu's first choice goes back to dates (ticket 446).
  const dateOrderIfUnsorted = discoverForYouOn() && !!params.sort && goesByDate({ ...params, sort: undefined })
  return (
      <Container className={refresh ? 'pt-3 pb-24 md:pt-4' : 'pt-1 pb-8 md:pt-4'}>
        {discoverForYouOn() && tab === 'businesses' && browsingAll(params) && !below && (
          // Where the place line's All Businesses link lands (ticket 441). Out
          // of sight when there are no rows above it for it to head off.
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
            categories={categories}
            cities={cities}
          />
        )}
        <ActiveFilterChips
          className={refresh ? 'mb-2 max-md:hidden' : 'mb-2'}
          hideKeys={shown.keys}
          hideAttrs={shown.attrs}
          refresh={refresh}
          groups={groups}
          categories={categories}
          cities={cities}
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
          controls={<SortMenu refresh={refresh} byDate={!!byDate || dateOrderIfUnsorted} />}
          groups={byDate?.groups}
          below={below}
        />
        )}
      </Container>
  )
}

const LIST_LOADING = (
  <Container className="pt-3 pb-24 md:pt-4">
    <DiscoveryGrid entities={[]} total={0} isLoading refresh />
  </Container>
)

/** Today's Discover: one wait for the bar and the list together. */
async function DiscoverContent({ params }: { params: DiscoverSearchParams }) {
  const data = await loadDiscover(params)
  return (
    <>
      <DiscoverBar data={data} />
      <DiscoverList data={data} />
    </>
  )
}

/** Personalized Discover (443): the same reads, shared by a bar and a list that show on their own. */
async function BarWhenReady({ data }: { data: Promise<DiscoverData> }) {
  return <DiscoverBar data={await data} />
}
async function ListWhenReady({ data, below }: { data: Promise<DiscoverData>; below?: boolean }) {
  return <DiscoverList data={await data} below={below} />
}

/**
 * The rows, then the full list. The list waits a moment to hear which rows go
 * above it, so it never moves, and never for the rows' cards. No rows, or an
 * answer that takes too long, and it's the list alone.
 */
async function RowsThenList({
  data,
  mapViewHref,
  list,
}: {
  data: Promise<DiscoverData>
  mapViewHref: string
  list: ListName
}) {
  const creators = list === 'All Creators'
  const rows = await decideRows(data, creators ? readCreatorRows : undefined)
  // Rows mean we already know who this is, so this costs nothing. The line is
  // about Businesses: the other tabs don't use saves or interests.
  const signUp = !creators && rows.length > 0 && !(await discoverPerson()).userId
  return (
    <>
      <DiscoverRows rows={rows} mapViewHref={mapViewHref} signUp={signUp} list={list} />
      <Suspense fallback={LIST_LOADING}>
        <ListWhenReady data={data} below={rows.length > 0} />
      </Suspense>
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

  const barLoading = (categories = true) => (
    <div className={cn('border-b border-charcoal/10 bg-white', refresh && 'max-md:hidden')}>
      <Container>
        <QuickBarSkeleton tab={tab} refresh={refresh} exact={forYou} categories={categories} />
      </Container>
    </div>
  )
  // One read for the bar and the list. Each waits for it and shows its own
  // error, so the catch only stops a failure before then from ending the process.
  const search = forYou ? loadDiscover(params) : null
  const data =
    search && goesByDate(params) ? inDateOrder(search, loadEventsInOrder(parsePage(params.page))) : search
  data?.catch(() => {})
  // Any search, filter, sort, Near Me, Cue's picks or later page is the normal results.
  const withRows = tab !== 'events' && browsingAll(params)
  const list: ListName = tab === 'creators' ? 'All Creators' : 'All Businesses'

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

      {data ? (
        <>
          {/* Who's looking. Creators and Events use the city and nothing else, so they
              get the place line alone (ticket 446). */}
          {tab === 'businesses' ? (
            <Suspense fallback={await PersonTopLoading({ bar: barLoading, browsing: withRows })}>
              <PersonTop
                browsing={withRows}
                bar={(categories) => (
                  <Suspense fallback={barLoading(categories)}>
                    <BarWhenReady data={data} />
                  </Suspense>
                )}
              />
            </Suspense>
          ) : (
            <>
              <Suspense fallback={barLoading()}>
                <BarWhenReady data={data} />
              </Suspense>
              <Suspense fallback={<PlaceBar />}>
                <DiscoverPlaceLine jump={false} />
              </Suspense>
            </>
          )}
          <Suspense
            fallback={
              <>
                <LoadingRows
                  kinds={withRows ? await guessRowKinds(tab === 'creators' ? tab : 'businesses') : []}
                  signUp={tab === 'businesses' && !(await guessPerson()).signedIn}
                  list={list}
                />
                {LIST_LOADING}
              </>
            }
          >
            {withRows ? (
              <RowsThenList data={data} mapViewHref={mapHref(params)} list={list} />
            ) : (
              <ListWhenReady data={data} />
            )}
          </Suspense>
        </>
      ) : (
        <Suspense
          fallback={
            <>
              {barLoading()}
              <Container className={refresh ? 'pt-3 pb-24 md:pt-4' : 'pt-1 pb-8 md:pt-4'}>
                <DiscoveryGrid entities={[]} total={0} isLoading refresh={refresh} />
              </Container>
            </>
          }
        >
          <DiscoverContent params={params} />
        </Suspense>
      )}
    </div>
  )
  if (!refresh) return page
  const row = <TopRowFiltersProvider>{page}</TopRowFiltersProvider>
  return forYou ? <SharedPointProvider>{row}</SharedPointProvider> : row
}
