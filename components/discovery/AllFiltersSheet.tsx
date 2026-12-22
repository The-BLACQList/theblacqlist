'use client'

import { useState, useSyncExternalStore } from 'react'
import { SlidersHorizontal } from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { FacetSidebar, type FacetSidebarProps } from '@/components/discovery/FacetSidebar'
import {
  useFacetParams,
  FACET_KEYS,
  LOCATION_KEYS,
  clearEntries,
} from '@/components/discovery/useFacetParams'
import { parseLocationFromQuery } from '@/lib/listings/location-params'
import { allFiltersCount, resultsLabel } from '@/lib/listings/quickBar'

const DESKTOP = '(min-width: 768px)'

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

/** md and up. False on the server, which is fine: the sheet only opens in the browser. */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP).matches,
    () => false
  )
}

interface AllFiltersSheetProps extends FacetSidebarProps {
  /** Results for the current URL, from the server. The footer button says it. */
  total: number
  /** Discover refresh (ticket 437): the button in the top row, "Filters". */
  row?: boolean
  /** The top row is up before the search answers: the sheet says so. */
  pending?: boolean
  /** Above the filters: the phone map's Businesses, Creators and Events. */
  lead?: React.ReactNode
}

/**
 * All Filters (ticket 323): every filter in one place. A bottom sheet on
 * phones, a panel from the right on desktop. Picks apply as they are made
 * (the URL is the state, useFacetParams), so the count on "Show N Results"
 * follows each pick; the button only closes the sheet.
 *
 * The button stays pinned at the left of the Quick Bar and carries the number
 * of filters set, Near Me counted once.
 *
 * In the top row (ticket 437) it is an icon on phones, and a city on its own
 * is a place, not a filter: it neither lights the button nor counts.
 */
export function AllFiltersSheet({ total, row = false, pending = false, lead, ...filters }: AllFiltersSheetProps) {
  const [open, setOpen] = useState(false)
  const isDesktop = useIsDesktop()
  const { searchParams, setParams } = useFacetParams()

  const hasLocation = parseLocationFromQuery((key) => searchParams.get(key)) !== null
  const count = allFiltersCount((k) => searchParams.get(k), {
    hasLocation,
    hideCity: row || filters.hideCityFilter,
  })

  const clearableKeys = [
    ...(row || filters.hideCityFilter ? FACET_KEYS.filter((k) => k !== 'city') : FACET_KEYS),
    ...LOCATION_KEYS,
  ]

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {row ? (
          <button
            type="button"
            data-top-filters=""
            className={cn(
              'relative inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border font-subhead text-sm font-semibold transition-colors max-md:w-11 md:px-4',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
              count > 0
                ? 'border-brand-black bg-brand-black text-white'
                : 'border-[#85838A] bg-white text-brand-black hover:border-brand-black'
            )}
          >
            <SlidersHorizontal className="size-[18px]" aria-hidden="true" />
            <span className="max-md:sr-only">Filters</span>
            {count > 0 && (
              <span className="tabular-nums max-md:absolute max-md:-right-1 max-md:-top-1 max-md:grid max-md:h-5 max-md:min-w-5 max-md:place-items-center max-md:rounded-full max-md:border max-md:border-brand-black max-md:bg-white max-md:px-1 max-md:text-xs max-md:leading-none max-md:text-brand-black">
                <span className="max-md:hidden">(</span>
                {count}
                <span className="max-md:hidden">)</span>
                <span className="sr-only"> Set</span>
              </span>
            )}
          </button>
        ) : (
        <button
          type="button"
          className={cn(
            'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 font-subhead text-sm font-semibold transition-colors',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
            count > 0
              ? 'border-brand-black bg-brand-black text-white'
              : 'border-charcoal/30 bg-white text-brand-black hover:border-brand-black'
          )}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          All Filters
          {count > 0 && <span className="tabular-nums">({count})</span>}
        </button>
        )}
      </SheetTrigger>
      <SheetContent
        side={isDesktop ? 'right' : 'bottom'}
        className={cn(
          'flex flex-col gap-0 bg-white p-0',
          isDesktop ? 'w-[420px] sm:max-w-[420px]' : 'max-h-[88dvh] rounded-t-2xl',
          // The sheet's own Close is a bare 16px X. Its only direct button (ticket 434).
          filters.refresh &&
            '[&>button]:right-2 [&>button]:top-2 [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100'
        )}
      >
        <SheetHeader className="border-b border-charcoal/10 px-5 pt-5 pb-3 text-left">
          <SheetTitle className="font-headline text-xl text-brand-black">{row ? 'Filters' : 'All Filters'}</SheetTitle>
          <SheetDescription className="sr-only">
            Narrow the results. Each pick applies as you make it.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {lead}
          {pending ? (
            <p role="status" className="py-6 font-subhead text-sm text-charcoal">
              Loading Filters…
            </p>
          ) : (
            <FacetSidebar {...filters} />
          )}
        </div>
        <div className="flex items-center gap-3 border-t border-charcoal/10 bg-white px-5 py-3">
          {count > 0 && (
            <button
              type="button"
              onClick={() => setParams(clearEntries(clearableKeys, searchParams.get('sort')))}
              className="min-h-11 px-2 font-subhead text-sm font-semibold text-brand-black underline underline-offset-2"
            >
              Clear All
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className={cn(
              'ml-auto inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-brand-black px-6 font-subhead text-sm',
              filters.refresh ? 'font-semibold' : 'font-bold',
              'text-white transition-colors hover:bg-charcoal'
            )}
          >
            {pending ? 'Show Results' : <>Show {resultsLabel(total)}</>}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
