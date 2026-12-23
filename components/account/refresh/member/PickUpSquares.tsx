import Image from 'next/image'
import Link from 'next/link'

import { FOCUS_RING, TILE_RADIUS, TYPE } from '@/components/account/refresh/look'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { BusinessDraftLink, ResumeCard } from '@/components/account/ResumeCard'
import { PlaceLogo } from '@/components/signed-in/PlaceLogo'
import type { LookedPlace } from '@/lib/account/lookedAt'
import { whatAndWhere } from '@/lib/account/refresh/member'

/** Places shown on phone; desktop shows the whole row (LOOKED_ROW, 6). */
export const PICK_UP_PHONE = 3

/**
 * Ticket 409 (round 3, members C): Pick Up Where You Left Off. The newest 3 on
 * phone, 6 on desktop. A place with a photo is a square; one without is a
 * short text card, its name once with what and where, and its logo when it has
 * one (474). Squares first, then text cards, each newest first. The Add Your
 * Business draft stays on top. Nothing looked at: the draft alone, as before (363).
 */
export function PickUpSquares({ places }: { places: LookedPlace[] }) {
  if (places.length === 0) return <ResumeCard items={[]} />
  const row = places.map((place, i) => ({ place, onPhone: i < PICK_UP_PHONE }))
  const photos = row.filter((r) => r.place.imageSrc)
  const texts = row.filter((r) => !r.place.imageSrc)
  return (
    <section aria-labelledby="pick-up" className="grid gap-4" data-testid="pick-up">
      <SectionHeading id="pick-up" title="Pick Up Where You Left Off" sub="Places you looked at lately." />
      <BusinessDraftLink />
      {photos.length > 0 && (
        <ul className={`m-0 list-none grid-cols-3 gap-3 p-0 lg:grid-cols-6 ${shown(photos)}`}>
          {photos.map(({ place: p, onPhone }) => (
            <li key={p.listingId} className={onPhone ? undefined : 'hidden lg:block'}>
              <Link href={p.href} className={`group grid gap-1.5 ${FOCUS_RING}`}>
                <span className={`relative block aspect-square overflow-hidden bg-ground ${TILE_RADIUS}`}>
                  <Image src={p.imageSrc!} alt="" fill sizes="(min-width: 1024px) 150px, 33vw" className="object-cover" />
                </span>
                <span className="truncate font-subhead text-[13px] font-semibold text-ink underline-offset-4 group-hover:underline">{p.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {texts.length > 0 && (
        <ul className={`m-0 list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3 ${shown(texts)}`}>
          {texts.map(({ place: p, onPhone }) => {
            const line = whatAndWhere(p)
            return (
              <li key={p.listingId} className={onPhone ? undefined : 'hidden lg:block'}>
                <Link
                  href={p.href}
                  className={`group flex h-full min-h-11 items-center gap-3 border border-[#E7E6EB] bg-white p-4 hover:border-ground ${TILE_RADIUS} ${FOCUS_RING}`}
                  data-type-led="true"
                >
                  {p.logo && <PlaceLogo logo={p.logo} />}
                  <span className="grid min-w-0 gap-0.5">
                    <span className={`${TYPE.rowTitle} underline-offset-4 group-hover:underline`}>{p.name}</span>
                    {line && <span className={TYPE.meta}>{line}</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** A list whose places are all past the phone's 3 leaves no gap there. */
function shown(row: { onPhone: boolean }[]): string {
  return row.some((r) => r.onPhone) ? 'grid' : 'hidden lg:grid'
}
