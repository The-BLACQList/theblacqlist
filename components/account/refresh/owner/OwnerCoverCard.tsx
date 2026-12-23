import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ChevronRight } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, TARGET } from '@/components/account/refresh/look'
import { ProgressBar } from '@/components/account/refresh/ProgressBar'
import { Scrim } from '@/components/account/refresh/Scrim'
import { OwnerSwitch } from '@/components/account/refresh/owner/OwnerSwitch'
import { ONE_THING_BUTTON, ONE_THING_HOW, ONE_THING_HOW_FREE, slowWeekLine, type AccountOneThing, type WeekVsLast } from '@/lib/account/refresh/owner'
import type { OwnerPageFacts } from '@/lib/account/refresh/ownerData'
import type { PageToDos } from '@/lib/listings/pageToDos'
import { canAccess } from '@/lib/stripe/features'

/** The photo strip's height, capped on phone (B1). */
const SLOT = 'min-h-[200px] max-h-[260px] lg:max-h-none lg:min-h-[340px]'

/**
 * Ticket 412 (My Account round 3, owners, Blend 1): the cover card. The page's
 * cover photo with One Thing Today beside it (the page's one dark moment), and
 * This Week vs Last under both. With no cover the slot is set in type (B1,
 * never a grey panel): "No Cover Photo Yet", the O1 bar and Add a Cover Photo
 * as an amber link, so the card keeps one primary button.
 */
export function OwnerCoverCard({
  page,
  oneThing,
  todos,
  week,
}: {
  page: OwnerPageFacts
  oneThing: AccountOneThing
  /** O1, or null when hidden, unread or complete. */
  todos: PageToDos | null
  /** O2, or null when hidden. */
  week: WeekVsLast | null
}) {
  return (
    <section
      aria-labelledby="owner-page"
      className={`overflow-hidden border border-[#E7E6EB] bg-white ${CARD_RADIUS}`}
      data-testid="owner-cover-card"
      data-cover={page.coverSrc ? 'photo' : 'none'}
    >
      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {page.coverSrc ? <CoverPhoto page={page} /> : <NoCover page={page} todos={todos} />}
        <OneThingToday page={page} oneThing={oneThing} />
      </div>
      {week ? (
        <WeekStrip week={week} />
      ) : (
        <div className="flex justify-end border-t border-[#E7E6EB] px-5 py-1 md:px-8">
          <OwnerSwitch block="o2" hide={false} label="Show This Week vs Last" />
        </div>
      )}
    </section>
  )
}

function CoverPhoto({ page }: { page: OwnerPageFacts }) {
  return (
    <div className={`relative isolate flex flex-col justify-end bg-ground ${SLOT}`}>
      {/* The page is named on the card, so the photo is decoration (A3). */}
      <Image src={page.coverSrc!} alt="" fill priority sizes="(min-width: 1024px) 620px, 100vw" className="-z-10 object-cover" />
      <Scrim />
      <div className="grid gap-1 p-5 pt-20 md:p-8">
        <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-white">Your Page</p>
        <h2 id="owner-page" className="font-headline text-[26px] leading-tight text-white md:text-[32px]">
          {page.name}
        </h2>
        <PageLinks page={page} onDark />
      </div>
    </div>
  )
}

function NoCover({ page, todos }: { page: OwnerPageFacts; todos: PageToDos | null }) {
  return (
    <div className={`grid content-center gap-3 p-5 md:p-8 ${SLOT}`} data-type-led="true">
      <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-charcoal">Your Page</p>
      <h2 id="owner-page" className="font-headline text-[26px] leading-tight text-ink md:text-[32px]">
        {page.name}
      </h2>
      <p className="font-headline text-[20px] font-light leading-snug text-ink">No Cover Photo Yet</p>
      {todos && <ProgressBar done={todos.doneCount} total={todos.total} label="Your Page" className="max-w-sm" />}
      <div className="flex flex-wrap items-center gap-x-5">
        <Link
          href={`/dashboard/pages/${page.id}/edit#photos`}
          aria-label={actionName('Add a Cover Photo', page.name)}
          className={`${TARGET} gap-1 font-subhead text-base font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          Add a Cover Photo
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
        <PageLinks page={page} />
      </div>
    </div>
  )
}

function PageLinks({ page, onDark = false }: { page: OwnerPageFacts; onDark?: boolean }) {
  if (!page.publicUrl) return null
  return (
    <Link
      href={page.publicUrl}
      aria-label={actionName('View Your Page', page.name)}
      className={`${TARGET} font-subhead text-sm font-semibold underline underline-offset-4 ${
        onDark ? 'text-white hover:text-white/90' : 'text-charcoal hover:text-ink'
      } ${FOCUS_RING}`}
    >
      View Your Page
    </Link>
  )
}

function OneThingToday({ page, oneThing }: { page: OwnerPageFacts; oneThing: AccountOneThing }) {
  const button = ONE_THING_BUTTON[oneThing.key]
  return (
    <div className="grid content-center gap-3 bg-ground p-5 text-white md:p-8" data-testid="one-thing-today" data-key={oneThing.key}>
      <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-gold">One Thing Today · {page.name}</p>
      <h3 className="font-headline text-[24px] leading-tight text-white md:text-[28px]">{oneThing.label}</h3>
      <p className="font-subhead text-base leading-relaxed text-white/90">{oneThing.why}</p>
      <div>
        <Link
          href={oneThing.href}
          aria-label={actionName(button, page.name)}
          className={`${TARGET} gap-2 rounded-full bg-gold px-5 font-subhead text-base font-semibold text-ground hover:bg-gold/90 ${FOCUS_RING}`}
        >
          {button}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <details className="group">
        <summary className={`${TARGET} cursor-pointer font-subhead text-sm font-semibold text-white underline underline-offset-4 ${FOCUS_RING}`}>
          Why This Tip?
        </summary>
        <p className="mt-1 font-subhead text-sm leading-relaxed text-white/90">{canAccess(page.tier, 'review_response') ? ONE_THING_HOW : ONE_THING_HOW_FREE}</p>
      </details>
    </div>
  )
}

function WeekStrip({ week }: { week: WeekVsLast }) {
  const slow = slowWeekLine(week)
  return (
    <div className="grid gap-4 border-t border-[#E7E6EB] p-5 md:p-8" data-testid="week-vs-last">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="font-headline text-[20px] leading-tight text-ink">This Week vs Last</h3>
        <OwnerSwitch block="o2" hide label="Hide These Numbers" />
      </div>
      <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {week.week.map((s) => (
          <Stat key={s.key} label={s.label} value={s.value} change={s.change ?? 'This Week'} />
        ))}
        {week.posts && (
          // Monthly, so it sits apart from the weekly numbers (D1).
          <Stat label={week.posts.label} value={week.posts.value} change={week.posts.change} apart />
        )}
      </dl>
      {slow && (
        <p className="font-subhead text-sm text-charcoal" data-testid="slow-week">
          {slow}
        </p>
      )}
    </div>
  )
}

function Stat({ label, value, change, apart = false }: { label: string; value: number; change: string; apart?: boolean }) {
  return (
    <div className={`grid content-start gap-0.5 ${apart ? 'sm:border-l sm:border-[#E7E6EB] sm:pl-4' : ''}`}>
      <dt className="font-subhead text-[13px] font-semibold text-charcoal">{label}</dt>
      <dd className="m-0 font-headline text-[30px] leading-none text-ink">{value.toLocaleString('en-US')}</dd>
      <dd className="m-0 font-subhead text-[13px] text-ink">{change}</dd>
    </div>
  )
}
