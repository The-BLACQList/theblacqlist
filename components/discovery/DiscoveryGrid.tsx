import Link from 'next/link'
import type { ReactNode } from 'react'
import { CardGrid } from '@/components/ui/card-grid'
import { Skeleton } from '@/components/ui/skeleton'
import { EntityCard } from '@/components/entities/EntityCard'
import { DiscoverCard } from '@/components/entities/DiscoverCard'
import { JobCard } from '@/components/jobs/JobCard'
import { toJobCardData } from '@/lib/listings/jobCard'
import { CardDistanceProvider } from '@/components/entities/CardDistance'
import type { LatLng } from '@/lib/map/distance'
import type { DiscoveryEntity } from '@/types'
import { BUSINESS_LEVELS, LEVEL_META } from '@/lib/listings/levels'
import { LISTINGS_PAGE_SIZE_DEFAULT, showingCount } from '@/lib/listings/showing'
import { resultsLabel, tabCountLabel } from '@/lib/listings/quickBar'
import type { DiscoverTab } from '@/lib/listings/kind'
import { focusHref } from '@/lib/listings/viewHref'
import { TYPE } from '@/components/account/refresh/look'
import type { EventGroup } from '@/lib/discover/events'

interface DiscoveryGridProps {
  entities: DiscoveryEntity[]
  total: number
  query?: string
  isLoading?: boolean
  error?: string | null
  nextPageUrl?: string
  currentPage?: number
  /** Results per page, for "Showing X of Y". The grid pages by 24. */
  pageSize?: number
  /** Miles, when a Near You search is active. Drives its own empty state. */
  radiusMiles?: number | null
  /** True when the radius search could not run at all (see lib/listings/query.ts). */
  radiusUnavailable?: boolean
  /** True when a price / attribute / open-now filter could not run at all. */
  filtersUnavailable?: boolean
  /** Same search at a wider radius. Omitted when already at the widest. */
  widerRadiusUrl?: string
  /** Same search with the location filter dropped. */
  clearLocationUrl?: string
  /** The page with every filter dropped. The way out of filtersUnavailable. */
  clearFiltersUrl?: string
  /** True when any sidebar filter is on. Turns the empty state into "No results for these filters". */
  filtersActive?: boolean
  /** The level filter as the URL carries it (`?level=`). Drives its own empty state. */
  levels?: string[]
  /**
   * Follow-up help for a thin search (components/discovery/SearchAssist.tsx).
   * With no results it takes the place of the plain empty state; with one or
   * two it sits under the grid.
   */
  assist?: ReactNode
  /**
   * Show "About N mi from you" on each card (ticket 141). Discover and Search
   * only. The position is found in the browser, never on the server.
   */
  showDistance?: boolean
  /** The Near You point from the URL, used before the browser's location. */
  origin?: LatLng | null
  /**
   * Controls for the results line (ticket 323: the Sort menu on Discover).
   * With them the line reads "312 Results · Sort: Best Match ▾", and How
   * Ranking Works lives inside the Sort menu instead of beside the count.
   */
  controls?: ReactNode
  /**
   * The list is Cue's picks (`cue=` in the address, ticket 347): the line
   * reads "Cue's Picks · Show All", and Show All is the search without them.
   */
  cuePicksShowAllHref?: string
  /** The Discover tab, for the count's noun ("23 Upcoming" on Events). */
  tab?: DiscoverTab
  /**
   * The map showing this search (ticket 352). With it, each card that has a
   * pin gets "See on Map", which opens the map on that pin.
   */
  mapViewHref?: string
  /** Discover refresh (ticket 434): underlined links and the 12px cards. */
  refresh?: boolean
  /** Rows sit above the list (ticket 443), so no picture here is in view first. */
  below?: boolean
  /**
   * Events by date (ticket 446): a heading over the ones in their city and
   * another over the rest. A card in neither, a paid slot, goes above both.
   */
  groups?: readonly EventGroup[]
}

/** The words-only link the empty states use. Discover refresh underlines it (ticket 434). */
const plainLinkClass =
  'font-subhead text-sm text-amber hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber rounded-sm'

