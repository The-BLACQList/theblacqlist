// Ticket 215: the dark featured band under the list card (R7-1 B). It holds
// the page's h1. The board's photo slot is left out until there's a real
// photo to put in it; no stock or AI scene stands in.

import Link from 'next/link'

import { departmentHref } from '@/lib/marketplace/shopItem'

import { FEATURED_BAND } from './copy'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function FeaturedBand() {
  return (
    <section
      aria-labelledby="shop-band-heading"
      data-testid="shop-featured-band"
      className="rounded-2xl bg-brand-black px-5 py-8 sm:px-8 md:px-10 md:py-10"
    >
      <p className="font-subhead text-xs font-semibold uppercase tracking-widest text-gold">{FEATURED_BAND.eyebrow}</p>
      <h1
        id="shop-band-heading"
        className="mt-3 max-w-2xl font-headline text-3xl leading-tight text-white md:text-5xl [text-wrap:balance]"
      >
        {FEATURED_BAND.title}
      </h1>
      <p className="mt-3 max-w-xl font-body text-base text-white/70">{FEATURED_BAND.body}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          href={departmentHref('grocery_pantry')}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-full bg-gold px-6 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold ${focusRing}`}
        >
          {FEATURED_BAND.primary}
        </Link>
        <Link
          href="/marketplace/products"
          className={`inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/30 px-6 font-subhead text-sm font-bold text-white hover:bg-white/10 ${focusRing}`}
        >
          {FEATURED_BAND.secondary}
        </Link>
      </div>
    </section>
  )
}
