'use client'

import { forwardRef, type CSSProperties, type ReactNode } from 'react'

import {
  CATEGORY_FAMILIES,
  LEVEL_COLORS,
  LEVEL_KEYS,
  FALLBACK_FAMILY_INDEX,
  GOLD,
  NOT_TRACKED_TEXT,
  SILO_FLOORS,
  businessDisplayName,
  businessFiguresText,
  floorSpokenLabel,
  floorValueText,
  SPENT_HELD_SENTENCE,
  gapKinds,
  formatDollars,
  type ColorBy,
  type SiloBusiness,
  type SiloFloor,
  type SiloGap,
} from '@/lib/spend/silo-layout'
import { LEVEL_META } from '@/lib/listings/levels'
import { TICKER_ROWS } from '@/lib/spend/collective-demo'
import { FloorIcon } from './floor-icons'

/**
 * The HUD panels around the Collective (tickets 167 and 171): gauge,
 * legend, ticker, context card and key map. Presentational only;
 * SiloExperience owns state.
 */

// ─── Icons (round 17) ────────────────────────────────────────────────────────

const IC_X = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
)

const IC_GAP = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeDasharray="3 2.5"
    aria-hidden="true"
  >
    <rect x="4" y="4" width="16" height="16" rx="2" />
  </svg>
)

const COLOR_ICONS: Record<ColorBy, React.ReactNode> = {
  category: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="8" cy="8" r="3.4" fill="#86C95A" />
      <circle cx="16" cy="8" r="3.4" fill="#C08BFF" />
      <circle cx="8" cy="16" r="3.4" fill="#F08A4B" />
      <circle cx="16" cy="16" r="3.4" fill="#43C9B8" />
    </svg>
  ),
  level: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 5.5h16M6 10h12M8 14.5h8M10 19h4" />
    </svg>
  ),
  gold: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 6.8v10.4M14.6 9.4c-.5-.9-1.5-1.3-2.6-1.3-1.4 0-2.4.8-2.4 1.8 0 2.6 5.2 1.5 5.2 4.1 0 1-1 1.8-2.6 1.8-1.2 0-2.2-.5-2.7-1.4" />
    </svg>
  ),
}

const COLOR_LABELS: Record<ColorBy, string> = {
  category: 'Color by kind of business',
  level: 'Color by role',
  gold: 'Color all gold',
}

// ─── Gauge ───────────────────────────────────────────────────────────────────

interface GaugeProps {
  floors: readonly SiloFloor[]
  counts: readonly number[]
  /** Gaps per floor (round 17's pink squares). */
  gaps: readonly number[]
  currentFloor: number | null
  youFloors: ReadonlySet<number>
  onPick: (floor: number) => void
  /** Ticket 497: how many of the string's stops sit on each floor, and the pick's floor. */
  string?: { counts: readonly number[]; pickFloor: number } | null
}

function stringFloorLabel(f: SiloFloor, n: number): string {
  if (n === 0) return `${f.short}, not on this string`
  if (f.index === 0) return `${f.short}, where this string starts`
  return `${f.short}, ${n} ${n === 1 ? 'business' : 'businesses'} on this string`
}