/** The refresh's cards before they arrive: short, with no grey photo blocks (ticket 436). */
function LoadingCards() {
  return (
    <CardGrid cols={{ base: 1, sm: 2, lg: 3, xl: 4 }} gap="md">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} aria-hidden="true" className="rounded-2xl border border-[#E7E6EB] bg-white p-4">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="mt-2 h-6 w-4/5" />
          <Skeleton className="mt-2 h-4 w-1/2" />
          <Skeleton className="mt-3 h-14 w-full" />
          <Skeleton className="mt-4 h-11 w-28 rounded-full" />
        </div>
      ))}
    </CardGrid>
  )
}

function LoadingGrid() {
  return (
    <CardGrid cols={{ base: 1, sm: 2, lg: 3, xl: 4 }} gap="md">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-xl border border-charcoal/10 overflow-hidden"
          aria-hidden="true"
        >
          <Skeleton className="w-full aspect-video" />
          <div className="p-4 flex flex-col gap-3">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-10 w-full rounded-full" />
          </div>
        </div>
      ))}
    </CardGrid>
  )
}

function EmptyState({ query }: { query?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">
        {query ? `No results for "${query}"` : 'No businesses found'}
      </p>
      <p className="font-subhead text-sm text-charcoal max-w-sm">
        {query
          ? 'Try a different search term, or clear some filters to see more results.'
          : 'Try adjusting your filters or browse all categories.'}
      </p>
    </div>
  )
}

/**
 * Zero results inside a radius is not the same emptiness as zero results from a
 * filter, and it has a cause the visitor cannot see: not every published listing
 * has coordinates, and an unmapped business is excluded from every distance
 * search by design. Saying so is the difference between "there is nothing near
 * you" and the truth, which is "there is nothing near you that we have mapped".
 */
function RadiusEmptyState({
  radiusMiles,
  widerRadiusUrl,
  clearLocationUrl,
  linkClass,
}: {
  radiusMiles: number
  widerRadiusUrl?: string
  clearLocationUrl?: string
  linkClass: string
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">
        Nothing within {radiusMiles} {radiusMiles === 1 ? 'mile' : 'miles'} of you
      </p>
      <p className="font-subhead text-sm text-charcoal max-w-md">
        Try a wider search, or browse the full directory. Some businesses have not been mapped yet,
        and those never show up in a distance search.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-4">
        {widerRadiusUrl && (
          <Link scroll={false} href={widerRadiusUrl} className={linkClass}>
            Search a Wider Area
          </Link>
        )}
        {clearLocationUrl && (
          <Link scroll={false} href={clearLocationUrl} className={linkClass}>
            Browse Every Business
          </Link>
        )}
      </div>
    </div>
  )
}

/**
 * The radius search itself could not run. Distinct from "nothing nearby" on
 * purpose: the fallback query cannot express a distance filter, so answering
 * with the whole directory under a Near You heading would be a wrong answer
 * wearing the right label.
 */
function RadiusUnavailableState({
  clearLocationUrl,
  linkClass,
}: {
  clearLocationUrl?: string
  linkClass: string
}) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">
        Distance search is unavailable right now
      </p>
      <p className="font-subhead text-sm text-charcoal max-w-md">
        We could not search by distance just now, so we are not going to guess. Try again in a
        moment, or browse without the location filter.
      </p>
      {clearLocationUrl && (
        <Link scroll={false} href={clearLocationUrl} className={`${linkClass} mt-4`}>
          Browse Every Business
        </Link>
      )}
    </div>
  )
}

/**
 * A price, amenity or open-now filter could not run. Same reasoning as
 * RadiusUnavailableState one axis over: the fallback query honors only the
 * scalar filters, so answering it would return a wider set than the chips the
 * visitor is looking at claim. Better to say the filter is down than to quietly
 * answer a different question.
 */
function FiltersUnavailableState({
  clearFiltersUrl,
  linkClass,
}: {
  clearFiltersUrl?: string
  linkClass: string
}) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">
        These filters are unavailable right now
      </p>
      <p className="font-subhead text-sm text-charcoal max-w-md">
        We could not apply the price, amenity, hours, or level filters just now, and we are not
        going to show you results that ignore them. Try again in a moment, or browse without those
        filters.
      </p>
      {clearFiltersUrl && (
        <Link scroll={false} href={clearFiltersUrl} className={`${linkClass} mt-4`}>
          Browse Every Business
        </Link>
      )}
    </div>
  )
}

