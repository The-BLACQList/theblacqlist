import Image from 'next/image'
import Link from 'next/link'

import { FOCUS_RING, TILE_RADIUS } from '@/components/account/refresh/look'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import { startFact, type StartPlace } from '@/lib/account/refresh/member'

export const START_SUB = 'They ship anywhere. Places near you arrive with your city.'

/**
 * Ticket 410: A Few Places to Start, for a member with no city yet. Four
 * pages that ship anywhere. The cards never name a city or neighborhood
 * (R04/R05): the one fact is how they get it and what it is. No photo: the
 * name set in type, never a grey icon tile (E3). The list ends.
 */
export function StartPlaces({ places }: { places: StartPlace[] }) {
  if (places.length === 0) return null
  return (
    <section aria-labelledby="start-places" className="grid gap-4" data-testid="start-places">
      <SectionHeading id="start-places" title="A Few Places to Start" sub={START_SUB} />
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {places.map((p) => (
          <li key={p.listingId}>
            <StartCard place={p} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function StartCard({ place: p }: { place: StartPlace }) {
  const fact = startFact(p)
  if (!p.imageSrc) {
    return (
      <article className={`relative grid h-full content-start gap-1.5 border border-[#E7E6EB] bg-white p-4 pr-14 ${TILE_RADIUS}`} data-type-led="true">
        <h3 className="font-headline text-[22px] leading-tight text-ink">
          <Link href={p.href} className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${FOCUS_RING}`}>
            {p.name}
          </Link>
        </h3>
        <p className="font-subhead text-sm text-charcoal">{fact}</p>
        <SaveIconButton refresh listingId={p.listingId} listingName={p.name} className="top-3 right-3" />
      </article>
    )
  }
  return (
    <article className="relative grid gap-2">
      <Link href={p.href} className={`group grid gap-2 ${FOCUS_RING}`}>
        <span className={`relative block aspect-[3/2] overflow-hidden bg-ground ${TILE_RADIUS}`}>
          <Image src={p.imageSrc} alt="" fill sizes="(min-width: 1024px) 240px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        </span>
        <span className="truncate font-headline text-[19px] leading-tight text-ink group-hover:underline underline-offset-4">{p.name}</span>
        <span className="font-subhead text-sm text-charcoal">{fact}</span>
      </Link>
      <SaveIconButton refresh listingId={p.listingId} listingName={p.name} />
    </article>
  )
}
