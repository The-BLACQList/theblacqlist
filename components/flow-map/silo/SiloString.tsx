'use client'

import { useEffect, useRef, type ReactNode, type RefObject } from 'react'

import {
  CATEGORY_FAMILIES,
  GOLD,
  SILO_FLOORS,
  businessDisplayName,
  type Point3,
  type SiloBusiness,
} from '@/lib/spend/silo-layout'
import {
  CROWD,
  downFrom,
  upFrom,
  type StepDir,
  type StringMemo,
  type StringModel,
} from '@/lib/spend/silo-string'

import { isPhoneStage } from './clear-area'

/**
 * Ticket 497: the strip that steps along a string, and the names that Whole
 * String puts beside it. Shown in place of the card while a business is picked.
 */

const ARROW = {
  up: 'M10 16V4M4.5 9.5 10 4l5.5 5.5',
  down: 'M10 4v12M4.5 10.5 10 16l5.5-5.5',
} as const

const floorName = (i: number) => SILO_FLOORS[i]?.short ?? ''

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="ps-x" aria-label={label} onClick={onClick}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 5l10 10M15 5L5 15" />
      </svg>
    </button>
  )
}

interface StripProps {
  model: StringModel
  memo: StringMemo
  /** The business the reader is at, or CROWD. */
  stopId: string
  businesses: ReadonlyMap<string, SiloBusiness>
  /** The floor on screen, which riding can take off the stop's own. */
  liveFloor: number
  whole: boolean
  open: boolean
  /** A business tapped that isn't on the string. */
  peek: SiloBusiness | null
  /** Follow a Dollar's count and sentence. */
  trail: { stop: number; count: number; text: string; note: string; onAgain: () => void } | null
  details: ReactNode
  href: string | null
  onGo: (id: string, dir: StepDir) => void
  onOpen: () => void
  onPeekFollow: () => void
  onPeekClose: () => void
  onClear: () => void
}

