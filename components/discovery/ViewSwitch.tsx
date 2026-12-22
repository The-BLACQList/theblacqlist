'use client'

import Link from 'next/link'
import { List, Map as MapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useViewPicks, withCuePicks } from '@/lib/assistant/viewPicks'

export type View = 'list' | 'map'

interface ViewSwitchProps {
  /** The view this page is. */
  current: View
  /** The same search in the other view (lib/listings/viewHref.ts). */
  href: string
  className?: string
  /** Discover refresh (ticket 434): each side is 44px to tap; the look stays. */
  refresh?: boolean
}

/**
 * List | Map (ticket 347, founder 2026-12-10: "a Map View visible on the
 * Discover page to easily switch back and forth"). One search, two views: the
 * link carries the whole search, and Cue's picks on its search page.
 * Computers and tablets; phones get ViewPill.
 */
export function ViewSwitch({ current, href, className, refresh = false }: ViewSwitchProps) {
  const picks = useViewPicks()
  const other = current === 'list' ? withCuePicks(href, picks) : href
  const item =
    'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 font-subhead text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none'
  const views = [
    { view: 'list' as const, label: 'List', Icon: List },
    { view: 'map' as const, label: 'Map', Icon: MapIcon },
  ]
  return (
    <nav
      aria-label="View"
      data-view-switch=""
      className={cn(
        'hidden items-center gap-0.5 rounded-full border border-charcoal/15 bg-white p-0.5 md:inline-flex',
        className
      )}
    >
      {views.map(({ view, label, Icon }) =>
        view === current ? (
          <span key={view} aria-current="page" className={cn(item, 'bg-brand-black text-white')}>
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </span>
        ) : (
          <Link
            key={view}
            href={other}
            className={cn(
              item,
              refresh && "relative after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
              'text-charcoal hover:bg-pale-lavender hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Link>
        )
      )}
    </nav>
  )
}
