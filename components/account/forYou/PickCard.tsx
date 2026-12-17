import Image from 'next/image'
import Link from 'next/link'

import { pickByline } from '@/components/account/forYou/PickCover'
import { ImageFallback } from '@/components/media/ImageFallback'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import type { Pick } from '@/lib/account/picks'

/**
 * Ticket 386: one wide card in More Picks for You. A 3:2 photo with the reason
 * chip on it and Save in the corner, then the name and the category and city.
 * The link and the Save button are siblings, never nested.
 */
export function PickCard({ pick }: { pick: Pick }) {
  const byline = pickByline(pick)
  return (
    <article className="relative">
      <Link href={pick.href} className="group block">
        <div className="relative aspect-[3/2] overflow-hidden rounded-[6px] bg-deep-bg">
          {pick.imageSrc ? (
            <Image
              src={pick.imageSrc}
              alt=""
              fill
              sizes="(max-width: 640px) 80vw, 360px"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <ImageFallback name={pick.name} categoryName={pick.categoryName} seed={pick.listingId} size="card" />
          )}
          <span className="absolute bottom-3 left-3 max-w-[calc(100%-24px)] truncate rounded-full bg-brand-black/85 px-3 py-1 font-subhead text-xs font-semibold text-gold">
            {pick.reason}
          </span>
        </div>
        <p className="mt-3 truncate font-headline text-[20px] text-ink group-hover:underline underline-offset-2">
          {pick.name}
        </p>
        {byline && <p className="truncate font-subhead text-sm text-charcoal">{byline}</p>}
      </Link>
      <SaveIconButton listingId={pick.listingId} listingName={pick.name} />
    </article>
  )
}
