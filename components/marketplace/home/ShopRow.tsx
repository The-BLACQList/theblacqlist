// Ticket 215: a full-width Shop row with its title and See More. Five across on
// a computer, four on a tablet, two on a phone; the fifth card waits for the
// computer width so no row ends with a lone card. An empty row isn't drawn.

import Link from 'next/link'
import type { ReactNode } from 'react'

export function ShopRow({
  id,
  title,
  note,
  moreHref,
  moreLabel = 'See More',
  count,
  children,
  columns = 'items',
}: {
  id: string
  title: string
  note?: string
  /** Leave out for a row with nowhere further to go. */
  moreHref?: string
  moreLabel?: string
  count: number
  children: ReactNode
  columns?: 'items' | 'shops'
}) {
  if (count === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id} className="font-headline text-xl text-brand-black md:text-2xl">
            {title}
          </h2>
          {note && <p className="mt-1 font-body text-sm text-charcoal-soft">{note}</p>}
        </div>
        {moreHref && (
          <Link
            href={moreHref}
            aria-label={`${moreLabel}: ${title}`}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-md px-1 font-body text-sm font-semibold text-amber hover:text-brand-black focus-visible:outline-2 focus-visible:outline-amber"
          >
            {moreLabel}
          </Link>
        )}
      </div>
      <div
        className={
          columns === 'shops'
            ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
            : 'grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 lg:grid-cols-5 [&>*:nth-child(n+5)]:hidden lg:[&>*:nth-child(5)]:flex'
        }
      >
        {children}
      </div>
    </section>
  )
}
