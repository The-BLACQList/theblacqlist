import Image from 'next/image'
import Link from 'next/link'

import { FOCUS_RING, TILE_RADIUS } from '@/components/account/refresh/look'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { BusinessDraftLink, ResumeCard } from '@/components/account/ResumeCard'
import type { LookedPlace } from '@/lib/account/lookedAt'

/** Squares shown on phone; desktop shows the whole row (LOOKED_ROW, 6). */
export const PICK_UP_PHONE = 3

/**
 * Ticket 409 (round 3, members C): Pick Up Where You Left Off as squares, 3 on
 * phone and 6 on desktop. A place with no photo is its name set in type on a
 * white square, never a grey icon tile (E3). The Add Your Business draft stays
 * on top. Nothing looked at: the draft alone, as before (363).
 */
export function PickUpSquares({ places }: { places: LookedPlace[] }) {
  if (places.length === 0) return <ResumeCard items={[]} />
  return (
    <section aria-labelledby="pick-up" className="grid gap-4" data-testid="pick-up">
      <SectionHeading id="pick-up" title="Pick Up Where You Left Off" sub="Places you looked at lately." />
      <BusinessDraftLink />
      <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 lg:grid-cols-6">
        {places.map((p, i) => (
          <li key={p.listingId} className={i >= PICK_UP_PHONE ? 'hidden lg:block' : undefined}>
            <Link href={p.href} className={`group grid gap-1.5 ${FOCUS_RING}`}>
              {p.imageSrc ? (
                <span className={`relative block aspect-square overflow-hidden bg-ground ${TILE_RADIUS}`}>
                  <Image src={p.imageSrc} alt="" fill sizes="(min-width: 1024px) 150px, 33vw" className="object-cover" />
                </span>
              ) : (
                <span
                  className={`flex aspect-square items-end border border-[#E7E6EB] bg-white p-2.5 font-headline text-[15px] leading-tight text-ink ${TILE_RADIUS}`}
                  aria-hidden="true"
                >
                  <span className="line-clamp-3">{p.name}</span>
                </span>
              )}
              <span className="truncate font-subhead text-[13px] font-semibold text-ink group-hover:underline underline-offset-4">{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
