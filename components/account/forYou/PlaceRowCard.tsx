import Image from 'next/image'
import Link from 'next/link'

import { ImageFallback } from '@/components/media/ImageFallback'
import { SaveIconButton } from '@/components/ui/save-icon-button'

export interface PlaceRowItem {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  categoryName: string | null
  cityName: string | null
}

/**
 * Ticket 389: one place in a swipe row (Pick Up Where You Left Off, Because
 * You Looked at). A 3:2 photo, the name, the category and city, and the
 * bookmark Save beside the link, never inside it.
 */
export function PlaceRowCard({ place, sizes }: { place: PlaceRowItem; sizes: string }) {
  const byline = [place.categoryName, place.cityName].filter(Boolean).join(' · ')
  return (
    <article className="relative">
      <Link href={place.href} className="group block">
        <div className="relative aspect-[3/2] overflow-hidden rounded-[6px] bg-deep-bg">
          {place.imageSrc ? (
            <Image src={place.imageSrc} alt="" fill sizes={sizes} className="object-cover" />
          ) : (
            <ImageFallback name={place.name} categoryName={place.categoryName} seed={place.listingId} size="card" />
          )}
        </div>
        <p className="mt-3 truncate font-headline text-[18px] text-ink group-hover:underline underline-offset-2">
          {place.name}
        </p>
        {byline && <p className="truncate font-subhead text-sm text-charcoal">{byline}</p>}
      </Link>
      <SaveIconButton listingId={place.listingId} listingName={place.name} />
    </article>
  )
}
