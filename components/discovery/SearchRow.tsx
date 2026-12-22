'use client'

import { SearchBar } from '@/components/discovery/SearchBar'
import { ViewPill } from '@/components/discovery/ViewPill'
import { ViewSwitch, type View } from '@/components/discovery/ViewSwitch'

interface SearchRowProps extends React.ComponentProps<typeof SearchBar> {
  /** The view this page is. */
  view: View
  /** The same search in the other view (lib/listings/viewHref.ts). */
  viewHref?: string
}

/**
 * The search box with List | Map at the right end of its row (ticket 348,
 * founder 2026-12-10). Discover, a city page, /search and the map all use
 * it, so the switch sits in the same spot in both views and the eye never
 * goes looking for it. Phones get the pill instead; on the map it rides on
 * the card sheet, so the map places its own.
 */
export function SearchRow({ view, viewHref, ...bar }: SearchRowProps) {
  return (
    <div className="flex items-center gap-3">
      <SearchBar {...bar} />
      {viewHref && <ViewSwitch current={view} href={viewHref} className="ml-auto shrink-0" refresh={bar.refresh} />}
      {viewHref && view === 'list' && <ViewPill to="map" href={viewHref} refresh={bar.refresh} />}
    </div>
  )
}
