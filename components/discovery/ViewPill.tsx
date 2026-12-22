'use client'

import Link from 'next/link'
import { List, Map as MapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useViewPicks, withCuePicks } from '@/lib/assistant/viewPicks'

interface ViewPillProps {
  /** The view the pill goes to. */
  to: 'list' | 'map'
  /** The same search in that view (lib/listings/viewHref.ts). */
  href: string
  /** Discover refresh (ticket 434): the label at weight 600. */
  refresh?: boolean
}

/**
 * The phone's List | Map switch (ticket 347, founder 2026-12-10): a dark pill
 * floating at the bottom centre, "Map" on the lists and "List" on the map.
 *
 * - On the lists it shares the bottom row with Report (left) and Ask Cue
 *   (right). Under 400px it steps a little left, into the middle of the gap
 *   between them, and under 360px it shows its icon alone.
 * - On the map it rides on the card sheet beside Ask Cue
 *   (`.lift-over-map-sheet` in app/globals.css).
 * - From `md` up both views show ViewSwitch at the end of the search row
 *   (ticket 348), so the pill steps aside there.
 */
export function ViewPill({ to, href, refresh = false }: ViewPillProps) {
  const picks = useViewPicks()
  const onMap = to === 'list'
  const Icon = onMap ? List : MapIcon
  const label = onMap ? 'List' : 'Map'
  return (
    <Link
      href={onMap ? href : withCuePicks(href, picks)}
      data-view-pill=""
      aria-label={onMap ? 'List View' : 'Map View'}
      className={cn(
        'fixed bottom-4 left-1/2 z-40 inline-flex min-h-11 min-w-11 -translate-x-1/2 items-center justify-center gap-1.5 rounded-full bg-brand-black px-4 font-subhead text-sm',
        refresh ? 'font-semibold' : 'font-bold',
        'text-white shadow-lg shadow-brand-black/30 hover:bg-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-black focus-visible:ring-4 focus-visible:ring-white max-[25rem]:-translate-x-[calc(50%+0.625rem)] max-[22.5rem]:px-3',
        'md:hidden',
        onMap && 'lift-over-map-sheet'
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span aria-hidden="true" className="max-[22.5rem]:hidden">
        {label}
      </span>
    </Link>
  )
}
