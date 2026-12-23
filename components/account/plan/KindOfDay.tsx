'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'

import { CARD_RADIUS, FOCUS_RING, PILL_RADIUS, TARGET, TILE_RADIUS } from '@/components/account/refresh/look'
import { PACES, type Choice, type Half, type OfferedKind, type Pace } from '@/lib/account/dayKinds'

const link = `${TARGET} gap-1.5 font-subhead text-base font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`
const heading = 'font-headline text-2xl leading-tight text-ink outline-none'
const tile = `grid min-h-16 min-w-0 content-center gap-0.5 border border-[#85838A] bg-white px-3 py-2.5 text-left hover:border-ground ${TILE_RADIUS} ${FOCUS_RING}`

const HALVES: Record<Half, { label: string; sub: string }> = {
  night: { label: 'Night', sub: 'Dinner, Then a Show or Drinks' },
  day: { label: 'Day', sub: 'Something to See and Lunch' },
}

/**
 * Ticket 476 (founder 12-23): Pick a Kind of Day. Two taps: the kind, then
 * the pace (a date's pace screen also has Day or Night, one already chosen).
 * Only kinds the area can fill on this date are offered. Focus goes to each
 * question as it opens; Back returns to the kind just tapped.
 */
export function KindOfDay({
  kinds,
  times,
  replaces,
  arrived,
  onPick,
  onQuick,
  onClose,
}: {
  kinds: readonly OfferedKind[]
  /** "10 AM to 6 PM", when the member picked their own times. */
  times: string | null
  /** There are stops below that a pick replaces. */
  replaces: boolean
  /** Opened with the page, so the page's own heading is read first. */
  arrived: boolean
  onPick: (choice: Choice, pace: Pace) => void
  /** Null when there is no time left in the day for a quick plan. */
  onQuick: (() => void) | null
  onClose: () => void
}) {
  const [kind, setKind] = useState<OfferedKind | null>(null)
  const [half, setHalf] = useState<Half>('night')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const tiles = useRef(new Map<string, HTMLButtonElement>())
  const back = useRef<string | null>(null)
  const still = useRef(arrived)
  const step = kind ? 'pace' : 'kind'

  useEffect(() => {
    if (still.current) {
      still.current = false
      return
    }
    const from = back.current
    back.current = null
    const to = from ? tiles.current.get(from) : headingRef.current
    ;(to ?? headingRef.current)?.focus()
  }, [step])

  return (
    <section aria-labelledby="plan-kind-heading" className={`grid gap-4 border border-[#E7E6EB] bg-white p-4 md:p-6 ${CARD_RADIUS}`} data-testid="plan-ask">
      <div className="grid gap-1">
        <h2 id="plan-kind-heading" ref={headingRef} tabIndex={-1} className={heading} data-testid="plan-kind-heading">
          {kind ? 'How Full Should It Be?' : 'What Kind of Day Would You Like?'}
        </h2>
        {kind ? (
          <p className="font-subhead text-base text-charcoal">{kind.label}</p>
        ) : (
          times && kinds.length > 0 && <p className="font-subhead text-base text-charcoal">For {times}, the times you picked.</p>
        )}
        {replaces && <p className="font-subhead text-sm text-charcoal">Your pick replaces the stops below.</p>}
      </div>

      {!kind && kinds.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 md:grid-cols-4">
          {kinds.map((k) => (
            <li key={k.key} className="grid min-w-0">
              <button
                type="button"
                ref={(el) => {
                  if (el) tiles.current.set(k.key, el)
                  else tiles.current.delete(k.key)
                }}
                onClick={() => {
                  setHalf(k.halves[0] ?? 'night')
                  setKind(k)
                }}
                className={tile}
                data-testid="plan-kind-choice"
                data-kind={k.key}
              >
                <span className="font-subhead text-base font-semibold text-ink">{k.label}</span>
                <span className="font-subhead text-sm text-charcoal">{k.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!kind && kinds.length === 0 && (
        <p className="font-subhead text-base text-ink" data-testid="plan-kind-none">
          {times
            ? `We don't have enough places near you to fill a kind of day for ${times}. Try other times or another date.`
            : "We don't have enough places near you to fill a kind of day on this date yet."}
        </p>
      )}

      {kind && kind.halves.length > 0 && (
        <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
          <legend className="mb-1 font-subhead text-base font-semibold text-ink">Day or Night</legend>
          <div className="grid grid-cols-2 gap-2">
            {[...kind.halves].reverse().map((x) => {
              const on = x === half
              return (
                <label
                  key={x}
                  className={`grid min-h-16 min-w-0 cursor-pointer content-center gap-0.5 bg-white px-3 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${TILE_RADIUS} ${
                    on ? 'border-2 border-ground' : 'border border-[#85838A] hover:border-ground'
                  }`}
                  data-testid="plan-kind-half"
                  data-half={x}
                >
                  <input type="radio" name="plan-kind-half" value={x} checked={on} onChange={() => setHalf(x)} className="sr-only" />
                  <span className="flex items-center gap-1.5 font-subhead text-base font-semibold text-ink">
                    {on && <span aria-hidden="true" className="mb-1 inline-block h-[5px] w-[10px] -rotate-45 border-b-2 border-l-2 border-current" />}
                    {HALVES[x].label}
                  </span>
                  <span className="font-subhead text-sm text-charcoal">{HALVES[x].sub}</span>
                </label>
              )
            })}
          </div>
        </fieldset>
      )}
      {kind && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="plan-kind-heading">
          {PACES.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => onPick(kind.halves.length ? { kind: kind.key, half } : { kind: kind.key }, p.key)}
              className={tile}
              data-testid="plan-kind-pace"
              data-pace={p.key}
            >
              <span className="font-subhead text-base font-semibold text-ink">{p.label}</span>
              <span className="font-subhead text-sm text-charcoal">{p.sub}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        {kind ? (
          <button
            type="button"
            onClick={() => {
              back.current = kind.key
              setKind(null)
            }}
            className={link}
            data-testid="plan-kind-back"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </button>
        ) : (
          <>
            {onQuick && (
              <p className="flex flex-wrap items-center gap-x-2 font-subhead text-base text-charcoal">
                {kinds.length > 0 && 'Not Sure?'}
                <button
                  type="button"
                  onClick={onQuick}
                  className={
                    kinds.length > 0
                      ? link
                      : `${TARGET} bg-ground px-5 font-subhead text-base font-semibold text-white hover:bg-ground/90 ${PILL_RADIUS} ${FOCUS_RING}`
                  }
                  data-testid="plan-kind-quick"
                >
                  Quick Plan from What I Like
                </button>
              </p>
            )}
            <button type="button" onClick={onClose} className={link} data-testid="plan-kind-close">
              <X className="size-4" aria-hidden="true" />
              Close
            </button>
          </>
        )}
      </div>
    </section>
  )
}