/**
 * A level filter with nothing in it is a gap, not a dead end. The Collective
 * maps where the supply chain is thin, and this is the same idea on Discover:
 * say plainly that nobody is listed yet and ask the visitor to add one.
 */
function LevelEmptyState({
  nouns,
  clearFiltersUrl,
  linkClass,
}: {
  nouns: string[]
  clearFiltersUrl?: string
  linkClass: string
}) {
  const what = nouns.length > 1 ? `${nouns.slice(0, -1).join(', ')} or ${nouns.at(-1)}` : nouns[0]
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">No {what} listed yet</p>
      <p className="font-subhead text-sm text-charcoal max-w-sm">
        Know one? Add them so shoppers can find them.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-4">
        <Link href="/add-business" className={linkClass}>
          Add a Business
        </Link>
        {clearFiltersUrl && (
          <Link scroll={false} href={clearFiltersUrl} className={linkClass}>
            Browse Every Business
          </Link>
        )}
      </div>
    </div>
  )
}

/**
 * Zero results with a filter on (ticket 134). The plain empty state told the
 * visitor to "try adjusting your filters" and gave them no way to do it; this
 * one names the cause and clears every filter in one step.
 */
function FilteredEmptyState({
  clearFiltersUrl,
  linkClass,
}: {
  clearFiltersUrl: string
  linkClass: string
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">No results for these filters</p>
      <p className="font-subhead text-sm text-charcoal max-w-sm">
        Try removing a filter, or clear them all to see every business.
      </p>
      <Link scroll={false} href={clearFiltersUrl} className={`${linkClass} mt-4`}>
        Clear Filters
      </Link>
    </div>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center py-20 text-center px-4">
      <p className="font-headline text-xl text-brand-black mb-2">Something went wrong</p>
      <p className="font-subhead text-sm text-charcoal max-w-sm">{message}</p>
    </div>
  )
}

