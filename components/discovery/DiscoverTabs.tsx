import Link from 'next/link'

import { cn } from '@/lib/utils'
import { DISCOVER_TABS, type DiscoverTab } from '@/lib/listings/kind'
import { tabHref } from '@/lib/listings/tabHref'
import type { DiscoverSearchParams } from '@/lib/listings/discover-params'

interface DiscoverTabsProps {
  active: DiscoverTab
  /** `/discover` or a city's `/discover/{slug}`. */
  basePath: string
  params: DiscoverSearchParams
  className?: string
}

/**
 * Businesses · Creators · Events (ticket 322). Plain links, so they work before
 * any JavaScript loads. Switching tab keeps the search words, the city and
 * Near Me, and drops the filters that belong to the tab being left.
 */
export function DiscoverTabs({ active, basePath, params, className }: DiscoverTabsProps) {
  return (
    <nav aria-label="What to discover" className={cn('border-b border-charcoal/15', className)}>
      <ul className="flex gap-6">
        {DISCOVER_TABS.map((t) => {
          const isActive = t.id === active
          return (
            <li key={t.id}>
              <Link
                href={tabHref(basePath, t.id, params)}
                aria-current={isActive ? 'page' : undefined}
                scroll={false}
                className={cn(
                  '-mb-px inline-flex min-h-10 items-center md:min-h-12 border-b-2 font-subhead text-base transition-colors',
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
