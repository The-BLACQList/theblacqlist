import Image from 'next/image'
import Link from 'next/link'
import { CalendarDays } from 'lucide-react'

import { CardCarousel } from '@/components/home/CardCarousel'
import { CityAskCard } from '@/components/account/CityAskCard'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { FOCUS_RING, TARGET, TILE_RADIUS, TYPE } from '@/components/account/refresh/look'
import { PlaceLogo } from '@/components/signed-in/PlaceLogo'
import { dayOf } from '@/lib/account/greeting'
import { interestsKey, weekFor } from '@/lib/account/forYouReads'
import { memberSavedIds } from '@/lib/account/memberReads'
import { WEEK_CARD_LABEL, type WeekCard, type YourWeek } from '@/lib/account/yourWeek'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 389 (My Account round 2): This Week Near You, low on the page as a
 * row of cards. An event shows its day on the photo; anything from a place
 * they saved says Your Place. With no photo it is a short text card, no icon
 * tile (474). A quiet week is one line. The City card and the
 * Weekly Edit offer stay as they were (380, 384).
 */
export function WeekRow({
  week,
  savedIds,
  timezone,
  offerEdit,
}: {
  week: YourWeek
  savedIds: ReadonlySet<string>
  timezone: string | null
  offerEdit: boolean
}) {
  const cards = week.hero ? [week.hero, ...week.more] : []
  const allText = cards.every((c) => !c.imageSrc)
  return (
    <section aria-labelledby="this-week-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="this-week-heading" className={TYPE.h2}>
            This Week Near You
          </h2>
          <p className="mt-1 flex items-center gap-1.5 font-subhead text-sm text-charcoal">
            <CalendarDays className="size-4 text-amber" aria-hidden="true" />
            {[week.city?.name, week.window.label].filter(Boolean).join(' · ')}
          </p>
        </div>
        {week.city && (
          <Link
            href={`/${week.city.slug}`}
            className={`${TARGET} font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            All of {week.city.name}
          </Link>
        )}
      </div>

      {!week.hasPlace && <CityAskCard />}

      {cards.length > 0 ? (
        <CardCarousel ariaLabel="This Week Near You" itemClassName="w-[64vw] max-w-[280px] sm:w-[260px]">
          {cards.map((c) => (
            <WeekRowCard key={c.key} card={c} yours={savedIds.has(c.listingId)} timezone={timezone} fill={allText} />
          ))}
        </CardCarousel>
      ) : (
        week.city && (
          <p className={`${TYPE.body} text-charcoal`}>
            A quiet week in {week.city.name} so far. New events and posts show up here as they go live.
          </p>
        )
      )}

      {offerEdit && <WeeklyEditCard />}
    </section>
  )
}

function WeekRowCard({
  card,
  yours,
  timezone,
  fill,
}: {
  card: WeekCard
  yours: boolean
  timezone: string | null
  /** Every card is text: they share a height. Beside a photo, a text card stays as tall as its words. */
  fill: boolean
}) {
  const label = card.kind === 'event' ? dayOf(card.sortAt, card.timezone ?? timezone) : WEEK_CARD_LABEL[card.kind]
  // An event's line is its time; the place is what matters under the title.
  const line = card.kind === 'event' ? card.listingName : card.byline
  if (!card.imageSrc) {
    return (
      <Link
        href={card.href}
        className={`group block border border-[#E7E6EB] bg-white p-4 hover:border-ground ${fill ? 'h-full' : ''} ${TILE_RADIUS} ${FOCUS_RING}`}
        data-type-led="true"
      >
        {card.logo && (
          <span className="mb-3 block">
            <PlaceLogo logo={card.logo} />
          </span>
        )}
        <span className="block font-subhead text-[13px] font-semibold text-ink">
          {[label, yours ? 'Your Place' : null].filter(Boolean).join(' · ')}
        </span>
        <span className={`mt-1 line-clamp-2 ${TYPE.cardTitle} underline-offset-2 group-hover:underline`}>{card.title}</span>
        {line && line !== card.title && <span className={`mt-1 block truncate ${TYPE.meta}`}>{line}</span>}
      </Link>
    )
  }
  return (
    <Link href={card.href} className={`group block ${TILE_RADIUS} ${FOCUS_RING}`}>
      <div className={`relative aspect-[3/2] overflow-hidden bg-deep-bg ${TILE_RADIUS}`}>
        <Image src={card.imageSrc} alt="" fill sizes="(max-width: 640px) 64vw, 260px" className="object-cover" />
        <span
          className={`absolute left-3 top-3 rounded-full px-3 py-1 font-subhead text-xs font-semibold ${card.kind === 'event' ? 'bg-gold text-brand-black' : 'bg-brand-black/85 text-gold'}`}
        >
          {label}
        </span>
        {yours && (
          <span className="absolute bottom-3 left-3 rounded-full bg-off-white px-3 py-1 font-subhead text-xs font-semibold text-ink">
            Your Place
          </span>
        )}
      </div>
      <p className={`mt-3 truncate ${TYPE.cardTitle} underline-offset-2 group-hover:underline`}>{card.title}</p>
      <p className={`truncate ${TYPE.meta}`}>{line}</p>
    </Link>
  )
}

export async function WeekRowIsland({
  supabase,
  userId,
  interests,
  timezone,
  offerEdit,
}: {
  supabase: Client
  userId: string
  interests: string[]
  timezone: string | null
  offerEdit: boolean
}) {
  const [week, saved] = await Promise.all([
    weekFor(supabase, userId, interestsKey(interests)),
    memberSavedIds(supabase, userId).catch(() => [] as string[]),
  ])
  return <WeekRow week={week} savedIds={new Set(saved)} timezone={timezone} offerEdit={offerEdit} />
}
