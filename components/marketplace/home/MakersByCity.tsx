// Track 3 (C base, founder 2026-12-15): Makers by City on Shop Home. One large
// card per city, the cities with the most makers first, each opening All
// Products for that city. While there are fewer than three cities, a card
// invites makers elsewhere to list, so the row never looks empty.

import Link from 'next/link'
import { ArrowRight, MapPin } from 'lucide-react'

import { cityProductsHref, makersLabel, type MakerCity } from '@/lib/marketplace/makersByCity'

import { MAKERS_ROW } from './copy'

export const INVITE_BELOW = 3

export function MakersByCity({ cities }: { cities: MakerCity[] }) {
  if (cities.length === 0) return null
  return (
    <section aria-labelledby="shop-makers-heading" data-testid="shop-makers" className="flex flex-col gap-4">
      <div>
        <h2 id="shop-makers-heading" className="font-headline text-xl text-brand-black md:text-2xl">
          {MAKERS_ROW.title}
        </h2>
        <p className="mt-1 font-body text-sm text-charcoal-soft">{MAKERS_ROW.note}</p>
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map((c) => (
          <li key={c.city}>
            <Link
              href={cityProductsHref(c.city)}
              data-testid="maker-city"
              className="group flex h-full min-h-40 flex-col justify-between gap-6 rounded-2xl bg-brand-black p-6 text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber motion-reduce:transition-none"
            >
              <span className="flex items-center gap-1.5 font-body text-sm font-semibold text-gold">
                <MapPin className="size-4" aria-hidden="true" />
                {makersLabel(c.makers)}
              </span>
              <span>
                <span className="block font-headline text-3xl leading-tight md:text-4xl">{c.city}</span>
                <span className="mt-1 block truncate font-body text-sm text-white/65">{c.names.join(', ')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-body text-sm font-semibold text-white group-hover:text-gold">
                Shop {c.city}
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
        {cities.length < INVITE_BELOW && (
          <li>
            <Link
              href="/for-business#start"
              data-testid="maker-city-invite"
              className="flex h-full min-h-40 flex-col justify-between gap-6 rounded-2xl border-2 border-dashed border-charcoal/20 bg-white p-6 hover:border-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <span>
                <span className="block font-headline text-2xl leading-tight text-brand-black">{MAKERS_ROW.invite}</span>
                <span className="mt-1 block font-body text-sm text-charcoal-soft">{MAKERS_ROW.inviteBody}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-body text-sm font-semibold text-amber">
                {MAKERS_ROW.inviteCta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  )
}
