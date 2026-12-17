import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { ImageFallback } from '@/components/media/ImageFallback'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import type { Pick } from '@/lib/account/picks'

/** "Beauty & Grooming · Atlanta" */
export function pickByline(pick: Pick): string {
  return [pick.categoryName, pick.cityName].filter(Boolean).join(' · ')
}

/**
 * Ticket 386 (My Account round 2, Direction B): Your Pick This Week, the wide
 * cover at the top of a member's My Account. One photo across the page with
 * the reason, the name and View Page over its lower edge; Save sits on the
 * photo. A pick is never a saved place (385), so Save starts empty. The link
 * and the Save button are siblings, never nested.
 */
export function PickCover({ pick }: { pick: Pick }) {
  const byline = pickByline(pick)
  return (
    <section aria-labelledby="pick-cover-heading" className="relative">
      <h2 id="pick-cover-heading" className="sr-only">
        Your Pick This Week
      </h2>
      <Link
        href={pick.href}
        className="group relative block aspect-[4/5] overflow-hidden rounded-[6px] bg-deep-bg sm:aspect-[16/9] lg:aspect-[21/9]"
      >
        {pick.imageSrc ? (
          <Image
            src={pick.imageSrc}
            alt=""
            fill
            priority
            sizes="(max-width: 960px) 100vw, 960px"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <ImageFallback
            name={pick.name}
            categoryName={pick.categoryName}
            seed={pick.listingId}
            size="hero"
            placement="aside"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-brand-black/90 via-brand-black/35 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 p-5 md:p-8">
          <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-gold" aria-hidden="true">
            Your Pick This Week
          </p>
          <p className="rounded-full bg-off-white/15 px-3 py-1 font-subhead text-xs font-semibold text-off-white backdrop-blur-sm">
            {pick.reason}
          </p>
          <p className="font-headline text-[clamp(30px,4.4vw,48px)] leading-[1.05] text-off-white text-balance group-hover:underline underline-offset-4">
            {pick.name}
          </p>
          {byline && <p className="font-subhead text-sm text-ink-soft">{byline}</p>}
          <span className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-[3px] bg-gold px-5 font-subhead text-[15px] font-semibold text-brand-black group-hover:bg-light-gold">
            View Page
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </div>
      </Link>
      <SaveIconButton listingId={pick.listingId} listingName={pick.name} className="top-3 right-3 md:top-4 md:right-4" />
    </section>
  )
}
