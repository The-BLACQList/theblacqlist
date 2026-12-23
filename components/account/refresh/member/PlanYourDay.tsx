'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Car, ChevronRight, Lock, MapPin } from 'lucide-react'

import { CARD_RADIUS, FOCUS_RING, PILL_RADIUS, TARGET } from '@/components/account/refresh/look'
import { hideDayCardAction } from '@/lib/actions/account/dayPlan'
import { dayLabel, type ReminderState } from '@/lib/account/planDay'
import type { DayCard } from '@/lib/account/dayPlanner'

type Shown = Extract<DayCard, { show: true }>

/** Where the reminder switch lives (Notifications, ticket 361). */
export const REMINDER_SWITCH_HREF = '/account/notifications#notify-day_plan'
/** The planner page. */
export const PLANNER_HREF = '/account/plan'

const eyebrow = 'font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal'
const link = `${TARGET} font-subhead text-base font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`
const primary = `${TARGET} bg-ground px-5 font-subhead text-base font-semibold text-white hover:bg-ground/90 ${PILL_RADIUS} ${FOCUS_RING}`
const secondary = `${TARGET} border border-ground/30 bg-white px-5 font-subhead text-base font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`
const shell = `grid gap-3 border border-[#E7E6EB] bg-white p-4 md:p-6 ${CARD_RADIUS}`

/**
 * Ticket 414 (round 3, G0; founder picks 12-20, D4 B): Plan Your Day on My
 * Account. With a plan it shows the next one (the date as the heading, its
 * first 2 stops with their times, Open My Plan) and up to 2 more plans as
 * rows. With none it offers Today, Tomorrow and the next weekend day; the
 * heading follows the chip. Quick Plan opens the planner with that day built;
 * Pick a Kind of Day opens it on the question (ticket 476). Hide This Card keeps it off until after the date it showed, with an
 * Undo until the page is left. Plans are never shown to anyone else; the only
 * thing they can send is the opt-in, capped reminder.
 */
