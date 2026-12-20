'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { CalendarPlus, Lock } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, PILL_RADIUS, TARGET, TILE_RADIUS } from '@/components/account/refresh/look'
import { saturdayPlanAction } from '@/lib/actions/account/saturdayPlan'
import type { ReminderState, SaturdayCard, SaturdayOption } from '@/lib/account/saturday'

type Shown = Extract<SaturdayCard, { show: true }>
type View = 'pick' | 'planned' | 'hidden'

/** Where the Friday reminder switch lives (Notifications, ticket 361). */
export const REMINDER_SWITCH_HREF = '/account/notifications#notify-saturday_plan'

/**
 * Ticket 414 (round 3, G0): Plan Your Saturday. Three places open that
 * Saturday, each with its hours; pick one and Add to Saturday keeps one
 * private plan. Not This Week hides the card until next week, with an Undo
 * until the page is left. The map strip comes in 416, with the Shop's map.
 * The plan is never shown to the business or anyone else; the only thing it
 * can ever send is the opt-in, capped Friday reminder.
 */
export function PlanSaturday({ card }: { card: Shown }) {
  const [view, setView] = useState<View>(card.mode)
  const [plan, setPlan] = useState<SaturdayOption | null>(card.plan)
  const [chosen, setChosen] = useState<string>(card.plan?.listingId ?? card.options[0]?.listingId ?? '')
  const [announce, setAnnounce] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function run(action: 'plan' | 'skip' | 'clear', next: View, done: () => void) {
    setError('')
    startTransition(async () => {
      const result = await saturdayPlanAction({ action, saturday: card.saturday, listingId: action === 'plan' ? chosen : undefined })
      if ('error' in result) {
        setError(result.error)
        return
      }
      done()
      setView(next)
    })
  }

  const eyebrow = `Plan Your Saturday · ${card.label}`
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
          onClick={() => run('clear', 'pick', () => setAnnounce('Plan Your Saturday is back.'))}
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
        <p className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal">{eyebrow}</p>
        <h2 id="plan-saturday" className="font-headline text-[22px] leading-tight text-ink">
          {plan ? `Saturday at ${plan.name}` : 'Your Saturday Plan'}
        </h2>
        {plan ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="font-subhead text-[15px] text-ink" data-testid="plan-saturday-hours">
              {[plan.area, plan.hours].filter(Boolean).join(' · ')}
            </p>
            <Link
              href={plan.href}
              aria-label={actionName('See Their Page', plan.name)}
              className={`${TARGET} font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}
            >
              See Their Page
            </Link>
          </div>
        ) : (
          <p className="font-subhead text-[15px] text-ink">That place is no longer listed. Pick another for Saturday.</p>
        )}
        <div>
          <button
            type="button"
            disabled={pending}
            onClick={() => run('clear', 'pick', () => setAnnounce('Plan cleared. Pick a place for Saturday.'))}
            className={`${TARGET} border border-ground/30 bg-white px-5 font-subhead text-[15px] font-semibold text-ink hover:border-ground disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
          >
            Change Plan
          </button>
        </div>
        <ReminderLine reminder={card.reminder} />
        {live}
      </section>
    )
  }

  if (card.options.length === 0) return null
  return (
    <section aria-labelledby="plan-saturday" data-testid="plan-saturday" data-state="pick" className={`grid gap-3 border border-[#E7E6EB] bg-white p-4 md:p-6 ${CARD_RADIUS}`}>
      <p className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal">{eyebrow}</p>
      <h2 id="plan-saturday" className="font-headline text-[22px] leading-tight text-ink">
        Pick One Place for Saturday
      </h2>
      <fieldset className="m-0 grid gap-2 border-0 p-0">
        <legend className="sr-only">Places Open Saturday, {card.label}</legend>
        {card.options.map((o) => {
          const on = o.listingId === chosen
          return (
            <label
              key={o.listingId}
              data-testid="plan-saturday-option"
              className={`grid min-h-14 cursor-pointer grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 border bg-white py-1.5 pl-1.5 pr-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${TILE_RADIUS} ${
                on ? 'border-ground shadow-[inset_3px_0_0_#08080A]' : 'border-[#E7E6EB] hover:border-ground/40'
              }`}
            >
              <Thumb option={o} />
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate font-subhead text-[15px] font-semibold text-ink">{o.name}</span>
                <span className="font-subhead text-sm text-charcoal">{[o.area, o.hours].filter(Boolean).join(' · ')}</span>
              </span>
              <input
                type="radio"
                name="plan-saturday"
                value={o.listingId}
                checked={on}
                onChange={() => setChosen(o.listingId)}
                className="size-5 accent-ground"
              />
            </label>
          )
        })}
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          disabled={pending || !chosen}
          onClick={() => {
            const pick = card.options.find((o) => o.listingId === chosen) ?? null
            run('plan', 'planned', () => {
              setPlan(pick)
              setAnnounce(pick ? `Added to Saturday: ${pick.name}.` : 'Added to Saturday.')
            })
          }}
          className={`${TARGET} gap-2 bg-ground px-5 font-subhead text-[15px] font-semibold text-white hover:bg-ground/90 disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
        >
          <CalendarPlus className="size-4" aria-hidden="true" />
          Add to Saturday
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run('skip', 'hidden', () => setAnnounce('Plan Your Saturday is hidden until next week.'))}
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

function Thumb({ option }: { option: SaturdayOption }) {
  if (option.imageSrc) {
    return (
      <span className={`relative block size-[52px] overflow-hidden bg-ground ${TILE_RADIUS}`}>
        <Image src={option.imageSrc} alt="" fill sizes="52px" className="object-cover" />
      </span>
    )
  }
  // No photo: the name's first letter set in type, never a grey icon tile (E3).
  return (
    <span aria-hidden="true" className={`flex size-[52px] items-center justify-center border border-[#E7E6EB] bg-white font-headline text-[22px] text-ink ${TILE_RADIUS}`}>
      {option.name.trim().charAt(0).toUpperCase()}
    </span>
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
