import Image from 'next/image'
import Link from 'next/link'

import { FOCUS_RING, TILE_RADIUS } from '@/components/account/refresh/look'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import type { Pick } from '@/lib/account/picks'
import { findFact } from '@/lib/account/refresh/member'

/**
 * Ticket 409 (round 3, members C): More Finds. Picks 2–5 as four cards, each
 * with its reason and one fact. Headed with the next Thursday (G0), and the
 * list ends. A find with no photo (or whose photo already showed, R06) is set
 * in type, never a grey icon tile (E3).
 */
export function MoreFinds({ picks, dropLine }: { picks: Pick[]; dropLine: string }) {
  if (picks.length === 0) return null
  return (
    <section aria-labelledby="more-finds" className="grid gap-4" data-testid="more-finds">
      <SectionHeading id="more-finds" title="More Finds" sub={dropLine} action={{ href: '/account/recommended', label: 'See More' }} />
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {picks.map((p) => (
          <li key={p.listingId}>
            <FindCard pick={p} />
          </li>
        ))}
      </ul>
      <p className="font-subhead text-sm text-charcoal" data-testid="more-finds-end">
        That&apos;s everything new this week.
      </p>
    </section>
  )
}

function FindCard({ pick }: { pick: Pick }) {
  const fact = findFact(pick)
  if (!pick.imageSrc) {
    return (
      <article className={`relative grid h-full content-start gap-1.5 border border-[#E7E6EB] bg-white p-4 pr-14 ${TILE_RADIUS}`} data-type-led="true">
        <p className="font-headline text-[18px] font-light leading-snug text-ink">{pick.reason}</p>
        <h3 className="font-headline text-[18px] leading-tight text-ink">
          <Link href={pick.href} className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${FOCUS_RING}`}>
            {pick.name}
          </Link>
        </h3>
        {fact && <p className="font-subhead text-sm text-charcoal">{fact}</p>}
        <SaveIconButton listingId={pick.listingId} listingName={pick.name} className="top-3 right-3" />
      </article>
    )
  }
  return (
    <article className="relative grid gap-2">
      <Link href={pick.href} className={`group grid gap-2 ${FOCUS_RING}`}>
        <span className={`relative block aspect-[3/2] overflow-hidden bg-ground ${TILE_RADIUS}`}>
          <Image src={pick.imageSrc} alt="" fill sizes="(min-width: 1024px) 240px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        </span>
        <span className="font-subhead text-sm font-semibold text-ink">{pick.reason}</span>
        <span className="truncate font-headline text-[19px] leading-tight text-ink group-hover:underline underline-offset-4">{pick.name}</span>
        {fact && <span className="font-subhead text-sm text-charcoal">{fact}</span>}
      </Link>
      {/* On the photo's corner, clear of the words below it (E2). */}
      <SaveIconButton listingId={pick.listingId} listingName={pick.name} />
    </article>
  )
}
