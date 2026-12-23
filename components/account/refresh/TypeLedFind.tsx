import Link from 'next/link'
import type { ReactNode } from 'react'

import { CARD_RADIUS, FOCUS_RING, TYPE } from '@/components/account/refresh/look'
import { PlaceLogo } from '@/components/signed-in/PlaceLogo'
import type { ResolvedImage } from '@/types'

/**
 * Ticket 408, DR-011: a find with no photo is set in type, never a dark
 * monogram and never an empty grey box. A muted eyebrow, the reason as the
 * headline (22px, 28px on desktop), the name once (the link), one fact, then
 * the actions. No overlay, no scrim.
 *
 * Ticket 474 (Short Text Cards, founder 2026-12-23): only as tall as its
 * words, with the place's logo beside the name when it has one.
 */
export function TypeLedFind({
  eyebrow,
  reason,
  name,
  href,
  fact,
  logo = null,
  headingLevel = 'h3',
  className = '',
  children,
}: {
  eyebrow: string
  reason: string
  name: string
  href: string
  /** One line: "Restaurants · Atlanta", "Ships Anywhere". */
  fact?: string
  /** No logo, no box. */
  logo?: ResolvedImage | null
  headingLevel?: 'h2' | 'h3'
  /** Extra room, e.g. right padding for a bookmark in the corner (E2). */
  className?: string
  /** Save, Been There and the like, as siblings of the link. */
  children?: ReactNode
}) {
  const Heading = headingLevel
  return (
    <article
      className={`grid content-start gap-2.5 border border-[#E7E6EB] bg-white p-5 md:p-8 ${CARD_RADIUS} ${className}`.trim()}
      data-type-led="true"
    >
      <p className={TYPE.eyebrow}>{eyebrow}</p>
      <p className="font-headline text-[22px] font-light leading-[1.2] text-ink text-balance md:text-[28px]">
        {reason}
      </p>
      <div className="flex items-center gap-3">
        {logo && <PlaceLogo logo={logo} />}
        <div className="min-w-0">
          <Heading className={TYPE.cardTitle}>
            <Link href={href} className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${FOCUS_RING}`}>
              {name}
            </Link>
          </Heading>
          {fact && <p className={TYPE.meta}>{fact}</p>}
        </div>
      </div>
      {children && <div className="mt-1 flex flex-wrap items-center gap-3">{children}</div>}
    </article>
  )
}
