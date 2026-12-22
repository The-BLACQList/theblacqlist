'use client'

import { MapPin } from 'lucide-react'
import { Container } from '@/components/layout/container'
import { ActiveFilterChips } from '@/components/discovery/ActiveFilterChips'
import { discoverTitle } from '@/components/discovery/DiscoverBanner'
import { DiscoverTabs } from '@/components/discovery/DiscoverTabs'
import { QuickBar, QuickBarSkeleton } from '@/components/discovery/QuickBar'
import { SearchRow } from '@/components/discovery/SearchRow'
import { TopRowFilters } from '@/components/discovery/TopRowFilters'
import { MapCityPill } from '@/components/map/MapCityPill'
import type { TreeCategory } from '@/lib/categories/tree'
import type { DiscoverSearchParams } from '@/lib/listings/discover-params'
import type { FacetCounts, FacetGroupData } from '@/lib/listings/facets'
import { parseDiscoverTab, tabEntityType, tabMeta } from '@/lib/listings/kind'
import { barShown, categoryOnBar, creatorMenuSlugs } from '@/lib/listings/quickBar'
import { listHref } from '@/lib/listings/viewHref'
import type { MapPlace } from '@/lib/map/types'
import { fromSearchPage } from '@/lib/map/urlFilters'
import { cn } from '@/lib/utils'

/**
 * A phone this small (a sideways phone zoomed in) keeps the search row
 * alone, so the map is still there; tabs and filters come back with room.
 */
const NO_ROOM = '[@media(max-width:639px)_and_(max-height:359px)]:hidden'

/** What the Quick Bar needs, from GET /api/map/search. */
export interface MapFacets {
  total: number
  groups: FacetGroupData[]
  counts: FacetCounts
  categories: TreeCategory[]
  cities: { name: string; slug: string }[]
  /** Feature flags, read by the route (/map is a static page). */
  showDeals?: boolean
  showOrderWhereSold?: boolean
}

/** The facet part of a map search answer, or null before one lands. */
export function mapFacets(answer: Record<string, unknown> | null): MapFacets | null {
  if (!answer || !Array.isArray(answer.groups) || typeof answer.total !== 'number') return null
  return answer as unknown as MapFacets
}

interface MapTopBarProps {
  /** The address: the search both views share. */
  query: URLSearchParams
  /** The words in the box, ahead of the address while typing. */
  draft: string
  onType: (text: string) => void
  /** Search pressed (or Enter): searches the words and asks whether they name a place. */
  onSearch: () => void
  placeHit: MapPlace | null
  onGoToPlace: () => void
  facets: MapFacets | null
  /** Where the camera is, and moving it (ticket 438): the city pill, from `lg`. */
  citySlug: string
  onCity: (slug: string) => void
  /** Discover refresh (ticket 434), read by the page on the server. */
  refresh?: boolean
}

/**
 * The map's top bar (ticket 348, founder 2026-12-10: "my eyes get confused
 * switching to a filter system on the map page that doesn't match what I
 * just did on the discover page"). Discover's own header in the same spot:
 * the title, the search row with List | Map at its end, the tabs, the Quick
 * Bar and the chips. Only what sits under it changes between the views.
 *
 * - The words filter the pins as you type (founder 2026-12-10); Search asks
 *   whether they name a place and offers Go to.
 * - Every filter writes the address without a page load (FacetNavContext in
 *   MapExplore), so the map stays where it is.
 * - Phones keep the same white band without the category rows
 *   (founder 2026-12-10); categories stay in All Filters.
 * - A map opened from /search mirrors /search: the search row alone.
 * - With the Discover refresh (ticket 437, the founder's One Compact Row) the
 *   band is the top row alone: search, Filters, the tabs from `lg`, the
 *   switch. On phones the tabs sit at the top of Filters, with categories.
 * - The site tour lights the map under this band (`data-map-phonebar`,
 *   components/site-tour/SiteTour.tsx).
 */
