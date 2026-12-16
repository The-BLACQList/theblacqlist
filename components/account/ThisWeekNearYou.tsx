import Image from 'next/image'
import Link from 'next/link'
import { CalendarDays } from 'lucide-react'

import { CityAskCard } from '@/components/account/CityAskCard'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { ImageFallback } from '@/components/media/ImageFallback'
import { WEEK_CARD_LABEL, type WeekCard, type YourWeek } from '@/lib/account/yourWeek'

/**
 * Ticket 381 (My Account H4): This Week Near You, the lead block for members.
 * One large card and two medium ones from lib/account/yourWeek.ts. With no
 * home place the City card sits on top; with a place but no city close by, a
 * short note says the cards come from everywhere. The Weekly Edit offer (361)
 * sits under the cards. Behind FEATURE_ACCOUNT_HOME.
 */
export function ThisWeekNearYou({ week, offerEdit }: { week: YourWeek; offerEdit: boolean }) {
  const cards = week.hero ? [week.hero, ...week.more] : []
  const where = week.city ? week.city.name : null

  return (
    <section aria-labelledby="this-week-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="this-week-heading" className="font-headline text-[28px] leading-tight text-ink">
            This Week Near You
          </h2>
          <p className="mt-1 flex items-center gap-1.5 font-subhead text-sm text-charcoal">
            <CalendarDays className="size-4 text-amber-700" aria-hidden="true" />
            {[where, week.window.label].filter(Boolean).join(' · ')}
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
      {week.hasPlace && !week.city && cards.length > 0 && (
        <p className="font-body text-sm text-charcoal">
          The BLACQList isn&apos;t in your area yet, so here is the best from everywhere this week.
        </p>
      )}

      {cards.length > 0 ? (
        <ul className="grid list-none grid-cols-1 gap-5 p-0 m-0 md:grid-cols-3 md:grid-rows-2">
          {cards.map((c, i) => (
            <li key={c.key} className={i === 0 ? 'md:col-span-2 md:row-span-2' : ''}>
              <WeekCardLink card={c} large={i === 0} />
            </li>
          ))}
        </ul>
      ) : (
        week.city && (
          <p className="border-t border-hairline pt-5 font-body text-base text-charcoal">
            A quiet week in {week.city.name} so far. New events and posts show up here as they go live.
          </p>
        )
      )}

      {/* The Thursday email is this block, by post: the one-tap offer sits under it. */}
      {offerEdit && cards.length > 0 && <WeeklyEditCard />}
    </section>
  )
}

function WeekCardLink({ card, large }: { card: WeekCard; large: boolean }) {
  return (
    <Link href={card.href} className="group flex h-full flex-col">
      <div
        className={`relative overflow-hidden rounded-[3px] bg-deep-bg ${large ? 'aspect-[3/2] md:aspect-auto md:min-h-[320px] md:flex-1' : 'aspect-[3/2]'}`}
      >
        {card.imageSrc ? (
          <Image
            src={card.imageSrc}
            alt=""
            fill
            sizes={large ? '(max-width: 768px) 100vw, 620px' : '(max-width: 768px) 100vw, 300px'}
            className="object-cover"
          />
        ) : (
          <ImageFallback name={card.listingName} categoryName={card.categoryName} seed={card.listingId} size="card" />
        )}
        <span className="absolute left-3 top-3 rounded-full bg-brand-black/85 px-3 py-1 font-subhead text-xs font-semibold text-gold">
          {WEEK_CARD_LABEL[card.kind]}
        </span>
      </div>
      <p
        className={`mt-3 font-headline text-ink group-hover:underline underline-offset-2 ${large ? 'text-[24px] leading-snug' : 'truncate text-[19px]'}`}
      >
        {card.title}
      </p>
      {card.byline && <p className="truncate font-subhead text-sm text-charcoal">{card.byline}</p>}
    </Link>
  )
}
