'use client'

import { useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Heart } from 'lucide-react'

import { TuneFrame } from '@/components/discovery/tune/TuneFrame'
import { DiscoverTuneContext, useDiscoverTune } from '@/components/discovery/tune/tuneContext'
import { slideBy, useScrollEnds } from '@/components/discovery/useScrollEnds'
import { TUNE_UNTIL } from '@/lib/account/picks'
import { setInterestsAction } from '@/lib/actions/account/setInterests'
import { latestSaver } from '@/lib/discover/latestSaver'
import { ALL_INTERESTS, toggleInterest } from '@/lib/onboarding/interests'
import { cn } from '@/lib/utils'

/**
 * Tune Your Discover (ticket 444): a member's interests, shared by the chips,
 * the place line's Edit button and the category chips.
 *
 * Every save rewrites the sign-in cookies, which makes Next redraw the page
 * with rows that fit the new interests. This stays mounted through that, so the
 * chips, their scroll and the focus don't move (the ticket 433 lesson).
 */
export function DiscoverTune({
  initial,
  browsing,
  children,
}: {
  initial: string[]
  /** All Businesses with nothing searched or filtered. Tuning steps aside for anything else. */
  browsing: boolean
  children: ReactNode
}) {
  const [picked, setPicked] = useState<readonly string[]>(initial)
  const [atRest, setAtRest] = useState<readonly string[]>(initial)
  // Decided on arrival and kept for the visit, so the chips don't fold under
  // someone's finger at the third tap.
  const [arrivedShort] = useState(initial.length < TUNE_UNTIL)
  const [editing, setEditing] = useState(false)
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [save] = useState(() =>
    latestSaver<readonly string[]>(initial, (list) => setInterestsAction([...list]), {
      saved: () => setSaved(true),
      back: (list, why) => {
        setPicked(list)
        setError(why)
      },
    })
  )

  const tuning = arrivedShort && browsing

  function toggle(slug: string) {
    const next = toggleInterest(picked, slug)
    setPicked(next)
    setTouched(true)
    setSaved(false)
    setError(null)
    void save(next)
  }

  return (
    <DiscoverTuneContext
      value={{
        picked,
        settled: editing ? atRest : picked,
        tuning,
        open: tuning || editing,
        touched,
        error,
        saved,
        toggle,
        setEditing: (open) => {
          setAtRest(picked)
          setEditing(open)
        },
      }}
    >
      {children}
    </DiscoverTuneContext>
  )
}

const labelOf = (slug: string) => ALL_INTERESTS.find((i) => i.slug === slug)?.label ?? slug

/** "Food & Dining", "Food & Dining, Health & Wellness", or the first two and "+N". */
function shortNames(slugs: readonly string[]): string {
  const two = slugs.slice(0, 2).map(labelOf).join(', ')
  return slugs.length > 2 ? `${two} +${slugs.length - 2}` : two
}

/**
 * The interests part of the place line. All of it is one button. Away while the
 * chips are open on arrival, so the first tap can't make the line taller and
 * push the chips down.
 */
