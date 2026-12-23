import Image from 'next/image'
import Link from 'next/link'
import { CalendarDays } from 'lucide-react'

import { CardCarousel } from '@/components/home/CardCarousel'
import { CityAskCard } from '@/components/account/CityAskCard'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { ImageFallback } from '@/components/media/ImageFallback'
import { dayOf } from '@/lib/account/greeting'
import { interestsKey, weekFor } from '@/lib/account/forYouReads'
import { memberSavedIds } from '@/lib/account/memberReads'
import { WEEK_CARD_LABEL, type WeekCard, type YourWeek } from '@/lib/account/yourWeek'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 389 (My Account round 2): This Week Near You, low on the page as a
 * row of cards. An event shows its day on the photo; anything from a place
 * they saved says Your Place. A quiet week is one line. The City card and the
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
  return (
    <section aria-labelledby="this-week-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="this-week-heading" className="font-headline text-[26px] leading-tight text-ink">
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
            className="inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-amber underline underline-offset-2 hover:text-brand-black"
          >
            All of {week.city.name}
          </Link>
        )}
      </div>

      {!week.hasPlace && <CityAskCard />}

      {cards.length > 0 ? (
        <CardCarousel ariaLabel="This Week Near You" itemClassName="w-[64vw] max-w-[280px] sm:w-[260px]">
          {cards.map((c) => (
            <WeekRowCard key={c.key} card={c} yours={savedIds.has(c.listingId)} timezone={timezone} />
          ))}
        </CardCarousel>
      ) : (
        week.city && (
          <p className="font-body text-sm text-charcoal">
            A quiet week in {week.city.name} so far. New events and posts show up here as they go live.
          </p>
        )
      )}

      {offerEdit && <WeeklyEditCard />}
    </section>
  )
}

function WeekRowCard({ card, yours, timezone }: { card: WeekCard; yours: boolean; timezone: string | null }) {
  return (
    <Link href={card.href} className="group block">
      <div className="relative aspect-[3/2] overflow-hidden rounded-[6px] bg-deep-bg">
        {card.imageSrc ? (
          <Image src={card.imageSrc} alt="" fill sizes="(max-width: 640px) 64vw, 260px" className="object-cover" />
        ) : (
          <ImageFallback name={card.listingName} categoryName={card.categoryName} seed={card.listingId} size="card" />
        )}
        <span
          className={`absolute left-3 top-3 rounded-full px-3 py-1 font-subhead text-xs font-bold ${card.kind === 'event' ? 'bg-gold text-brand-black' : 'bg-brand-black/85 text-gold'}`}
        >
          {card.kind === 'event' ? dayOf(card.sortAt, card.timezone ?? timezone) : WEEK_CARD_LABEL[card.kind]}
        </span>
        {yours && (
          <span className="absolute bottom-3 left-3 rounded-full bg-off-white px-3 py-1 font-subhead text-xs font-semibold text-ink">
            Your Place
          </span>
        )}
      </div>
      <p className="mt-3 truncate font-headline text-[18px] text-ink group-hover:underline underline-offset-2">{card.title}</p>
      {/* An event's line is its time; the place is what matters under the title. */}
      <p className="truncate font-subhead text-sm text-charcoal">
        {card.kind === 'event' ? card.listingName : card.byline}
      </p>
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