export function DiscoveryGrid({
  entities,
  total,
  query,
  isLoading = false,
  error = null,
  nextPageUrl,
  currentPage = 1,
  pageSize = LISTINGS_PAGE_SIZE_DEFAULT,
  radiusMiles = null,
  radiusUnavailable = false,
  filtersUnavailable = false,
  widerRadiusUrl,
  clearLocationUrl,
  clearFiltersUrl,
  filtersActive = false,
  levels,
  assist,
  showDistance = false,
  origin = null,
  controls,
  tab,
  cuePicksShowAllHref,
  mapViewHref,
  refresh = false,
  below = false,
  groups = [],
}: DiscoveryGridProps) {
  const linkClass = refresh ? `${plainLinkClass} underline underline-offset-2` : plainLinkClass
  if (isLoading) return refresh ? <LoadingCards /> : <LoadingGrid />
  if (error) return <ErrorState message={error} />
  // Both unavailable states come before the empty check on purpose: they also
  // arrive with zero entities, and the empty state would read as an answer.
  if (radiusUnavailable) return <RadiusUnavailableState linkClass={linkClass} clearLocationUrl={clearLocationUrl} />
  if (filtersUnavailable) return <FiltersUnavailableState linkClass={linkClass} clearFiltersUrl={clearFiltersUrl} />
  if (entities.length === 0) {
    if (radiusMiles)
      return (
        <>
          <RadiusEmptyState
            radiusMiles={radiusMiles}
            widerRadiusUrl={widerRadiusUrl}
            clearLocationUrl={clearLocationUrl}
            linkClass={linkClass}
          />
          {assist}
        </>
      )
    if (assist) return assist
    const levelNouns = BUSINESS_LEVELS.filter((l) => levels?.includes(l)).map(
      (l) => LEVEL_META[l].emptyNoun
    )
    if (levelNouns.length > 0)
      return <LevelEmptyState linkClass={linkClass} nouns={levelNouns} clearFiltersUrl={clearFiltersUrl} />
    if (filtersActive && clearFiltersUrl && !query)
      return <FilteredEmptyState linkClass={linkClass} clearFiltersUrl={clearFiltersUrl} />
    return <EmptyState query={query} />
  }

  const showing = showingCount({ entities, total, currentPage, pageSize })

  const mapHrefFor = (entity: DiscoveryEntity) =>
    mapViewHref && entity.lat != null && entity.lng != null
      ? focusHref(mapViewHref, entity.id)
      : undefined
  // The first picture in view loads first; a card with none has nothing to load.
  const firstCover = entities.slice(0, 4).findIndex((e) => e.cover_image_path)

  const cards = entities.map((entity, i) =>
    entity.entity_type === 'job' ? (
      <JobCard key={entity.id} job={toJobCardData(entity)} refresh={refresh} />
    ) : refresh ? (
      <DiscoverCard
        key={entity.id}
        entity={entity}
        isPriority={!below && i === firstCover}
        showDistance={showDistance}
        mapHref={mapHrefFor(entity)}
      />
    ) : (
      <EntityCard
        key={entity.id}
        entity={entity}
        isPriority={i === 0}
        showDistance={showDistance}
        mapHref={mapHrefFor(entity)}
      />
    )
  )
  const inGrid = (items: ReactNode) => (
    <CardGrid cols={{ base: 1, sm: 2, lg: 3, xl: 4 }} gap="md">
      {items}
    </CardGrid>
  )
  const grouped = new Set(groups.flatMap((g) => g.ids))
  const loose = cards.filter((_, i) => !grouped.has(entities[i]!.id))
  const grid =
    groups.length === 0 ? (
      inGrid(cards)
    ) : (
      <div className="space-y-6 lg:space-y-8">
        {loose.length > 0 && inGrid(loose)}
        {groups.map((g, n) => (
          <section key={g.heading} aria-labelledby={`events-group-${n}`}>
            <h2 id={`events-group-${n}`} className={`${TYPE.h2} mb-3`}>
              {g.heading}
            </h2>
            {inGrid(cards.filter((_, i) => g.ids.includes(entities[i]!.id)))}
          </section>
        ))}
      </div>
    )

  return (
    <section aria-label="Discovery results">
      {/* Result count + the single site-wide ranking disclosure.
          Persistent by design: one link, no per-card badge. The "Sponsored"
          chip on EntityCard stays reserved for the manual placement engine,
          where it means something materially different. On Discover the link
          sits inside the Sort menu that orders the list (ticket 323); every
          other page keeps it beside the count. */}
      {cuePicksShowAllHref ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 md:mb-3">
          <p className="font-subhead text-sm font-semibold text-brand-black">Cue’s Picks</p>
          <span aria-hidden="true" className="text-sm text-charcoal">
            ·
          </span>
          <Link
            href={cuePicksShowAllHref}
            className={`inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-amber underline-offset-2 ${refresh ? 'underline' : 'hover:underline'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber -my-3`}
          >
            Show All
          </Link>
        </div>
      ) : controls && refresh ? (
        <div className="mb-2 flex items-center justify-between gap-3 md:mb-3">
          <p className="font-subhead text-sm font-semibold text-brand-black">{tabCountLabel(total, tab)}</p>
          {controls}
        </div>
      ) : controls ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 md:mb-3">
          <p className="font-subhead text-sm text-charcoal">{resultsLabel(total, tab)}</p>
          <span aria-hidden="true" className="text-sm text-charcoal">
            ·
          </span>
          {controls}
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-4">
          <p className="font-subhead text-sm text-charcoal">
            {total === 1
              ? '1 result'
              : `Showing ${showing.toLocaleString()} of ${total.toLocaleString()} results`}
          </p>
          <Link
            href="/how-ranking-works"
            className={refresh ? `${linkClass} -my-3 inline-flex min-h-11 items-center` : linkClass}
          >
            How Ranking Works
          </Link>
        </div>
      )}

      {showDistance ? <CardDistanceProvider origin={origin}>{grid}</CardDistanceProvider> : grid}

      {nextPageUrl && (
        <div className="flex justify-center mt-10">
          <Link
            href={nextPageUrl}
            className={`font-body ${refresh ? 'font-semibold' : 'font-bold'} text-sm text-brand-black border border-charcoal/30 rounded-full px-8 py-2.5 min-h-[44px] inline-flex items-center hover:bg-pale-lavender transition-colors`}
          >
            Load More
          </Link>
        </div>
      )}

      {assist && <div className="mt-12">{assist}</div>}
    </section>
  )
}