export function InterestsPart() {
  const tune = useDiscoverTune()
  if (!tune || tune.tuning || (tune.picked.length === 0 && !tune.touched)) return null
  const { picked, open, setEditing } = tune
  const count = picked.length === 0 ? 'No Interests' : `${picked.length} ${picked.length === 1 ? 'Interest' : 'Interests'}`
  const word = open ? 'Done' : 'Edit'
  const act = (
    <span className="font-semibold text-amber underline underline-offset-[3px] group-hover:text-brand-black">{word}</span>
  )

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="tune-discover"
      onClick={() => setEditing(!open)}
      className="group order-last flex min-h-11 min-w-0 basis-full items-center gap-1.5 rounded-sm text-left font-subhead text-sm text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber md:order-none md:flex-1 md:basis-0"
    >
      <Heart className="size-[18px] shrink-0 text-amber" aria-hidden="true" />
      <span className="sr-only">
        {picked.length === 0 ? 'No Interests' : `Your ${count}: ${picked.map(labelOf).join(', ')}`}. {word}
      </span>
      {/* The names when they fit, else the count. The names sit over the count
          in a box one line tall. Too wide, they wrap to a second line, which is
          out of sight, and the count shows. */}
      <span aria-hidden="true" className="relative h-[1.5em] min-w-0 flex-1 overflow-hidden leading-[1.5]">
        <span className="absolute inset-0 whitespace-nowrap">
          <span className="font-semibold">{count}</span> · {act}
        </span>
        {picked.length > 0 && (
          <span className="relative flex flex-wrap">
            <span className="h-[1.5em] w-0" />
            <span className="min-w-full whitespace-nowrap bg-white">
              <span className="font-semibold">{shortNames(picked)}</span> · {act}
            </span>
          </span>
        )}
      </span>
    </button>
  )
}

const arrow =
  'inline-flex size-11 items-center justify-center rounded-full border border-[#85838A] bg-white text-brand-black hover:bg-[#F4F4F7]'

/** The chips: one line that scrolls sideways, with arrows for a mouse. */
export function TuneBox() {
  const tune = useDiscoverTune()
  if (!tune?.open) return null
  return (
    <TuneFrame count={tune.picked.length}>
      <TuneChipLine picked={tune.picked} toggle={tune.toggle} />
      {tune.error && (
        <p role="alert" className="mt-3 font-body text-base text-[#9E2A2A]">
          {tune.error}
        </p>
      )}
      <p role="status" className="sr-only">
        {tune.saved && 'Saved. This page now fits what you picked.'}
      </p>
    </TuneFrame>
  )
}

/** The keyboard only: a browser leaves a chip half out of the line when it takes focus. A tap never moves the line. */
function bringIntoView({ currentTarget }: FocusEvent<HTMLButtonElement>) {
  if (currentTarget.matches(':focus-visible')) currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function TuneChipLine({ picked, toggle }: { picked: readonly string[]; toggle: (slug: string) => void }) {
  const line = useRef<HTMLUListElement>(null)
  const can = useScrollEnds(line)
  const move = (direction: 1 | -1) => {
    if (line.current) slideBy(line.current, direction * line.current.clientWidth * 0.7)
  }

  return (
    <div className="relative -mx-4 mt-2 md:-mx-6">
      <ul
        ref={line}
        role="list"
        aria-describedby="tune-discover-hint"
        className="flex scroll-px-6 gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] md:scroll-px-20 md:px-6 [&::-webkit-scrollbar]:hidden"
      >
        {ALL_INTERESTS.map(({ slug, label }) => {
          const on = picked.includes(slug)
          return (
            <li key={slug} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(slug)}
                onFocus={bringIntoView}
                className={cn(
                  // On, the tick and its gap take the room the sides give up, so a chip never changes width.
                  'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border font-subhead text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground',
                  on
                    ? 'border-ground bg-ground px-[9px] text-gold'
                    : 'border-[#85838A] bg-white px-5 text-brand-black hover:border-ground'
                )}
              >
                {on && <Check className="size-4" aria-hidden="true" />}
                {label}
              </button>
            </li>
          )
        })}
      </ul>
      {/* For a mouse. The keyboard walks the chips themselves, and the line follows. */}
      <div className={cn('absolute inset-y-0 left-0 hidden items-center bg-white pr-2 pl-6', can.back && 'md:flex')}>
        <button type="button" tabIndex={-1} aria-label="Back in Interests" onClick={() => move(-1)} className={arrow}>
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className={cn('absolute inset-y-0 right-0 hidden items-center bg-white pr-6 pl-2', can.next && 'md:flex')}>
        <button type="button" tabIndex={-1} aria-label="Next in Interests" onClick={() => move(1)} className={arrow}>
          <ArrowRight className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
