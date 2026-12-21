'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react'

import { TUNE_UNTIL } from '@/lib/account/picks'
import { setInterestsAction } from '@/lib/actions/account/setInterests'
import { ONBOARDING_INTERESTS, toggleInterest } from '@/lib/onboarding/interests'
import { cn } from '@/lib/utils'

/**
 * Ticket 387 (My Account round 2): Tune Your Picks. One tap on a chip saves
 * it (setInterestsAction, the whole list each time; Next runs a client's
 * actions one at a time, so the last tap wins). A failed save puts the chip
 * back and says so. At three, See Your New Picks refreshes the page so the
 * picks follow the new interests.
 *
 * Ticket 433: the pages render this at every count, in the same place, so a
 * save (which rewrites the auth cookies and makes Next redraw the page) never
 * unmounts it mid-tap: "3 or more" really means more. A member who arrives
 * with 3 or more sees one Your Interests row with Change, which opens the
 * chips again; Done closes them. Founder pick 2026-12-20.
 */
export function TuneChips({ initial }: { initial: string[] }) {
  const [picked, setPicked] = useState<string[]>(initial)
  const saved = useRef<string[]>(initial)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const [refreshing, startRefresh] = useTransition()
  const router = useRouter()
  const done = picked.length >= TUNE_UNTIL
  // Closed only for a member who arrives with enough; useState keeps it open
  // across the redraw that follows each save.
  const [open, setOpen] = useState(initial.length < TUNE_UNTIL)
  const [reopened, setReopened] = useState(false)
  const [changed, setChanged] = useState(false)
  const chipsRef = useRef<HTMLUListElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const focusTo = useRef<'chips' | 'change' | null>(null)

  useEffect(() => {
    if (focusTo.current === 'chips') chipsRef.current?.querySelector('button')?.focus()
    if (focusTo.current === 'change') changeRef.current?.focus()
    focusTo.current = null
  }, [open])

  function toggle(slug: string) {
    const next = toggleInterest(picked, slug)
    setPicked(next)
    setChanged(true)
    setError(null)
    startTransition(async () => {
      const r = await setInterestsAction(next)
      if ('error' in r) {
        setPicked(saved.current)
        setError(r.error)
      } else {
        saved.current = r.interests
      }
    })
  }

  if (!open) {
    return (
      <section
        aria-labelledby="tune-heading"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[6px] border border-hairline bg-white p-5 md:px-7"
      >
        <div className="min-w-0">
          <h2 id="tune-heading" className="flex items-center gap-2 font-subhead text-base font-semibold text-ink">
            <SlidersHorizontal className="size-5 text-amber-700" aria-hidden="true" />
            Your Interests
          </h2>
          <p className="mt-1 font-body text-sm text-charcoal">{interestSummary(picked)}</p>
        </div>
        <button
          ref={changeRef}
          type="button"
          aria-expanded={false}
          onClick={() => {
            focusTo.current = 'chips'
            setReopened(true)
            setOpen(true)
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-charcoal/30 bg-white px-4 font-subhead text-sm font-semibold text-ink hover:border-brand-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-1"
        >
          Change
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </section>
    )
  }

  return (
    <section
      aria-labelledby="tune-heading"
      className="rounded-[6px] border border-hairline bg-white p-5 md:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="tune-heading" className="flex items-center gap-2 font-headline text-[24px] leading-tight text-ink">
            <SlidersHorizontal className="size-5 text-amber-700" aria-hidden="true" />
            Tune Your Picks
          </h2>
          <p id="tune-hint" className="mt-1 font-body text-sm text-charcoal">
            Pick {TUNE_UNTIL} or more and your picks follow what you like.
          </p>
        </div>
        <p
          className={cn(
            'rounded-full px-3 py-1 font-subhead text-xs font-semibold',
            done ? 'bg-brand-black text-gold' : 'border border-hairline text-charcoal'
          )}
        >
          {done ? `${picked.length} Picked` : `${picked.length} of ${TUNE_UNTIL} Picked`}
        </p>
      </div>

      <ul id="tune-chips" ref={chipsRef} aria-describedby="tune-hint" className="mt-5 flex list-none flex-wrap gap-2 p-0 m-0">
        {ONBOARDING_INTERESTS.map((i) => {
          const on = picked.includes(i.slug)
          return (
            <li key={i.slug}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(i.slug)}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 font-subhead text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-1',
                  on
                    ? 'border-brand-black bg-brand-black text-gold'
                    : 'border-charcoal/30 bg-white text-ink hover:border-brand-black'
                )}
              >
                {on && <Check className="size-4" aria-hidden="true" />}
                {i.label}
              </button>
            </li>
          )
        })}
      </ul>

      {error && (
        <p role="alert" className="mt-3 font-body text-sm text-red-700">
          {error}
        </p>
      )}
      <div role="status" className="empty:hidden">
        {done && changed && !error && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="font-body text-sm text-charcoal">Saved. Your picks now follow what you like.</p>
            <button
              type="button"
              onClick={() => startRefresh(() => router.refresh())}
              disabled={refreshing}
              className="inline-flex min-h-11 items-center rounded-[3px] bg-gold px-5 font-subhead text-sm font-semibold text-brand-black hover:bg-light-gold disabled:opacity-60"
            >
              See Your New Picks
            </button>
          </div>
        )}
      </div>
      {reopened && (
        <div className="mt-5">
          <button
            type="button"
            aria-expanded={true}
            aria-controls="tune-chips"
            onClick={() => {
              focusTo.current = 'change'
              setOpen(false)
            }}
            className="inline-flex min-h-11 items-center rounded-full border border-charcoal/30 bg-white px-5 font-subhead text-sm font-semibold text-ink hover:border-brand-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-1"
          >
            Done
          </button>
        </div>
      )}
    </section>
  )
}

/** "Food & Dining, Beauty & Grooming +2": the first two picked, then how many more. */
export function interestSummary(slugs: readonly string[]): string {
  const labels = slugs.flatMap((slug) => ONBOARDING_INTERESTS.find((i) => i.slug === slug)?.label ?? [])
  if (labels.length === 0) return 'None Picked Yet'
  const shown = labels.slice(0, 2).join(', ')
  return labels.length > 2 ? `${shown} +${labels.length - 2}` : shown
}
