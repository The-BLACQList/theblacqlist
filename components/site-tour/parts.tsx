'use client'

import { useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'

import { prefersReducedMotion } from '@/components/tour/spotlight'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { SITE_TOUR_ANSWERS, SITE_TOUR_BUTTONS, SITE_TOUR_QUESTION } from '@/lib/site-tour/copy'
import type { CaptionMode } from '@/lib/site-tour/layout'
import { MOTION } from '@/lib/site-tour/motion'
import { cn } from '@/lib/utils'

export function Arrow() {
  return (
    <svg className="blq-tour-arrow" viewBox="0 0 22 14" aria-hidden="true">
      <path d="M0 7h20M14 1l6 6-6 6" />
    </svg>
  )
}

function Cross() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="blq-tour-cross">
      <path d="M2 2l12 12M14 2L2 14" />
    </svg>
  )
}

export function SiteTourClose({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className="blq-tour-x" aria-label={label} onClick={onClick}>
      <Cross />
    </button>
  )
}

/** The full-screen dark card between chapters. The opening is `SiteTourIntro`. */
export function SiteTourTitleCard({
  titleRef,
  eyebrow,
  title,
  onNext,
}: {
  titleRef: Ref<HTMLHeadingElement>
  eyebrow?: string
  title: string
  onNext?: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="blq-tour-title"
      className="blq-tour-full blq-tour-card-title"
    >
      <GoldBrandMark className="blq-tour-mark" />
      {eyebrow && <p className="blq-tour-eyebrow">{eyebrow}</p>}
      <h2 id="blq-tour-title" ref={titleRef} tabIndex={-1}>
        {title}
      </h2>
      {onNext && (
        <button type="button" className="blq-tour-btn is-quiet" onClick={onNext}>
          {SITE_TOUR_BUTTONS.next}
        </button>
      )}
    </div>
  )
}

/**
 * The opening ("Welcome to The BLACQList") and the question, as one screen
 * (353). It stays mounted from one to the other, so the dark never lifts: the
 * question's glass sits under the opening's dark from the first frame, and the
 * dark fades off it. The gold mark is one node that glides to its new place,
 * and only the words change.
 */
export function SiteTourIntro({
  titleRef,
  opening,
  opener,
  turning,
  steady,
  onAnswer,
}: {
  titleRef: Ref<HTMLHeadingElement>
  /** The opening is up; false once it is the question. */
  opening: boolean
  /** The opening's words. */
  opener: string
  /** The opening's words are easing out. */
  turning: boolean
  /** Back from a step: no fade in, as the step's dim is already up. */
  steady: boolean
  onAnswer: (answer: 'owner' | 'shopper' | 'notNow') => void
}) {
  const mark = useRef<HTMLDivElement>(null)
  const from = useRef<DOMRect | null>(null)

  // Where the mark sat on the opening, read as its words ease out (its rise
  // finished long before).
  useLayoutEffect(() => {
    if (turning && mark.current) from.current = mark.current.getBoundingClientRect()
  }, [turning])

  // On the question, the mark starts where it was and glides to its place.
  useLayoutEffect(() => {
    const el = mark.current
    const was = from.current
    from.current = null
    if (opening || !el || !was || prefersReducedMotion()) return
    const now = el.getBoundingClientRect()
    const dx = was.left - now.left
    const dy = was.top - now.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
      duration: MOTION.introTurn,
      easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
    })
  }, [opening])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="blq-tour-title"
      className={cn(
        'blq-tour-full blq-tour-intro',
        opening ? 'is-opening' : 'is-asking',
        turning && 'is-turning',
        steady && 'is-steady'
      )}
    >
      <div className="blq-tour-intro-glass" aria-hidden="true" />
      <div className="blq-tour-intro-dark" aria-hidden="true" />
      <div className="blq-tour-intro-in">
        <div ref={mark} className="blq-tour-intro-mark">
          <GoldBrandMark className="blq-tour-mark" />
        </div>
        {opening ? (
          <div key="opening" className="blq-tour-intro-words">
            <h2 id="blq-tour-title" ref={titleRef} tabIndex={-1}>
              {opener}
            </h2>
          </div>
        ) : (
          <div key="question" className="blq-tour-intro-words">
            <h2 id="blq-tour-title" ref={titleRef} tabIndex={-1}>
              {SITE_TOUR_QUESTION}
            </h2>
            <button type="button" className="blq-tour-answer" onClick={() => onAnswer('owner')}>
              {SITE_TOUR_ANSWERS.owner}
              <Arrow />
            </button>
            <button type="button" className="blq-tour-answer" onClick={() => onAnswer('shopper')}>
              {SITE_TOUR_ANSWERS.shopper}
              <Arrow />
            </button>
            <button type="button" className="blq-tour-btn is-quiet" onClick={() => onAnswer('notNow')}>
              {SITE_TOUR_ANSWERS.notNow}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export type CardAction = 'back' | 'next' | 'example' | 'go' | 'other'

export interface CardButton {
  label: string
  kind: 'plain' | 'go'
  action: CardAction
}

/** The step and end cards. One set of nodes across steps, so focus survives. */
export function SiteTourCard({
  ref,
  titleRef,
  textKey,
  mode,
  modal,
  barInUse,
  isEnd,
  count,
  title,
  body,
  note,
  buttons,
  onAction,
  onEnd,
}: {
  ref: Ref<HTMLDivElement>
  titleRef: Ref<HTMLHeadingElement>
  /** A new step's words ease in again while the card stays (340). */
  textKey: string
  mode: CaptionMode
  modal: boolean
  barInUse: boolean
  isEnd: boolean
  count: string | null
  title: string
  body: string
  note?: string
  buttons: readonly CardButton[]
  onAction: (action: CardAction) => void
  /** Absent on the end card, which has only its two ways on. */
  onEnd?: () => void
}) {
  // The same nodes stay, so focus on the title survives (Cue's answer reads
  // it); only the ease-in starts again for each step's words.
  const text = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = text.current
    if (!el) return
    el.style.animation = 'none'
    void el.offsetWidth
    el.style.removeProperty('animation')
  }, [textKey])
  let mark: ReactNode = null
  if (isEnd) mark = <GoldBrandMark className="blq-tour-end-mark" />
  else if (count) mark = <p className="blq-tour-count">{count}</p>
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal={modal}
      aria-labelledby="blq-tour-title"
      aria-describedby="blq-tour-body"
      className={cn(
        'blq-tour-card',
        mode === 'bar' ? 'is-bar-mode' : `is-${mode}`,
        isEnd && 'is-end',
        barInUse && 'is-typing'
      )}
    >
      <div className="blq-tour-text" ref={text}>
        {mark}
        <h2 id="blq-tour-title" ref={titleRef} tabIndex={-1}>
          {title}
        </h2>
        <p id="blq-tour-body" className="blq-tour-body">
          {body}
        </p>
        {note && <p className="blq-tour-note">{note}</p>}
      </div>
      <div className="blq-tour-btns">
        {onEnd && (
          <button type="button" className="blq-tour-btn is-quiet is-end-tour" onClick={onEnd}>
            {SITE_TOUR_BUTTONS.end}
          </button>
        )}
        {buttons.map((button) => (
          <button
            key={button.label}
            type="button"
            className={cn('blq-tour-btn', button.kind === 'go' && 'is-go')}
            onClick={() => onAction(button.action)}
          >
            {button.label}
            {button.kind === 'go' && <Arrow />}
          </button>
        ))}
      </div>
    </div>
  )
}

