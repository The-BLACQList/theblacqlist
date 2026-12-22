'use client'

import Link from 'next/link'
import { List, Map as MapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useViewPicks, withCuePicks } from '@/lib/assistant/viewPicks'

export type View = 'list' | 'map'

const VIEWS = [
  { view: 'list' as const, label: 'List', Icon: List },
  { view: 'map' as const, label: 'Map', Icon: MapIcon },
]

interface ViewSwitchProps {
  /** The view this page is. */
  current: View
  /** The same search in the other view (lib/listings/viewHref.ts). */
  href: string
  className?: string
  /** Discover refresh (ticket 437): on phones too, as icons; 44px to tap. */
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
  if (refresh) return <RowSwitch current={current} href={other} className={className} />
  const item =
    'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 font-subhead text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none'
  return (
    <nav
      aria-label="View"
      data-view-switch=""
      className={cn(
        'hidden items-center gap-0.5 rounded-full border border-charcoal/15 bg-white p-0.5 md:inline-flex',
        className
      )}
    >
      {VIEWS.map(({ view, label, Icon }) =>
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

/**
 * The switch at the end of the top row at every width (ticket 437): icons on
 * phones, with their names spoken, and icon and word from `md`. It takes the
 * place of the floating Map and List pills.
 */
function RowSwitch({ current, href, className }: Pick<ViewSwitchProps, 'current' | 'href' | 'className'>) {
  const item =
    'inline-flex h-full items-center justify-center gap-1.5 rounded-full font-subhead text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none max-md:w-11 md:px-3.5'
  return (
    <nav
      aria-label="View"
      data-view-switch=""
      className={cn(
        'inline-flex h-11 items-stretch rounded-full border border-[#85838A] bg-white p-0.5',
        className
      )}
    >
      {VIEWS.map(({ view, label, Icon }) => {
        const inside = (
          <>
            <Icon className="size-[18px] md:size-4" aria-hidden="true" />
            <span className="max-md:sr-only">{label}</span>
          </>
        )
        return view === current ? (
          <span key={view} aria-current="page" className={cn(item, 'bg-brand-black text-white')}>
            {inside}
          </span>
        ) : (
          <Link
            key={view}
            href={href}
            className={cn(
              item,
              "relative after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
              'text-charcoal hover:bg-pale-lavender hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
            )}
          >
            {inside}
          </Link>
        )
      })}
    </nav>
  )
}