export function MapTopBar({
  query,
  draft,
  onType,
  onSearch,
  placeHit,
  onGoToPlace,
  facets,
  citySlug,
  onCity,
  refresh = false,
}: MapTopBarProps) {
  const address = query.toString()
  const fromSearch = fromSearchPage(query)
  const params = Object.fromEntries(query) as DiscoverSearchParams
  const tab = parseDiscoverTab(params.tab)
  const type = params.type ?? null

  // The tabs move the address without a page load, here as in the sheet.
  const tabs = (className: string) => (
    <DiscoverTabs active={tab} basePath="/map" params={params} className={className} refresh />
  )

  const search = (
    <div className="relative min-w-0 map-tiny:sm:flex-1">
      <SearchRow
        placeholder={
          fromSearch ? 'Search businesses, categories, or cities…' : `${tabMeta(tab).searchLabel}…`
        }
        targetPath="/map"
        view="map"
        viewHref={listHref(address)}
        value={draft}
        onValueChange={onType}
        onSubmit={onSearch}
        refresh={refresh}
        filters={
          refresh && !fromSearch ? (
            <TopRowFilters
              tab={tab}
              data={facets}
              hideCityFilter
              lead={tabs('mb-4 lg:hidden')}
            />
          ) : undefined
        }
      >
        {refresh && (
          <MapCityPill id="map-city-select" citySlug={citySlug} onCity={onCity} className="hidden lg:block" />
        )}
        {refresh && !fromSearch && tabs('hidden border-b-0 px-2 lg:block')}
      </SearchRow>
      <div aria-live="polite" className="absolute inset-x-0 top-full z-30 mt-1 max-w-2xl">
        {placeHit ? (
          <button
            type="button"
            onClick={onGoToPlace}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-hairline bg-white px-3.5 text-left text-[15px] font-semibold text-ink shadow-[0_6px_20px_rgba(29,28,29,0.2)] hover:bg-off-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <MapPin className="size-4 shrink-0 text-amber" aria-hidden="true" />
            <span className="min-w-0 truncate">Go to {placeHit.label}</span>
          </button>
        ) : null}
      </div>
    </div>
  )

  if (fromSearch) {
    return (
      <div
        data-map-phonebar=""
        className="relative z-10 shrink-0 border-b border-charcoal/10 bg-white"
      >
        <Container className="py-4">
          <h1 className="sr-only">Search businesses</h1>
          {search}
        </Container>
      </div>
    )
  }

  const shown = facets
    ? barShown(tab, {
        locationTypes: params.location_type?.split(',').filter(Boolean) ?? [],
        creatorAttrSlugs: creatorMenuSlugs(facets.groups),
        type,
        categoryOnBar: categoryOnBar(facets.categories, {
          tab,
          activeSlug: params.category ?? null,
          type,
        }),
      })
    : null

  if (refresh) {
    return (
      <div
        data-map-phonebar=""
        className="relative z-10 shrink-0 border-b border-charcoal/10 bg-white"
      >
        <Container className="py-2 md:py-2.5">
          <h1 className="sr-only">{discoverTitle(tabEntityType(tab) ?? type)}</h1>
          {search}
        </Container>
        {facets && (
          // What is on, one tap from off. Phones have the number on Filters
          // and keep the height for the map.
          <Container className="empty:hidden max-lg:hidden">
            <ActiveFilterChips
              className="pb-2.5"
              hideCityFilter
              refresh
              groups={facets.groups}
              categories={facets.categories}
              cities={facets.cities}
            />
          </Container>
        )}
      </div>
    )
  }

  return (
    <div
      data-map-phonebar=""
      className="relative z-10 shrink-0 border-b border-charcoal/10 bg-white"
    >
      {/* The title and Discover's spacing from lg, where the map has its panel;
          below that the map is the phone layout and needs the height. */}
      <Container className="pt-2 lg:pt-6 map-tiny:pt-1">
        <h1 className="sr-only font-headline text-brand-black lg:not-sr-only lg:mb-4 lg:block lg:text-3xl">
          {discoverTitle(tabEntityType(tab) ?? type)}
        </h1>
        {/* A sideways phone has the height for one row: search, then the tabs. */}
        <div className="map-tiny:sm:flex map-tiny:sm:items-end map-tiny:sm:gap-6">
          {search}
          <DiscoverTabs
            active={tab}
            basePath="/map"
            params={params}
            className={cn('lg:mt-2 map-tiny:sm:shrink-0', NO_ROOM)}
            refresh={refresh}
          />
        </div>
      </Container>
      <div data-map-chips="" className={NO_ROOM}>
        <Container>
          {facets ? (
            <QuickBar
              categoriesFrom="lg"
              showDeals={facets.showDeals ?? false}
              showOrderWhereSold={facets.showOrderWhereSold ?? false}
              tab={tab}
              total={facets.total}
              refresh={refresh}
              cities={facets.cities}
              categories={facets.categories}
              groups={facets.groups}
              counts={facets.counts}
            />
          ) : (
            <QuickBarSkeleton tab={tab} categoriesFrom="lg" refresh={refresh} />
          )}
        </Container>
      </div>
      {facets && shown && (
        // The city moves the camera on the map, so it is no chip here.
        <Container className={cn('empty:hidden', NO_ROOM)}>
          <ActiveFilterChips
            className="pb-3"
            hideCityFilter
            hideKeys={shown.keys}
            hideAttrs={shown.attrs}
            refresh={refresh}
            groups={facets.groups}
            categories={facets.categories}
            cities={facets.cities}
          />
        </Container>
      )}
    </div>
  )
}
