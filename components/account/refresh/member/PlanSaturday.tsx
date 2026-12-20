'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Car, Lock, Map as MapIcon } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, PILL_RADIUS, TARGET } from '@/components/account/refresh/look'
import { saturdayPlanAction } from '@/lib/actions/account/saturdayPlan'
import type { ReminderState } from '@/lib/account/saturday'
import { DAY_LENGTH_KEYS, DAY_LENGTHS, type SaturdayCard } from '@/lib/account/saturdayPlanner'

type Shown = Extract<SaturdayCard, { show: true }>
type View = 'start' | 'planned' | 'hidden'

/** Where the Friday reminder switch lives (Notifications, ticket 361). */
export const REMINDER_SWITCH_HREF = '/account/notifications#notify-saturday_plan'
/** The planner page. */
export const PLANNER_HREF = '/account/saturday'

/**
 * Ticket 414 (round 3, G0; reworked with the founder 12-20): Plan Your
 * Saturday on My Account. With no plan it offers One Stop, Half Day or Full
 * Day, each opening the planner with that day built. With a plan it shows the
 * day's first stops with their times and the travel between, and opens the
 * plan or the route. Not This Week hides it until next week, with an Undo
 * until the page is left. The plan is never shown to anyone else; the only
 * thing it can send is the opt-in, capped Friday reminder.
 */
export function PlanSaturday({ card }: { card: Shown }) {
  const [view, setView] = useState<View>(card.mode)
  const [announce, setAnnounce] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function run(action: 'skip' | 'clear', next: View, said: string) {
    setError('')
    startTransition(async () => {
      const result = await saturdayPlanAction({ action, saturday: card.saturday })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setAnnounce(said)
      setView(next)
    })
  }

  const live = (
    <>
      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
      {error && (
        <p role="alert" className="font-subhead text-sm text-charcoal">
          {error}
        </p>
      )}
    </>
  )

  if (view === 'hidden') {
    return (
      <section aria-label="Plan Your Saturday" data-testid="plan-saturday" data-state="hidden" className={`flex flex-wrap items-center gap-x-4 gap-y-1 border border-[#E7E6EB] bg-white px-5 py-3 ${CARD_RADIUS}`}>
        <p className="font-subhead text-[15px] text-ink">Hidden Until Next Week.</p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run('clear', 'start', 'Plan Your Saturday is back.')}
          className={`${TARGET} font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`}
        >
          Undo
        </button>
        {live}
      </section>
    )
  }

  if (view === 'planned') {
    return (
      <section aria-labelledby="plan-saturday" data-testid="plan-saturday" data-state="planned" className={`grid gap-3 border border-[#E7E6EB] bg-white p-4 md:p-6 ${CARD_RADIUS}`}>
        <p className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal">Your Saturday · {card.label}</p>
        <h2 id="plan-saturday" className="font-headline text-[22px] leading-tight text-ink">
          {card.summary}
        </h2>
        <ol className="m-0 grid list-none gap-0 p-0" data-testid="plan-saturday-rows">
          {card.rows.map((r) => (
            <li key={r.key} className="grid gap-1">
              {r.travel && (
                <p className="ml-[37px] flex items-center gap-2 border-l-2 border-dashed border-ground/25 py-1 pl-[18px] font-subhead text-sm text-charcoal">
                  <Car className="size-3.5" aria-hidden="true" />
                  {r.travel}
                </p>
              )}
              <p className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
                <span className="font-subhead text-sm font-semibold tabular-nums text-charcoal">{r.time}</span>
                <Link
                  href={r.href}
                  className={`${TARGET} min-w-0 font-subhead text-[15px] font-semibold text-ink underline-offset-4 hover:underline ${FOCUS_RING}`}
                >
                  <span className="truncate">{r.name}</span>
                </Link>
              </p>
            </li>
          ))}
        </ol>
        {card.more > 0 && (
          <p className="font-subhead text-sm text-charcoal">
            +{card.more} More {card.more === 1 ? 'Stop' : 'Stops'}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link
            href={PLANNER_HREF}
            className={`${TARGET} bg-ground px-5 font-subhead text-[15px] font-semibold text-white hover:bg-ground/90 ${PILL_RADIUS} ${FOCUS_RING}`}
          >
            Open My Plan
          </Link>
          {card.route && (
            <a
              href={card.route}
              target="_blank"
              rel="noopener noreferrer"
              className={`${TARGET} gap-2 font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}
            >
              <MapIcon className="size-4" aria-hidden="true" />
              Open Route in Google Maps
            </a>
          )}
        </div>
        <ReminderLine reminder={card.reminder} />
        {live}
      </section>
    )
  }

  return (
    <section aria-labelledby="plan-saturday" data-testid="plan-saturday" data-state="start" className={`grid gap-3 border border-[#E7E6EB] bg-white p-4 md:p-6 ${CARD_RADIUS}`}>
      <p className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal">Plan Your Saturday · {card.label}</p>
      <h2 id="plan-saturday" className="font-headline text-[22px] leading-tight text-ink">
        How Much of Saturday Is Free?
      </h2>
      <p className="font-subhead text-[15px] text-ink">We&apos;ll plan the stops, the times and the travel between. You can change any of it.</p>
      <div className="flex flex-wrap gap-2">
        {DAY_LENGTH_KEYS.map((k) => (
          <Link
            key={k}
            href={`${PLANNER_HREF}?length=${k}`}
            data-testid="plan-saturday-length"
            className={`${TARGET} border border-ground/30 bg-white px-5 font-subhead text-[15px] font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`}
          >
            {DAY_LENGTHS[k].label}
          </Link>
        ))}
      </div>
      <div>
        <button
          type="button"
          disabled={pending}
          onClick={() => run('skip', 'hidden', 'Plan Your Saturday is hidden until next week.')}
          aria-label={actionName('Not This Week', 'Plan Your Saturday')}
          className={`${TARGET} font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`}
        >
          Not This Week
        </button>
      </div>
      <ReminderLine reminder={card.reminder} />
      {live}
    </section>
  )
}

/** The fine print: the reminder when it's on, a way to turn it on when alerts are live, and privacy always. */
export function ReminderLine({ reminder }: { reminder: ReminderState }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 font-subhead text-sm text-charcoal" data-testid="plan-saturday-fine">
      <Lock className="size-3.5" aria-hidden="true" />
      {reminder === 'on' ? 'One reminder Friday at 6 PM, then nothing. Your plan stays private.' : 'Your plan stays private.'}
      {reminder === 'off' && (
        <Link href={REMINDER_SWITCH_HREF} className={`${TARGET} font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
          Remind Me Friday at 6 PM
        </Link>
      )}
    </p>
  )
}