export function SiloGauge({
  floors,
  counts,
  gaps,
  currentFloor,
  youFloors,
  onPick,
  string = null,
}: GaugeProps) {
  const lit = string ? floors.filter((f) => (string.counts[f.index] ?? 0) > 0) : []
  const span =
    lit.length > 0
      ? ({
          '--from': Math.min(...lit.map((f) => f.index)),
          '--to': Math.max(...lit.map((f) => f.index)),
        } as CSSProperties)
      : undefined
  return (
    <nav className="gauge" aria-label="Floors">
      <ol style={span} data-string={string ? '' : undefined}>
        {floors.map((f) => {
          const g = gaps[f.index] ?? 0
          const gapText = g > 0 ? `, ${g} ${g === 1 ? 'gap' : 'gaps'}` : ''
          const n = string?.counts[f.index] ?? 0
          const mark = string
            ? `${n > 0 ? ' on' : ' off'}${string.pickFloor === f.index ? ' pick' : ''}`
            : ''
          return (
            <li key={f.key}>
              <button
                type="button"
                className={`fl${youFloors.has(f.index) ? ' you' : ''}${mark}`}
                aria-current={currentFloor === f.index ? 'location' : undefined}
                aria-label={
                  string
                    ? stringFloorLabel(f, n)
                    : `${floorSpokenLabel(f, counts[f.index] ?? 0)}${gapText}`
                }
                onClick={() => onPick(f.index)}
              >
                <span className="ic" aria-hidden="true">
                  <FloorIcon floor={f.index} />
                  {!string && g > 0 && <span className="gp">{g}</span>}
                  {n > 1 && <span className="sc">{n}</span>}
                </span>
                <span className="nm" aria-hidden="true">
                  {f.short}
                  <span className="val">{floorValueText(f)}</span>
                </span>
                <span className="bars" aria-hidden="true">
                  <i style={{ width: `${Math.round(f.barShare * 100)}%` }} />
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

// ─── Legend ──────────────────────────────────────────────────────────────────

export interface LegendItem {
  key: string
  label: string
  color: string
}

/** Gold paints every dot the same, so its key still filters by kind. */
export function legendItems(colorBy: ColorBy): LegendItem[] {
  if (colorBy === 'level') {
    return [...LEVEL_KEYS].reverse().map((k) => ({
      key: k,
      label: LEVEL_META[k].label,
      color: LEVEL_COLORS[k],
    }))
  }
  return CATEGORY_FAMILIES.map((f) => ({
    key: f.key,
    label: f.short,
    color: colorBy === 'gold' ? GOLD : f.color,
  }))
}

interface LegendProps {
  colorBy: ColorBy
  active: ReadonlySet<string>
  onToggle: (key: string) => void
  onColorBy: (value: ColorBy) => void
  /** Any gap on the map: show the pink Gap key. */
  hasGaps: boolean
  className?: string
}

export function SiloLegend({
  colorBy,
  active,
  onToggle,
  onColorBy,
  hasGaps,
  className = 'legend',
}: LegendProps) {
  const titleId = `silo-legend-title-${className}`
  return (
    <div className={className} role="group" aria-labelledby={titleId}>
      <div className="lg-row">
        <p className="legend-title" id={titleId}>
          {colorBy === 'level' ? 'Show roles' : 'Show kinds'}
        </p>
        <div className="seg cbseg" role="group" aria-label="Color dots by">
          {(['category', 'level', 'gold'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className="cb"
              aria-pressed={colorBy === v}
              aria-label={COLOR_LABELS[v]}
              title={COLOR_LABELS[v]}
              onClick={() => onColorBy(v)}
            >
              {COLOR_ICONS[v]}
            </button>
          ))}
        </div>
      </div>
      <div className={`legend-chips${active.size > 0 ? ' has-on' : ''}`}>
        {legendItems(colorBy).map((item) => (
          <button
            key={item.key}
            type="button"
            className="spot"
            aria-pressed={active.has(item.key)}
            onClick={() => onToggle(item.key)}
          >
            <span className="dot" style={{ background: item.color }} aria-hidden="true" />
            {item.label}
          </button>
        ))}
        {hasGaps && (
          <span className="spot gap-key">
            <span className="gpk" aria-hidden="true" />
            Gap
          </span>
        )}
      </div>
    </div>
  )
}

// ─── Ticker ──────────────────────────────────────────────────────────────────

export interface SiloTickerItem {
  id: string
  /** The business's public name (ticket 171b). */
  label: string
  /** Day only, like "Oct 29". */
  when: string
}

export function SiloTicker({ items }: { items: readonly SiloTickerItem[] }) {
  if (items.length === 0) return null
  return (
    <section className="ticker" aria-label="Latest receipts">
      <span className="live">Latest</span>
      <ul>
        {items.slice(0, TICKER_ROWS).map((t) => (
          <li key={t.id}>
            <span>
              A receipt at {t.label}, {t.when}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ─── Context card ────────────────────────────────────────────────────────────

/** What the card says about one business, shared with the string's strip (ticket 497). */
export function BusinessDetails({
  business: b,
  link = true,
}: {
  business: SiloBusiness
  /** Off when the strip already has its own Open the Listing button. */
  link?: boolean
}) {
  return (
    <>
      <p>
        {businessFiguresText(b)}
        {b.isYou && ' You have a counted receipt here.'}
        {b.youPending &&
          " Your receipt here is in review. Your line stays dashed until it's approved, and only you can see it."}
        {b.isOwned && ' This is your business.'}
        {b.ownedPending &&
          " A shopper's receipt here is waiting for you. The line stays dashed until you approve it, and only you can see it."}
      </p>
      {link && b.href && (
        <p>
          <a href={b.href}>Open the Listing</a>
        </p>
      )}
    </>
  )
}

interface CardProps {
  selected: SiloBusiness | null
  selectedGap: SiloGap | null
  focusFloor: SiloFloor | null
  floorCount: number
  /** The floor the view is on, named on the resting card on a sideways phone. */
  liveFloor: number
  /** The reader's own business, for the resting card. */
  you: SiloBusiness | null
  totalSpentCents: number | null
  onClear: () => void
  /** The color key, for the resting card on a phone. */
  legend: ReactNode
  /** Follow a Dollar (ticket 249, demo only): the stop on screen, or null. */
  trail?: SiloTrailView | null
}

/** One stop of a sample dollar's trail, as the card shows it. */
export interface SiloTrailView {
  /** 0-based. */
  stop: number
  count: number
  name: string
  where: string
  text: string
  crossed: boolean
  color: string
  onNext: () => void
  onEnd: () => void
}

export const TRAIL_TITLE = 'Follow a Dollar'
export const TRAIL_NOTE = 'Sample trail. Not real businesses or spending.'

/** A plain call, not a component: the card keeps the same <aside> node. */
function trailCard(trail: SiloTrailView) {
  const last = trail.stop >= trail.count - 1
  return (
    <aside className="ctx trail" aria-labelledby="silo-ctx-title">
      <p className="ctx-eyebrow trail-eyebrow">
        {TRAIL_TITLE} · Stop {trail.stop + 1} of {trail.count}
      </p>
      <div className="sel-head">
        <span className="ic" style={{ borderColor: trail.color }} aria-hidden="true">
          <span className="sel-dot" style={{ background: trail.color }} />
        </span>
        <div className="sel-txt">
          <b id="silo-ctx-title">{trail.name}</b>
          <small>{trail.where}</small>
        </div>
        <button
          type="button"
          className="card-x"
          aria-label="End Trail"
          title="End Trail (Esc)"
          onClick={trail.onEnd}
        >
          {IC_X}
        </button>
      </div>
      {trail.crossed && <span className="trail-cross">Crosses Categories</span>}
      <p>{trail.text}</p>
      <ol className="trail-dots" aria-hidden="true">
        {Array.from({ length: trail.count }, (_, i) => (
          <li key={i} data-on={i <= trail.stop ? '' : undefined} />
        ))}
      </ol>
      <div className="trail-actions">
        <button type="button" className="trail-next" onClick={trail.onNext}>
          {last ? 'Follow Another Dollar' : 'Next Stop'}
        </button>
        <button type="button" className="trail-end" onClick={trail.onEnd}>
          End Trail
        </button>
      </div>
      <p className="trail-note">{TRAIL_NOTE}</p>
    </aside>
  )
}

/**
 * Round 17's card: what you picked, or a short note when nothing is picked.
 * No counts to step through (founder, 2026-10-31, ticket 171b).
 */
export function SiloCard({
  selected,
  selectedGap,
  focusFloor,
  floorCount,
  liveFloor,
  you,
  totalSpentCents,
  onClear,
  legend,
  trail,
}: CardProps) {
  // One <aside> root in every branch, so the sheet measuring it stays attached.
  if (trail) return trailCard(trail)

  const close = (
    <button
      type="button"
      className="card-x"
      aria-label="Clear selection"
      title="Clear (Esc)"
      onClick={onClear}
    >
      {IC_X}
    </button>
  )

  if (selected) {
    const fam = CATEGORY_FAMILIES[selected.familyIndex] ?? CATEGORY_FAMILIES[FALLBACK_FAMILY_INDEX]!
    const floor = SILO_FLOORS[selected.floorIndex]
    return (
      <aside className="ctx" aria-labelledby="silo-ctx-title">
        <div className="sel-head">
          <span className="ic" style={{ borderColor: fam.color }} aria-hidden="true">
            <span className="sel-dot" style={{ background: fam.color }} />
          </span>
          <div className="sel-txt">
            <b id="silo-ctx-title">
              {businessDisplayName(selected)}
              {selected.isYou && <span className="you-pill">You</span>}
            </b>
            <small>
              {fam.name} · {floor?.short}
            </small>
          </div>
          {close}
        </div>
        <BusinessDetails business={selected} />
      </aside>
    )
  }

  if (selectedGap) {
    const fam =
      CATEGORY_FAMILIES[selectedGap.familyIndex] ?? CATEGORY_FAMILIES[FALLBACK_FAMILY_INDEX]!
    const floor = SILO_FLOORS[selectedGap.floorIndex]
    const kinds = gapKinds(selectedGap)
    return (
      <aside className="ctx" aria-labelledby="silo-ctx-title">
        <div className="sel-head">
          <span className="ic gap" aria-hidden="true">
            {IC_GAP}
          </span>
          <div className="sel-txt">
            <b id="silo-ctx-title">
              No {fam.noun} {floor?.short.toLowerCase()} yet
            </b>
            <small>
              {fam.name} · {floor?.short} floor
            </small>
          </div>
          {close}
        </div>
        <p>None on the list yet. A gap to fill.</p>
        {kinds.length > 0 ? (
          <>
            <p className="gap-kinds-h" id="silo-gap-kinds">
              Kinds of business that belong here
            </p>
            <ul className="gap-kinds" aria-labelledby="silo-gap-kinds">
              {kinds.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>{fam.name} businesses rarely sit on this floor.</p>
        )}
      </aside>
    )
  }

  if (focusFloor) {
    return (
      <aside className="ctx" aria-labelledby="silo-ctx-title">
        <div className="sel-head">
          <span className="ic" aria-hidden="true">
            <FloorIcon floor={focusFloor.index} />
          </span>
          <div className="sel-txt">
            <b id="silo-ctx-title">{focusFloor.short}</b>
            <small>Floor</small>
          </div>
          {close}
        </div>
        <p>
          {focusFloor.tracked
            ? totalSpentCents === null
              ? SPENT_HELD_SENTENCE
              : `${formatDollars(totalSpentCents)} spent by shoppers with businesses on the list.`
            : `${floorCount} ${floorCount === 1 ? 'business' : 'businesses'} on this floor. Money they pass on: ${NOT_TRACKED_TEXT.toLowerCase()}.`}
        </p>
      </aside>
    )
  }

  if (you) {
    return (
      <aside className="ctx" aria-labelledby="silo-ctx-title">
        <p className="ctx-eyebrow">You</p>
        <h3 id="silo-ctx-title">Your Receipts Are in Here</h3>
        <p>Find me shows the businesses where you have a counted receipt.</p>
        {legend}
      </aside>
    )
  }

  // Nothing picked. Full-screen on a phone shows only the key (ticket 269).
  return (
    <aside className="ctx ctx-idle" aria-labelledby="silo-ctx-title">
      <p className="ctx-eyebrow">
        <span className="ctx-name">The Collective</span>
        <span className="ctx-floor">
          Floor {liveFloor + 1} of {SILO_FLOORS.length}: {SILO_FLOORS[liveFloor]?.short}
        </span>
      </p>
      <h3 id="silo-ctx-title">Where the Money Goes First</h3>
      <p className="ctx-tip">
        Pick a floor or a dot to look closer. Pink squares are gaps to fill.
      </p>
      {legend}
    </aside>
  )
}

// ─── Key map ─────────────────────────────────────────────────────────────────

interface KeyMapProps {
  shortcutsOn: boolean
  onShortcutsChange: (on: boolean) => void
  hasYou: boolean
  /** W shows the whole string while one is on (ticket 497). */
  onString?: boolean
}

export const SiloKeyMap = forwardRef<HTMLDivElement, KeyMapProps>(function SiloKeyMap(
  { shortcutsOn, onShortcutsChange, hasYou, onString = false },
  ref
) {
  return (
    <div
      ref={ref}
      className="keymap"
      id="silo-keymap"
      role="region"
      aria-labelledby="silo-keymap-title"
    >
      <h3 id="silo-keymap-title">Keys</h3>
      <dl>
        <dt>
          <kbd>Drag</kbd>
        </dt>
        <dd>Turn the map</dd>
        <dt>
          <kbd>←</kbd> <kbd>→</kbd>
        </dt>
        <dd>Turn the map</dd>
        <dt>
          <kbd>↑</kbd> <kbd>↓</kbd>
        </dt>
        <dd>Move up and down</dd>
        <dt>
          <kbd>Page Up</kbd> <kbd>Page Down</kbd>
        </dt>
        <dd>Next floor</dd>
        <dt>
          <kbd>Home</kbd> <kbd>End</kbd>
        </dt>
        <dd>Top or bottom floor</dd>
        <dt>
          <kbd>W</kbd>
        </dt>
        <dd>{onString ? 'Whole string, or back to your stop' : 'Whole tower, or back inside'}</dd>
        <dt>
          <kbd>R</kbd>
        </dt>
        <dd>Recenter</dd>
        <dt>
          <kbd>Double-click</kbd>
        </dt>
        <dd>Recenter, on empty space</dd>
        <dt>
          <kbd>+</kbd> <kbd>−</kbd>
        </dt>
        <dd>Zoom in or out a step</dd>
        <dt>
          <kbd>Pinch</kbd>
        </dt>
        <dd>Zoom in or out</dd>
        {hasYou && (
          <>
            <dt>
              <kbd>Y</kbd>
            </dt>
            <dd>Find me</dd>
          </>
        )}
        <dt>
          <kbd>C</kbd>
        </dt>
        <dd>Color by</dd>
        <dt>
          <kbd>T</kbd>
        </dt>
        <dd>List or map</dd>
        <dt>
          <kbd>P</kbd>
        </dt>
        <dd>Pause live activity</dd>
        <dt>
          <kbd>Esc</kbd>
        </dt>
        <dd>Back</dd>
      </dl>
      <ShortcutsToggle on={shortcutsOn} onChange={onShortcutsChange} />
    </div>
  )
})

export function ShortcutsToggle({
  on,
  onChange,
}: {
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <label className="silo-check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      Letter shortcuts on
    </label>
  )
}
