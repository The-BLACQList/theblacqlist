import Image from 'next/image'
import Link from 'next/link'

import { FOCUS_RING, TILE_RADIUS, TYPE } from '@/components/account/refresh/look'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { PlaceLogo } from '@/components/signed-in/PlaceLogo'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import type { Pick } from '@/lib/account/picks'
import { findFact, whatAndWhere } from '@/lib/account/refresh/member'

/**
 * Ticket 409 (round 3, members C): More Finds. Picks 2–5 as four cards, each
 * with its reason and one fact. Headed with the next Thursday (G0), and the
 * list ends. A find with no photo (or whose photo already showed, R06) is a
 * short text card, never a grey icon tile (E3): the reason, the name once, what
 * and where, and its logo when it has one (474). Beside a photo card it stays
 * as tall as its words; four text cards share a height.
 */
export function MoreFinds({ picks, dropLine }: { picks: Pick[]; dropLine: string }) {
  if (picks.length === 0) return null
  const anyPhoto = picks.some((p) => p.imageSrc)
  return (
    <section aria-labelledby="more-finds" className="grid gap-4" data-testid="more-finds">
      <SectionHeading id="more-finds" title="More Finds" sub={dropLine} action={{ href: '/account/recommended', label: 'See More' }} />
      <ul className={`m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-4 ${anyPhoto ? 'items-start' : ''}`}>
        {picks.map((p) => (
          <li key={p.listingId}>
            <FindCard pick={p} />
          </li>
        ))}
      </ul>
      <p className={TYPE.meta} data-testid="more-finds-end">
        That&apos;s everything new this week.
      </p>
    </section>
  )
}

function FindCard({ pick }: { pick: Pick }) {
  if (!pick.imageSrc) {
    const line = whatAndWhere(pick)
    return (
      <article className={`relative grid h-full content-start gap-1.5 border border-[#E7E6EB] bg-white p-4 ${TILE_RADIUS}`} data-type-led="true">
        {pick.logo && <PlaceLogo logo={pick.logo} />}
        <p className={`${pick.logo ? '' : 'min-h-8 pr-12'} ${TYPE.meta}`.trim()}>{pick.reason}</p>
        <h3 className={TYPE.cardTitle}>
          <Link href={pick.href} className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${FOCUS_RING}`}>
            {pick.name}
          </Link>
        </h3>
        {line && <p className={TYPE.meta}>{line}</p>}
        <SaveIconButton refresh listingId={pick.listingId} listingName={pick.name} className="top-3 right-3" />
      </article>
    )
  }
  const fact = findFact(pick)
  return (
    <article className="relative grid gap-2">
      <Link href={pick.href} className={`group grid gap-2 ${FOCUS_RING}`}>
        <span className={`relative block aspect-[3/2] overflow-hidden bg-ground ${TILE_RADIUS}`}>
          <Image src={pick.imageSrc} alt="" fill sizes="(min-width: 1280px) 240px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        </span>
        <span className="font-subhead text-sm font-semibold text-ink">{pick.reason}</span>
        <span className="truncate font-headline text-[20px] font-medium leading-[1.25] text-ink underline-offset-4 group-hover:underline">{pick.name}</span>
        {fact && <span className={TYPE.meta}>{fact}</span>}
      </Link>
      {/* On the photo's corner, clear of the words below it (E2). */}
      <SaveIconButton refresh listingId={pick.listingId} listingName={pick.name} />
    </article>
  )
}
