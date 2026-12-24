import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import type { EndBand as EndBandCopy } from '@/lib/editorial/blocks'
import { SCREEN_SIZE } from '@/lib/editorial/photos'

const SEARCH = '/images/editorial/screen-discover-search.webp'

/** What a guide without its own `:::end` closes with. */
export const DEFAULT_END: EndBandCopy = {
  heading: 'See Who’s on The BLACQList',
  label: 'Explore Businesses',
  href: '/discover',
}

/**
 * The dark band that ends every guide (ticket 477): one gold button, which kit
 * rules allow only on Ground, and a picture of the Discover search. The picture
 * opens Discover too, but the button stays the one link for keyboards and
 * screen readers.
 */
export function EndBand({
  end = DEFAULT_END,
  back,
}: {
  end?: EndBandCopy
  back?: { href: string; label: string }
}) {
  const [width, height] = SCREEN_SIZE[SEARCH] ?? [1060, 370]
  return (
    <section className="bg-ground px-5 pb-11 pt-10 lg:py-[72px]" data-testid="guide-end">
      <div className="mx-auto grid max-w-[1040px] gap-5 md:grid-cols-2 md:items-center md:gap-x-10 md:gap-y-6 lg:grid-cols-[minmax(0,1fr)_520px] lg:gap-x-12">
        <div className="flex flex-col items-start gap-5 lg:gap-6">
          <p className="font-headline text-[32px] font-medium leading-[1.1] tracking-[.02em] text-white lg:text-[44px] lg:leading-[1.1]">
            {/* Keeps the brand name on one line. */}
            {end.heading.replace(/The (?=BLACQ)/g, 'The\u00a0')}
          </p>
          <Link
            href={end.href}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-gold px-5 text-center font-body text-base font-semibold text-ground transition-colors hover:bg-light-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-ground md:w-auto lg:px-7 lg:text-[17px]"
          >
            {end.label}
            <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
        <Link
          href="/discover"
          tabIndex={-1}
          aria-hidden="true"
          className="block rounded-[14px] bg-white px-3 py-2.5 md:row-span-2 lg:rounded-2xl lg:px-4 lg:py-3.5"
        >
          <Image
            src={SEARCH}
            alt=""
            width={width}
            height={height}
            sizes="(min-width: 1024px) 488px, (min-width: 768px) 50vw, 100vw"
            className="h-auto w-full"
          />
        </Link>
        <div className="flex flex-col items-start gap-1">
          <p className="font-body text-base leading-[1.6] text-ink-soft">
            The BLACQList
            <br />
            <span className="font-semibold text-white">Find and Be Found.</span>
          </p>
          {back && (
            <Link
              href={back.href}
              className="inline-flex min-h-[44px] items-center font-body text-base text-ink-soft underline underline-offset-4 transition-colors hover:text-white"
            >
              {back.label}
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
