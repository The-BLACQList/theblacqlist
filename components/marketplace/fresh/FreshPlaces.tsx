// Track 3 (founder, 2026-12-16): the top of the Fresh Near You department.
// Fresh food isn't sold online here, so the page points to Black-owned farms,
// grocers and markets from the directory, each row with See More on Discover
// and See on the Map. When none are listed yet, one card says so and opens the
// map.

import Link from 'next/link'
import { MapPin } from 'lucide-react'

import { EntityCard } from '@/components/entities/EntityCard'
import { FRESH_COPY, freshDiscoverHref, freshMapHref } from '@/lib/marketplace/freshPlaceKinds'
import type { FreshPlaceRow } from '@/lib/marketplace/freshPlaces'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function FreshPlaces({ rows }: { rows: FreshPlaceRow[] }) {
  return (
    <section aria-labelledby="fresh-heading" data-testid="fresh-places" className="mt-4 flex flex-col gap-8">
      <div className="max-w-2xl">
        <h2 id="fresh-heading" className="font-headline text-2xl text-brand-black md:text-3xl">
          {FRESH_COPY.title}
        </h2>
        <p className="mt-2 font-body text-base text-charcoal">{FRESH_COPY.body}</p>
      </div>

      {rows.length === 0 ? (
        <div
          data-testid="fresh-places-empty"
          className="flex max-w-xl flex-col items-start gap-3 rounded-2xl bg-white p-6 ring-1 ring-charcoal/10 md:p-8"
        >
          <h3 className="font-headline text-xl text-brand-black">{FRESH_COPY.emptyTitle}</h3>
          <p className="font-body text-sm text-charcoal">{FRESH_COPY.emptyBody}</p>
          <div className="mt-1 flex flex-wrap gap-3">
            <Link
              href="/map"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
            >
              <MapPin className="size-4" aria-hidden="true" />
              {FRESH_COPY.emptyMap}
            </Link>
            <Link
              href="/for-business#start"
              className={`inline-flex min-h-[44px] items-center rounded-full border border-brand-black px-5 font-subhead text-sm font-bold text-brand-black hover:bg-brand-black hover:text-white ${focusRing}`}
            >
              {FRESH_COPY.emptyList}
            </Link>
          </div>
        </div>
      ) : (
        rows.map((row) => {
          const id = `fresh-${row.category}`
          return (
            <section key={row.category} aria-labelledby={id} data-testid="fresh-row" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <h3 id={id} className="font-headline text-xl text-brand-black md:text-2xl">
                  {row.title}
                </h3>
                <div className="flex items-center gap-1">
                  <Link
                    href={freshMapHref(row.category)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 font-body text-sm font-semibold text-brand-black hover:text-amber ${focusRing}`}
                  >
                    <MapPin className="size-4 text-amber" aria-hidden="true" />
                    {FRESH_COPY.map}
                  </Link>
                  {row.total > row.entities.length && (
                    <Link
                      href={freshDiscoverHref(row.category)}
                      aria-label={`${FRESH_COPY.seeMore}: ${row.title}`}
                      className={`inline-flex min-h-[44px] items-center rounded-md px-2 font-body text-sm font-semibold text-amber hover:text-brand-black ${focusRing}`}
                    >
                      {FRESH_COPY.seeMore}
                    </Link>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {row.entities.map((e) => (
                  <EntityCard key={e.id} entity={e} />
                ))}
              </div>
            </section>
          )
        })
      )}
    </section>
  )
}
