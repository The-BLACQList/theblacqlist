'use client'

import Link from 'next/link'
import { useContext } from 'react'

import { FacetNavContext } from '@/components/discovery/useFacetParams'
import { cn } from '@/lib/utils'
import { DISCOVER_TABS, type DiscoverTab } from '@/lib/listings/kind'
import { tabHref } from '@/lib/listings/tabHref'
import type { DiscoverSearchParams } from '@/lib/listings/discover-params'

interface DiscoverTabsProps {
  active: DiscoverTab
  /** `/discover`, a city's `/discover/{slug}`, or `/map` (ticket 348). */
  basePath: string
  params: DiscoverSearchParams
  className?: string
  /** Discover refresh (ticket 434): 44px tabs on phones. */
  refresh?: boolean
}

/**
 * Businesses · Creators · Events (ticket 322). Plain links, so they work before
 * any JavaScript loads. Switching tab keeps the search words, the city and
 * Near Me, and drops the filters that belong to the tab being left.
 *
 * On the map (ticket 348) the same tabs move the address without a page load,
 * through FacetNavContext, so the map stays where it is.
 */
export function DiscoverTabs({ active, basePath, params, className, refresh = false }: DiscoverTabsProps) {
  const navigate = useContext(FacetNavContext)
  return (
    <nav aria-label="What to discover" className={cn('border-b border-charcoal/15', className)}>
      <ul className="flex gap-6">
        {DISCOVER_TABS.map((t) => {
          const isActive = t.id === active
          const href = tabHref(basePath, t.id, params)
          return (
            <li key={t.id}>
              <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                scroll={false}
                onClick={
                  navigate
                    ? (event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
                        event.preventDefault()
                        if (!isActive) navigate(href)
                      }
                    : undefined
                }
                className={cn(
                  '-mb-px inline-flex',
                  refresh ? 'min-h-11' : 'min-h-10',
                  'items-center md:min-h-12 border-b-2 font-subhead text-base transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
                  isActive
                    ? 'border-brand-black font-semibold text-brand-black'
                    : 'border-transparent text-charcoal hover:text-brand-black'
                )}
              >
                {t.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
