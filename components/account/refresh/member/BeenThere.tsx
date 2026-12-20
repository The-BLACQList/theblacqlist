'use client'

import { useEffect, useState, useTransition } from 'react'
import { Check } from 'lucide-react'

import { actionName, FOCUS_RING, PILL_RADIUS, TARGET } from '@/components/account/refresh/look'
import { beenThereAction } from '@/lib/actions/account/beenThere'

/** Fallback for clearing the stamp's one animation when animationend never fires (reduced motion). */
const STAMP_MS = 600

/**
 * Ticket 413 (G1): Been There, a quiet tap on a weekly pick. Untried, it reads
 * "Been There?" (or "Been There" on the hero); tried, it is a flat stamp with
 * the day: "Been There · Dec 12". Tapping the stamp takes it off again.
 *
 * Creative D4: a real button whose pressed state is announced, and a new stamp
 * announced once, through a live region that starts empty. R6: only the stamp
 * just tapped animates, once; stamps that load with the page are static.
 * R7: ink, white and gold only, never red and green.
 */
export function BeenThere({
  listingId,
  name,
  pickWeek,
  stamp: saved,
  tone = 'light',
  ask = false,
}: {
  listingId: string
  name: string
  pickWeek: string
  stamp: string | null
  /** "photo" sits on the hero's scrim; "light" on white or #F4F4F7. */
  tone?: 'light' | 'photo'
  /** The record's untried wording: "Been There?". */
  ask?: boolean
}) {
  // Null until they tap; then what they tapped, against the saved stamp it
  // replaced. Once the page catches up (saved changes), saved wins again.
  const [mine, setMine] = useState<{ stamp: string | null; over: string | null } | null>(null)
  const [justStamped, setJustStamped] = useState(false)
  // Starts empty: the region reports a change, never the state the page loaded with.
  const [announce, setAnnounce] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const stamp = mine && mine.over === saved ? mine.stamp : saved

  useEffect(() => {
    if (!justStamped) return
    const t = setTimeout(() => setJustStamped(false), STAMP_MS)
    return () => clearTimeout(t)
  }, [justStamped])

  function onTap() {
    const on = stamp === null
    setError('')
    startTransition(async () => {
      const result = await beenThereAction({ listingId, pickWeek, on })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setMine({ stamp: result.stamp, over: saved })
      setJustStamped(on)
      setAnnounce(on ? `Been There, ${name}, stamped ${result.stamp}.` : `Stamp taken off ${name}.`)
    })
  }

  const look =
    stamp !== null
      ? tone === 'photo'
        ? 'border-2 border-white bg-white text-ground'
        : 'border-2 border-ground bg-white text-ground'
      : tone === 'photo'
        ? 'border border-white/70 bg-ground/40 text-white hover:bg-ground/60'
        : 'border border-ground/30 bg-white text-ink hover:border-ground'

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        aria-pressed={stamp !== null}
        aria-label={actionName('Been There', stamp ? `${name}, ${stamp}` : name)}
        disabled={pending}
        onClick={onTap}
        data-testid="been-there"
        data-stamped={stamp !== null}
        className={`${TARGET} gap-1.5 px-4 font-subhead text-[15px] font-semibold disabled:opacity-70 ${PILL_RADIUS} ${look} ${FOCUS_RING}`}
      >
        {stamp !== null ? (
          <span
            className={`inline-flex items-center gap-1.5 ${justStamped ? 'blacq-stamp-in' : ''}`}
            onAnimationEnd={() => setJustStamped(false)}
          >
            <Check className="size-4" aria-hidden="true" />
            Been There · {stamp}
          </span>
        ) : (
          <>
            <Check className="size-4" aria-hidden="true" />
            {ask ? 'Been There?' : 'Been There'}
          </>
        )}
      </button>
      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
      {error && (
        <span role="alert" className={`font-subhead text-sm ${tone === 'photo' ? 'text-white' : 'text-charcoal'}`}>
          {error}
        </span>
      )}
    </span>
  )
}
