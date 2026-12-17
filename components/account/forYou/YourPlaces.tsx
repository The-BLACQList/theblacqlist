import Image from 'next/image'
import Link from 'next/link'
import { Bookmark } from 'lucide-react'

import { CardCarousel } from '@/components/home/CardCarousel'
import { ImageFallback } from '@/components/media/ImageFallback'
import type { YourPlace, YourPlaces as YourPlacesData } from '@/lib/account/yourPlaces'

/**
 * Ticket 388 (My Account round 2): Your Places, Updated. The member's saved
 * places as a swipe row; a place with news since their last visit leads with
 * a gold label (New Post, New Deal, New Event) and the news under its name,
 * and the card goes to the news. With nothing saved, Start Your List.
 * Replaces Since You Last Came and Recently Saved on the For You page.
 */
export function YourPlaces({ data, savedCount }: { data: YourPlacesData; savedCount: number }) {
  if (data.places.length === 0) return <StartYourList />
  const note =
    data.updated > 0
      ? [`${data.updated} ${data.updated === 1 ? 'place has' : 'places have'} news`, data.label].filter(Boolean).join(' · ')
      : 'No news since you last came. It shows up here first.'
  return (
    <section aria-labelledby="your-places-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="your-places-heading" className="font-headline text-[28px] leading-tight text-ink">
            Your Places, Updated
          </h2>
          <p className="mt-1 font-subhead text-sm text-charcoal">{note}</p>
        </div>
        <Link
          href="/account/saved"
          className="inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-amber underline underline-offset-2 hover:text-brand-black"
        >
          All Saved{savedCount > 0 ? ` (${savedCount})` : ''}
        </Link>
      </div>
      <CardCarousel ariaLabel="Your Places, Updated" itemClassName="w-[64vw] max-w-[280px] sm:w-[250px]">
        {data.places.map((p) => (
          <PlaceCard key={p.listingId} place={p} />
        ))}
      </CardCarousel>
    </section>
  )
}

function PlaceCard({ place }: { place: YourPlace }) {
  const byline = [place.categoryName, place.cityName].filter(Boolean).join(' · ')
  return (
    <Link href={place.news?.href ?? place.href} className="group block">
      <div className="relative aspect-[3/2] overflow-hidden rounded-[6px] bg-deep-bg">
        {place.imageSrc ? (
          <Image src={place.imageSrc} alt="" fill sizes="(max-width: 640px) 64vw, 250px" className="object-cover" />
        ) : (
          <ImageFallback name={place.name} categoryName={place.categoryName} seed={place.listingId} size="card" />
        )}
        {place.news && (
          <span className="absolute left-3 top-3 rounded-full bg-gold px-3 py-1 font-subhead text-xs font-bold text-brand-black">
            {place.news.label}
          </span>
        )}
      </div>
      <p className="mt-3 truncate font-headline text-[19px] text-ink group-hover:underline underline-offset-2">
        {place.name}
      </p>
      {place.news ? (
        <p className="truncate font-subhead text-sm font-semibold text-amber">{place.news.title}</p>
      ) : (
        byline && <p className="truncate font-subhead text-sm text-charcoal">{byline}</p>
      )}
    </Link>
  )
}

function StartYourList() {
  return (
    <section
      aria-labelledby="start-list-heading"
      className="flex flex-wrap items-center gap-5 rounded-[6px] bg-deep-bg px-5 py-7 md:px-9"
    >
      <Bookmark className="size-8 shrink-0 text-gold" aria-hidden="true" />
      <div className="min-w-0 flex-[1_1_280px]">
        <h2 id="start-list-heading" className="font-headline text-[26px] leading-tight text-off-white">
          Start Your List
        </h2>
        <p className="mt-1 font-body text-base text-ink-soft">
          Save places you want to try. Their posts, deals and events show up here.
        </p>
      </div>
      <Link
        href="/discover"
        className="inline-flex min-h-[46px] w-full items-center justify-center rounded-[3px] bg-gold px-[22px] font-subhead text-[15px] font-semibold text-brand-black hover:bg-light-gold sm:w-auto"
      >
        Discover Businesses
      </Link>
    </section>
  )
}