export function PlanYourDay({ card }: { card: Shown }) {
  const [hidden, setHidden] = useState(false)
  const [chosen, setChosen] = useState(card.mode === 'start' ? card.chosen : card.date)
  const [announce, setAnnounce] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // The date the card hides through: the plan's date, or the chip chosen.
  const through = card.mode === 'planned' ? card.date : chosen

  function hide(date: string | null) {
    setError('')
    startTransition(async () => {
      const result = await hideDayCardAction({ date })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setHidden(date !== null)
      setAnnounce(date ? `Plan Your Day is hidden. It comes back after ${dayLabel(date)}.` : 'Plan Your Day is back.')
    })
  }

  const live = (
    <>
      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
      {error && (
        <p role="alert" className="font-subhead text-sm text-ink">
          {error}
        </p>
      )}
    </>
  )

  const hideRow = (
    <div className="grid">
      <div>
        <button type="button" disabled={pending} onClick={() => hide(through)} className={link} data-testid="plan-day-hide">
          Hide This Card
        </button>
      </div>
      <p className="font-subhead text-sm text-charcoal">It comes back after {dayLabel(through)}.</p>
    </div>
  )

  if (hidden) {
    return (
      <section
        aria-label="Plan Your Day"
        data-testid="plan-day"
        data-state="hidden"
        className={`flex flex-wrap items-center gap-x-4 gap-y-1 border border-[#E7E6EB] bg-white px-5 py-3 ${CARD_RADIUS}`}
      >
        <p className="font-subhead text-base text-ink">Hidden Until After {dayLabel(through)}.</p>
        <button type="button" disabled={pending} onClick={() => hide(null)} className={link}>
          Undo
        </button>
        {live}
      </section>
    )
  }

  if (card.mode === 'planned' && card.nextUp) {
    const nu = card.nextUp
    return (
      <section aria-labelledby="plan-day" data-testid="plan-day" data-state="next-up" className={shell}>
        <p className={eyebrow}>Your Day · Today</p>
        <div className={`grid gap-2 border-2 border-ink bg-white p-4 ${CARD_RADIUS}`} data-testid="plan-day-next" data-next={nu.state}>
          <h2 id="plan-day" className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-ink">
            {nu.state === 'done' ? "That's Your Day" : 'Next Up'}
          </h2>
          {nu.state !== 'done' && (
            <>
              <p className="font-headline text-[22px] leading-tight tabular-nums text-ink" data-testid="plan-day-next-line">
                {nu.line}
              </p>
              <p className="font-subhead text-base font-semibold text-ink">{nu.what}</p>
            </>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {nu.state !== 'done' && nu.directions && (
              <a
                href={nu.directions}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Directions to ${nu.name}`}
                className={`${TARGET} gap-2 border border-ground/30 bg-white px-4 font-subhead text-base font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`}
                data-testid="plan-day-directions"
              >
                <MapPin className="size-4" aria-hidden="true" />
                Directions
              </a>
            )}
            <Link href={`${PLANNER_HREF}?date=${card.date}`} className={link} data-testid="plan-day-open">
              Open My Plan
            </Link>
          </div>
        </div>
        {nu.state !== 'done' && nu.then && <p className="font-subhead text-sm text-charcoal">{nu.then}</p>}
        <div>
          <Link href={PLANNER_HREF} className={link} data-testid="plan-day-another">
            Plan Another Day
          </Link>
        </div>
        {hideRow}
        <ReminderLine reminder={card.reminder} />
        {live}
      </section>
    )
  }

  if (card.mode === 'planned') {
    return (
      <section aria-labelledby="plan-day" data-testid="plan-day" data-state="planned" className={shell}>
        <p className={eyebrow}>Your Next Plan</p>
        <div className="grid gap-0.5">
          <h2 id="plan-day" className="font-headline text-[22px] leading-tight text-ink">
            {card.heading}
          </h2>
          <p className="font-subhead text-sm text-charcoal" data-testid="plan-day-meta">
            {card.meta}
          </p>
        </div>
        <ol className="m-0 grid list-none gap-0 p-0" data-testid="plan-day-rows">
          {card.rows.map((r) => (
            <li key={r.key} className="grid gap-1">
              {r.travel && (
                <p className="ml-[37px] flex items-center gap-2 border-l-2 border-dashed border-ground/25 py-1 pl-[18px] font-subhead text-sm text-charcoal">
                  <Car className="size-3.5" aria-hidden="true" />
                  {r.travel}
                </p>
              )}
              {/* Round 5: the row says what ("1 PM Lunch · Long Table Kitchen"). */}
              <p className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
                <span className="font-subhead text-sm font-semibold tabular-nums text-charcoal">{r.time}</span>
                <span className="flex min-w-0 items-center gap-1.5 font-subhead text-base text-ink">
                  <span className="shrink-0 font-semibold">{r.purpose}</span>
                  <span aria-hidden="true">·</span>
                  <Link href={r.href} className={`${TARGET} min-w-0 text-ink underline-offset-4 hover:underline ${FOCUS_RING}`}>
                    <span className="truncate">{r.name}</span>
                  </Link>
                </span>
              </p>
            </li>
          ))}
        </ol>
        {card.more > 0 && (
          <p className="font-subhead text-sm text-charcoal">
            +{card.more} More {card.more === 1 ? 'Stop' : 'Stops'}
          </p>
        )}
        <div>
          <Link href={`${PLANNER_HREF}?date=${card.date}`} className={primary} data-testid="plan-day-open">
            Open My Plan
          </Link>
        </div>
        {card.others.length > 0 && (
          <ul className="m-0 grid list-none gap-0 border-t border-[#E7E6EB] p-0" aria-label="More Plans" data-testid="plan-day-others">
            {card.others.map((o) => (
              <li key={o.date} className="border-b border-[#E7E6EB]">
                <Link
                  href={`${PLANNER_HREF}?date=${o.date}`}
                  className={`flex min-h-11 items-center justify-between gap-3 py-2 font-subhead text-base text-ink no-underline ${FOCUS_RING}`}
                >
                  <span className="font-semibold">{o.label}</span>
                  <span className="flex items-center gap-1.5 text-sm text-charcoal">
                    {o.meta}
                    <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Link href={PLANNER_HREF} className={link} data-testid="plan-day-another">
            Plan Another Day
          </Link>
        </div>
        {hideRow}
        <ReminderLine reminder={card.reminder} />
        {live}
      </section>
    )
  }

  const heading = card.chips.find((c) => c.date === chosen)?.heading ?? card.chips[0]!.heading
  return (
    <section aria-labelledby="plan-day" data-testid="plan-day" data-state="start" className={shell}>
      <p className={eyebrow}>Plan Your Day</p>
      <h2 id="plan-day" className="font-headline text-[22px] leading-tight text-ink" data-testid="plan-day-heading">
        {heading}
      </h2>
      <fieldset className="m-0 border-0 p-0">
        <legend className="sr-only">Day</legend>
        <div className="flex flex-wrap gap-1.5">
          {card.chips.map((c) => {
            const on = c.date === chosen
            return (
              <label
                key={c.date}
                className={`${TARGET} cursor-pointer gap-1.5 bg-white font-subhead text-base font-semibold text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${PILL_RADIUS} ${
                  on ? 'border-2 border-ground pl-[9px] pr-[10px]' : 'border border-[#85838A] px-[11px] hover:border-ground'
                }`}
                data-testid="plan-day-chip"
                data-date={c.date}
              >
                <input type="radio" name="plan-day-chip" value={c.date} checked={on} onChange={() => setChosen(c.date)} className="sr-only" />
                {on && <span aria-hidden="true" className="mb-1 inline-block h-[5px] w-[10px] -rotate-45 border-b-2 border-l-2 border-current" />}
                {c.label}
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Link href={`${PLANNER_HREF}?date=${chosen}&build=1`} className={primary} data-testid="plan-day-start">
          Quick Plan
        </Link>
        <Link href={`${PLANNER_HREF}?date=${chosen}&ask=1`} className={secondary} data-testid="plan-day-kind">
          Pick a Kind of Day
        </Link>
      </div>
      <p className="font-subhead text-sm text-charcoal" data-testid="plan-day-knows">
        {card.knows ? 'Quick Plan starts with your saves, picks and interests.' : 'Quick Plan starts with places near you.'}
      </p>
      {hideRow}
      <ReminderLine reminder={card.reminder} />
      {live}
    </section>
  )
}

/** The fine print: the reminder when it's on, a way to turn it on when alerts are live, and privacy always. */
export function ReminderLine({ reminder }: { reminder: ReminderState }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 font-subhead text-sm text-charcoal" data-testid="plan-fine">
      <Lock className="size-3.5" aria-hidden="true" />
      {reminder === 'on' ? 'One reminder the evening before, then nothing. Your plans stay private.' : 'Your plans stay private.'}
      {reminder === 'off' && (
        <Link href={REMINDER_SWITCH_HREF} className={`${TARGET} font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
          Remind Me the Evening Before My Next Plan
        </Link>
      )}
    </p>
  )
}
