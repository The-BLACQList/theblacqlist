'use client'

import { SearchBar } from '@/components/discovery/SearchBar'
import { ViewPill } from '@/components/discovery/ViewPill'
import { ViewSwitch, type View } from '@/components/discovery/ViewSwitch'
import { cn } from '@/lib/utils'

interface SearchRowProps extends React.ComponentProps<typeof SearchBar> {
  /** The view this page is. */
  view: View
  /** The same search in the other view (lib/listings/viewHref.ts). */
  viewHref?: string
  /** Discover refresh (ticket 437): the Filters button, right after search. */
  filters?: React.ReactNode
  /** Then what else the row holds on a computer: the map's tabs. */
  children?: React.ReactNode
}

/**
 * The search box with List | Map at the right end of its row (ticket 348,
 * founder 2026-12-10). Discover, a city page, /search and the map all use
 * it, so the switch sits in the same spot in both views and the eye never
 * goes looking for it. Phones get the pill instead; on the map it rides on
 * the card sheet, so the map places its own.
 *
 * With the Discover refresh (ticket 437) the row holds everything at every
 * width, in the order the eye and Tab read it: search, Filters, the switch.
 */
export function SearchRow({ view, viewHref, filters, children, ...bar }: SearchRowProps) {
  if (bar.refresh) {
    return (
      <div data-top-row="" className="flex h-11 items-center gap-2 md:gap-3">
        <div className={cn('min-w-0 flex-1', filters ? 'md:max-w-[380px]' : 'md:max-w-2xl')}>
          <SearchBar {...bar} row />
        </div>
        {filters}
        {children}
        {viewHref && <ViewSwitch current={view} href={viewHref} className="ml-auto shrink-0" refresh />}
      </div>
    )
  }
  return (
    <div className="flex items-center gap-3">
      <SearchBar {...bar} />
      {viewHref && <ViewSwitch current={view} href={viewHref} className="ml-auto shrink-0" refresh={bar.refresh} />}
      {viewHref && view === 'list' && <ViewPill to="map" href={viewHref} refresh={bar.refresh} />}
    </div>
  )
}