export function StringStrip(p: StripProps) {
  const { model, memo, stopId } = p

  if (p.peek) {
    return (
      <aside className="ctx ps" aria-label="Another business">
        <div className="ps-head">
          <span
            className="ps-dot"
            style={{ background: CATEGORY_FAMILIES[p.peek.familyIndex]?.color }}
            aria-hidden="true"
          />
          <div className="ps-txt">
            <b>{businessDisplayName(p.peek)}</b>
            <small>{floorName(p.peek.floorIndex)} · Not on This String</small>
          </div>
          <CloseButton label="Back to My String" onClick={p.onPeekClose} />
        </div>
        <div className="ps-row one">
          <button type="button" className="ps-step go" onClick={p.onPeekFollow}>
            <span>
              <b>Follow This String</b>
            </span>
          </button>
        </div>
      </aside>
    )
  }

  const b = stopId === CROWD ? null : (p.businesses.get(stopId) ?? null)
  const floor = b ? b.floorIndex : 0
  // The count matches the button that led here: "2 Businesses", then "1 of 2".
  const cameFrom = memo.up.get(stopId)
  const same = cameFrom
    ? model.downs(cameFrom).filter((id) => p.businesses.get(id)?.floorIndex === floor)
    : []
  const sibs = !b ? [] : same.includes(b.id) ? same : (model.floors.get(floor) ?? [])
  const here = b ? sibs.indexOf(b.id) : -1
  const offString =
    !p.whole &&
    p.liveFloor !== floor &&
    !model.floors.has(p.liveFloor) &&
    !(p.liveFloor === 0 && model.crowd.size > 0)
  // A Live business has no line to another business yet, so it never gets a Down.
  const alone = model.size === 1 && !p.trail
  const listing = p.href ? (
    <a className="ps-step go" href={p.href}>
      <span>
        <b>Open the Listing</b>
      </span>
    </a>
  ) : null

  function step(dir: 'up' | 'down') {
    const next = dir === 'up' ? upFrom(model, memo, stopId) : downFrom(model, memo, stopId)
    if (!next) {
      if (dir === 'down' && p.trail) {
        return (
          <button type="button" className="ps-step go" onClick={p.trail.onAgain}>
            <span>
              <b>Follow Another Dollar</b>
            </span>
          </button>
        )
      }
      if (dir === 'down' && alone && listing) return listing
      return (
        <button type="button" className="ps-step" aria-disabled="true">
          <span>
            <b>{dir === 'up' ? 'String Starts Here' : 'String Ends Here'}</b>
          </span>
        </button>
      )
    }
    const ids = dir === 'up' ? model.ups(stopId) : model.downs(stopId)
    // Going back the way the reader came names that business, however many share its floor.
    const known = (dir === 'up' ? memo.up : memo.down).has(stopId)
    const to = next === CROWD ? null : p.businesses.get(next)
    const name = !to
      ? 'Shoppers'
      : ids.length > 1 && !known
        ? `${ids.length} Businesses`
        : businessDisplayName(to)
    const toFloor = floorName(to?.floorIndex ?? 0)
    const word = dir === 'up' ? 'Up' : 'Down'
    // The gold goes to Down, the way the money travels, until the string ends.
    const lead = dir === 'down' || (!downFrom(model, memo, stopId) && !p.trail && !(alone && listing))
    return (
      <button
        type="button"
        className={`ps-step${lead ? ' go' : ''}`}
        aria-label={
          !to
            ? `${word} to Shoppers`
            : name === businessDisplayName(to)
              ? `${word} to ${toFloor}, ${name}`
              : `${word} to ${toFloor}, ${name}. First, ${businessDisplayName(to)}`
        }
        onClick={() => p.onGo(next, dir)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d={ARROW[dir]} />
        </svg>
        <span>
          <small>
            {word}
            {to ? ` · ${toFloor}` : ''}
          </small>
          <b>{name}</b>
        </span>
      </button>
    )
  }

  const noSteps = alone && model.crowd.size === 0

  return (
    <aside
      className={`ctx ps${p.trail ? ' ps-trail' : ''}`}
      aria-label="The string you’re following"
      data-open={p.open ? '' : undefined}
    >
      <div className="ps-head">
        <span
          className="ps-dot"
          style={{ background: b ? CATEGORY_FAMILIES[b.familyIndex]?.color : GOLD }}
          aria-hidden="true"
        />
        <button type="button" className="ps-txt" aria-expanded={p.open} onClick={p.onOpen}>
          <b>
            {b ? businessDisplayName(b) : 'Shoppers'}
            {b?.isYou && <span className="you-pill">You</span>}
          </b>
          <small>
            {offString
              ? `${floorName(p.liveFloor)}: Not on This String`
              : p.trail
                ? `Stop ${p.trail.stop + 1} of ${p.trail.count} · ${floorName(floor)}`
                : b
                  ? floorName(floor)
                  : 'Where the String Starts'}
          </small>
        </button>
        {sibs.length > 1 && here >= 0 && !p.trail && (
          <button
            type="button"
            className="ps-chip"
            aria-label={`${here + 1} of ${sibs.length} on this floor. Next one`}
            onClick={() => p.onGo(sibs[(here + 1) % sibs.length]!, 'side')}
          >
            {here + 1} of {sibs.length} ›
          </button>
        )}
        <CloseButton label={p.trail ? 'End Trail' : 'Clear String'} onClick={p.onClear} />
      </div>
      {p.trail && !p.whole && <p className="ps-say">{p.trail.text}</p>}
      {p.open && (
        <div className="ps-more">
          {p.details}
          {p.trail && <p>{p.trail.note}</p>}
        </div>
      )}
      {noSteps ? (
        listing && <div className="ps-row one">{listing}</div>
      ) : (
        <div className="ps-row">
          {step('up')}
          {step('down')}
        </div>
      )}
    </aside>
  )
}

/** Puts a place in the tower on the screen, in client pixels. Null behind the eye. */
export type Project = (p: Point3) => { x: number; y: number } | null

export interface ChipStop {
  id: string
  p: Point3
  floor: number
}

/** The camera has settled once the dots move less than this between frames. */
const STILL_PX = 0.7
const STILL_FRAMES = 5
/** Names show by now even if the camera never quite settles. */
const LONGEST_WAIT_MS = 2200
const CHIP_GAP = 4

/** Whole String: one tappable name per floor, beside its dot. */
export function StringChips({
  stops,
  model,
  businesses,
  projectRef,
  onGo,
}: {
  stops: readonly ChipStop[]
  model: StringModel
  businesses: ReadonlyMap<string, SiloBusiness>
  projectRef: RefObject<Project | null>
  onGo: (id: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    let still = 0
    let was: { x: number; y: number }[] = []
    const t0 = performance.now()
    const run = () => {
      raf = requestAnimationFrame(run)
      const root = box.current
      const project = projectRef.current
      const stage = root?.closest('.silo')
      if (!root || !project || !stage) return
      const at = stops.map((s) => project(s.p) ?? { x: -999, y: 0 })
      const moved = at.reduce(
        (n, a, i) => Math.max(n, was[i] ? Math.hypot(a.x - was[i].x, a.y - was[i].y) : 99),
        0
      )
      was = at
      // The names wait for the camera to settle, then stay with their dots.
      if (still < STILL_FRAMES) {
        still = moved < STILL_PX ? still + 1 : 0
        if (still < STILL_FRAMES && performance.now() - t0 < LONGEST_WAIT_MS) return
        still = STILL_FRAMES
      }
      const rect = (sel: string) => stage.querySelector(sel)?.getBoundingClientRect()
      const o = root.getBoundingClientRect()
      const phone = isPhoneStage(innerWidth, innerHeight)
      const rail = phone ? rect('.gauge ol') : undefined
      const railRight = !!rail && rail.left > innerWidth / 2
      const right = (railRight ? rail.left : innerWidth) - 8
      const left = (rail && !railRight ? rail.right : phone ? 0 : 230) + 8
      const top = (phone ? (rect('.hud')?.bottom ?? 0) : 90) + 4
      const low = (phone ? (rect('.ctx')?.top ?? innerHeight) : innerHeight - 40) - 4
      // The buttons themselves: sideways, their row is as wide as the screen.
      const round = phone
        ? Array.from(stage.querySelectorAll('.dock .tools button'), (el) => el.getBoundingClientRect())
            .filter((r) => r.width > 0)
        : []
      const tools = round.length
        ? {
            left: Math.min(...round.map((r) => r.left)),
            right: Math.max(...round.map((r) => r.right)),
            top: Math.min(...round.map((r) => r.top)),
            bottom: Math.max(...round.map((r) => r.bottom)),
          }
        : null
      const els = Array.from(root.children).filter((el): el is HTMLElement => el instanceof HTMLElement)
      const h = els.map((el) => el.offsetHeight)
      // Stacked top to bottom, never on top of each other, all between the bars.
      const ys = at.map((a, i) => Math.max(top, a.y - h[i]! / 2))
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i]!, ys[i - 1]! + h[i - 1]! + CHIP_GAP)
      let floor = low
      for (let i = ys.length - 1; i >= 0; i--) {
        ys[i] = Math.min(ys[i]!, floor - h[i]!)
        floor = ys[i]! - CHIP_GAP
      }
      els.forEach((el, i) => {
        const w = el.offsetWidth
        const dot = at[i]!
        const y = ys[i]!
        // Beside its dot, on the side the string doesn't run through.
        const lean = [at[i - 1], at[i + 1]].reduce((n, a) => n + (a ? a.x - dot.x : 0), 0)
        const onLeft = dot.x - w - 14
        const onRight = dot.x + 14
        const goLeft = (lean > 0 && onLeft >= left) || onRight + w > right
        let x = goLeft ? onLeft : onRight
        // Never under the round buttons.
        const level = !!tools && y + h[i]! > tools.top && y < tools.bottom
        if (level && x + w > tools.left - 8 && x < tools.right + 8) {
          x = tools.left > innerWidth / 2 ? tools.left - w - 8 : tools.right + 8
        }
        x = Math.max(left, Math.min(x, right - w))
        const move = `translate(${(x - o.left).toFixed(1)}px, ${(y - o.top).toFixed(1)}px)`
        if (el.style.transform !== move) el.style.transform = move
        el.classList.add('in')
      })
    }
    run()
    return () => cancelAnimationFrame(raf)
  }, [stops, projectRef])
  return (
    <div className="ps-chips" ref={box}>
      {stops.map((s) => {
        const n = model.floors.get(s.floor)?.length ?? 0
        const b = businesses.get(s.id)
        const many = model.kind === 'pick' && n > 1
        const name = !b ? 'Shoppers' : many ? `${n} ${floorName(s.floor)}` : businessDisplayName(b)
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onGo(s.id)}
            aria-label={
              !b ? 'Go to Shoppers' : `Go to ${businessDisplayName(b)}, ${floorName(s.floor)}`
            }
          >
            {name}
          </button>
        )
      })}
    </div>
  )
}
