// Track 3 (C base, founder 2026-12-15): Shop Near You on Shop Home. Pick Your
// Stores opens the My Stores sheet (ticket 214) and Open the Map goes to /map.
// The country picture is the homepage's, an illustration with no data in it.

import Link from 'next/link'
import { MapPinned } from 'lucide-react'

import { UsDotMap } from '@/components/home/HomeMapBand'

import { NEAR_YOU } from './copy'
import { PickStoresButton } from './PickStoresButton'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function ShopNearYou() {
  return (
    <section
      aria-labelledby="shop-near-you-heading"
      data-testid="shop-near-you"
      className="grid items-center gap-6 overflow-hidden rounded-2xl bg-white px-5 py-7 ring-1 ring-charcoal/10 sm:px-8 md:grid-cols-12 md:gap-8 md:py-9"
    >
      <div className="md:col-span-5">
        <p className="font-subhead text-xs font-bold uppercase tracking-[0.12em] text-amber">{NEAR_YOU.eyebrow}</p>
        <h2 id="shop-near-you-heading" className="mt-1.5 font-headline text-2xl leading-tight text-brand-black md:text-3xl [text-wrap:balance]">
          {NEAR_YOU.title}
        </h2>
        <p className="mt-3 max-w-[46ch] font-body text-[15px] text-charcoal">{NEAR_YOU.body}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <PickStoresButton
            label={NEAR_YOU.stores}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
          />
          <Link
            href="/map"
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-brand-black px-6 font-subhead text-sm font-bold text-brand-black hover:bg-brand-black hover:text-white ${focusRing}`}
          >
            <MapPinned className="size-4 shrink-0" aria-hidden="true" />
            {NEAR_YOU.map}
          </Link>
        </div>
      </div>
      <Link href="/map" tabIndex={-1} aria-hidden="true" className="-mx-2 block md:col-span-7 md:mx-0">
        <UsDotMap className="h-auto w-full" />
      </Link>
    </section>
  )
}