export function SiteTourPrompt({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null)
  // Clear of what is already there: above Ask Cue on a phone (and above Enter
  // The Collective), beside The Collective's panel on a computer. They move, so
  // look again.
  useEffect(() => {
    const place = () => {
      const el = ref.current
      if (!el) return
      const set = (name: string, px: number | null) => {
        if (px === null) el.style.removeProperty(name)
        else el.style.setProperty(name, `${Math.round(px)}px`)
      }
      const shown = (selector: string) => {
        const found = document.querySelector(selector)
        if (!found || getComputedStyle(found).visibility === 'hidden') return null
        const rect = found.getBoundingClientRect()
        return rect.height > 0 ? rect : null
      }
      const under = [shown("[data-assistant='on']"), shown('.silo .silo-enter')]
        .filter((rect) => rect !== null)
        .filter((rect) => rect.top > window.innerHeight / 3 && rect.top < window.innerHeight)
        .map((rect) => window.innerHeight - rect.top + 12)
      set('--blq-tour-prompt-bottom', under.length > 0 ? Math.max(...under) : null)
      const panel = shown('.silo aside.ctx')
      const beside = panel && panel.left > window.innerWidth / 2
      set('--blq-tour-prompt-right', beside ? window.innerWidth - panel.left + 12 : null)
    }
    place()
    const timer = window.setInterval(place, 250)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <aside ref={ref} className="blq-tour-prompt" aria-label={SITE_TOUR_BUTTONS.take}>
      <button type="button" className="blq-tour-prompt-go" onClick={onOpen}>
        <GoldBrandMark className="blq-tour-prompt-mark" />
        {SITE_TOUR_BUTTONS.take}
      </button>
      <button
        type="button"
        className="blq-tour-prompt-x"
        aria-label="Close"
        onClick={onClose}
      >
        <Cross />
      </button>
    </aside>
  )
}

/** Dark everywhere but the light, with the ring around it. */
export function SiteTourScrim({
  scrimRef,
  ringRef,
  clipRef,
  veilRef,
  shade,
  open,
}: {
  scrimRef: Ref<SVGPathElement>
  ringRef: Ref<SVGPathElement>
  clipRef: Ref<SVGRectElement>
  /** Shade over the light's openings: it fades out as the light opens. */
  veilRef: Ref<SVGPathElement>
  shade: boolean
  /** The light is open: the veil fades away and the ring fades in. */
  open: boolean
}) {
  return (
    <svg className={cn('blq-tour-scrim', open && 'is-open')} aria-hidden="true">
      <clipPath id="blq-tour-clear">
        <rect ref={clipRef} />
      </clipPath>
      {shade && <path ref={scrimRef} className="blq-tour-shade" fillRule="evenodd" />}
      {shade && <path ref={veilRef} className="blq-tour-veil" />}
      <path ref={ringRef} className="blq-tour-ring" clipPath="url(#blq-tour-clear)" />
    </svg>
  )
}
