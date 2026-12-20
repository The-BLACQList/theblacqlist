'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, CalendarPlus, Car, Footprints, Info, Map as MapIcon, Plus, Repeat2, Sparkles, X } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, PILL_RADIUS, TARGET, TILE_RADIUS } from '@/components/account/refresh/look'
import { ReminderLine } from '@/components/account/refresh/member/PlanSaturday'
import { saturdayPlanAction, saveSaturdayAction } from '@/lib/actions/account/saturdayPlan'
import { tellUsYourDayAction } from '@/lib/actions/account/tellUsYourDay'
import { SATURDAY_AI_MAX_INPUT } from '@/lib/ai/saturdayPlan'
import type { ReminderState } from '@/lib/account/saturday'
import {
  addOptions,
  addStop,
  buildDay,
  canBuild,
  clock,
  DAY_LENGTH_KEYS,
  DAY_LENGTHS,
  daySummary,
  durationLabel,
  LENGTH_CHOICES,
  MAX_STOPS,
  moveStop,
  removeStop,
  retime,
  routeUrl,
  START_CHOICES,
  swapOptions,
  swapStop,
  toHHMM,
  travelLabel,
  type DayLength,
  type PlaceOption,
  type PlaceSource,
  type PlannerPlace,
  type PlanStop,
  type TimedStop,
  type TravelMode,
} from '@/lib/account/saturdayPlanner'
import { directionsUrl } from '@/lib/listings/directions'
import { formatMiles, type LatLng } from '@/lib/map/distance'

export const CALENDAR_HREF = '/account/saturday/calendar'

export interface SaturdayPlannerProps {
  saturday: string
  /** "Saturday, December 26" */
  label: string
  status: 'none' | 'planned' | 'skipped'
  start: number
  mode: TravelMode
  stops: PlanStop[]
  pool: PlannerPlace[]
  origin: LatLng | null
  reminder: ReminderState
  /** From the card's One Stop / Half Day / Full Day: build that day on arrival. */
  length: DayLength | null
  /** Show Tell Us Your Day (FEATURE_SATURDAY_AI). */
  ai?: boolean
}

type Panel = { kind: 'swap'; index: number } | { kind: 'add' } | null

const SOURCE_TAG: Record<PlaceSource, string> = { saved: 'Saved', pick: 'Your Pick', nearby: 'Nearby', event: 'Event' }
const ADD_FILTERS: { key: PlaceSource | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'saved', label: 'Saved' },
  { key: 'pick', label: 'Your Picks' },
  { key: 'nearby', label: 'Nearby' },
  { key: 'event', label: 'Events' },
]
const ADD_PAGE = 8

function lengthFor(n: number): DayLength {
  if (n <= 1) return 'one'
  if (n <= 3) return 'half'
  return 'full'
}

function builtNote(n: number, length: DayLength): string {
  if (n === 0) return 'Nothing open within reach that Saturday. Try Drive, a later start, or Add a Stop.'
  const want = DAY_LENGTHS[length].stops
  const day = `${n} ${n === 1 ? 'Stop' : 'Stops'}`
  return n < want ? `We found ${day} within reach. Add your own with Add a Stop.` : `Built your ${DAY_LENGTHS[length].label}: ${day}.`
}

/**
 * Ticket 414: the planner. The day is worked out here as it's edited (the
 * engine is pure), and again on the server when it's saved. Nothing is
 * kept until Save Plan.
 */
export function SaturdayPlanner(props: SaturdayPlannerProps) {
  const places = useMemo(() => new Map(props.pool.map((p) => [p.id, p])), [props.pool])
  const ableToBuild = useMemo(() => canBuild(props.pool), [props.pool])

  const [first] = useState(() => {
    if (props.stops.length > 0 || !props.length) return { stops: props.stops, built: false, note: '' }
    const built = buildDay(props.pool, { length: props.length, start: props.start, mode: props.mode, origin: props.origin })
    return { stops: built.stops, built: true, note: builtNote(built.stops.length, props.length) }
  })
  const [start, setStart] = useState(props.start)
  const [mode, setMode] = useState<TravelMode>(props.mode)
  const [length, setLength] = useState<DayLength>(props.length ?? lengthFor(props.stops.length || 3))
  const [stops, setStops] = useState<PlanStop[]>(first.stops)
  const [status, setStatus] = useState(props.status)
  const [dirty, setDirty] = useState(first.built && first.stops.length > 0)
  const [panel, setPanel] = useState<Panel>(null)
  const [note, setNote] = useState(first.note)
  const [announce, setAnnounce] = useState(first.note)
  const [error, setError] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [pending, startTransition] = useTransition()
  const [wish, setWish] = useState('')
  const [asking, startAsking] = useTransition()

  const timed = useMemo(() => retime(stops, places, { start, mode }), [stops, places, start, mode])
  const route = useMemo(() => routeUrl(timed.map((t) => t.place), mode), [timed, mode])
  const travelTotal = timed.reduce((n, t) => n + (t.travel?.minutes ?? 0), 0)

  // Unsaved edits: ask before the page is left.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function change(next: PlanStop[], said: string) {
    setStops(next)
    setDirty(true)
    setPanel(null)
    setNote('')
    setError('')
    setAnnounce(said)
  }

  function build() {
    const built = buildDay(props.pool, { length, start, mode, origin: props.origin })
    const said = builtNote(built.stops.length, length)
    setStops(built.stops)
    setDirty(built.stops.length > 0 || stops.length > 0)
    setPanel(null)
    setError('')
    setNote(said)
    setAnnounce(said)
  }

  /** Tell Us Your Day: the helper picks, buildDay builds; on any "no", the plain build. */
  function askHelper() {
    const text = wish.trim()
    if (!text) return
    setError('')
    startAsking(async () => {
      const result = await tellUsYourDayAction({ text })
      if (result.kind === 'fallback' && result.reason === 'sign_in') {
        setError('Please sign in again to do that.')
        return
      }
      const plan = result.kind === 'plan' ? result : null
      const nextLength = plan?.length ?? length
      const nextStart = plan?.start ?? start
      const nextMode = plan?.mode ?? mode
      const built = buildDay(props.pool, { length: nextLength, start: nextStart, mode: nextMode, origin: props.origin, prefer: plan?.prefer ?? [] })
      const n = built.stops.length
      const label = DAY_LENGTHS[nextLength].label
      const said =
        n === 0
          ? builtNote(0, nextLength)
          : plan
            ? `Here's a ${label} from what you told us: ${n} ${n === 1 ? 'Stop' : 'Stops'}. Change anything you like.`
            : `Our helper couldn't plan that one, so we built your ${label} the usual way.`
      setLength(nextLength)
      setStart(nextStart)
      setMode(nextMode)
      setStops(built.stops)
      setDirty(n > 0 || stops.length > 0)
      setPanel(null)
      setNote(said)
      setAnnounce(said)
    })
  }

  function save() {
    setError('')
    startTransition(async () => {
      const result = await saveSaturdayAction({
        saturday: props.saturday,
        start: toHHMM(start),
        mode,
        stops: stops.map((s) => ({ id: s.id, minutes: s.minutes, ...(s.at !== undefined ? { at: toHHMM(s.at) } : {}) })),
      })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setDirty(false)
      setStatus('planned')
      const said =
        result.dropped > 0
          ? `Plan saved. ${result.dropped} ${result.dropped === 1 ? 'place is' : 'places are'} no longer listed and came off.`
          : 'Plan saved. It shows on My Account.'
      setNote(said)
      setAnnounce(said)
    })
  }

  function skipOrClear(action: 'skip' | 'clear') {
    setError('')
    startTransition(async () => {
      const result = await saturdayPlanAction({ action, saturday: props.saturday })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setConfirmClear(false)
      if (action === 'clear') {
        setStops([])
        setDirty(false)
        setStatus('none')
        setNote('Plan cleared.')
        setAnnounce('Plan cleared.')
      } else {
        setStatus('skipped')
        setDirty(stops.length > 0)
        setAnnounce('Hidden from My Account until next week.')
      }
    })
  }

  const saved = status === 'planned' && !dirty

  return (
    <div className="grid gap-5 pb-24 md:pb-0">
      <header className="grid gap-1">
        <p className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal">Plan Your Saturday</p>
        <h1 className="font-headline text-3xl leading-tight text-ink">{props.label}</h1>
        {timed.length > 0 && (
          <p className="font-subhead text-[15px] text-ink" data-testid="saturday-summary">
            {daySummary(timed)}
            {travelTotal > 0 && ` · About ${durationLabel(travelTotal)} ${mode === 'walk' ? 'Walking' : 'Driving'}`}
          </p>
        )}
      </header>

      {status === 'skipped' && (
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 border border-[#E7E6EB] bg-white px-5 py-3 ${CARD_RADIUS}`} data-testid="saturday-skipped">
          <p className="font-subhead text-[15px] text-ink">Hidden From My Account Until Next Week.</p>
          <button type="button" disabled={pending} onClick={() => skipOrClear('clear')} className={`${TARGET} font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`}>
            Undo
          </button>
        </div>
      )}

      <section aria-label="Your Day" className={`grid gap-4 border border-[#E7E6EB] bg-white p-4 md:p-5 ${CARD_RADIUS}`}>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <label className="grid gap-1 font-subhead text-sm font-semibold text-charcoal">
            Start
            <select
              value={start}
              onChange={(e) => {
                setStart(Number(e.target.value))
                if (stops.length) setDirty(true)
              }}
              data-testid="saturday-start"
              className={`min-h-11 border border-ground/30 bg-white px-3 font-subhead text-[15px] font-normal text-ink ${TILE_RADIUS} ${FOCUS_RING}`}
            >
              {(START_CHOICES.includes(start) ? START_CHOICES : [...START_CHOICES, start].sort((a, b) => a - b)).map((m) => (
                <option key={m} value={m}>
                  {clock(m)}
                </option>
              ))}
            </select>
          </label>
          <Chips
            legend="Getting Around"
            value={mode}
            options={[
              { key: 'drive', label: 'Drive', icon: <Car className="size-4" aria-hidden="true" /> },
              { key: 'walk', label: 'Walk', icon: <Footprints className="size-4" aria-hidden="true" /> },
            ]}
            onChange={(v) => {
              setMode(v as TravelMode)
              if (stops.length) setDirty(true)
            }}
          />
          <Chips
            legend="How Much of the Day"
            value={length}
            options={DAY_LENGTH_KEYS.map((k) => ({ key: k, label: DAY_LENGTHS[k].label }))}
            onChange={(v) => setLength(v as DayLength)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={build}
            disabled={!ableToBuild}
            data-testid="saturday-build"
            className={`${TARGET} bg-ground px-5 font-subhead text-[15px] font-semibold text-white hover:bg-ground/90 disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
          >
            {timed.length ? 'Build My Day Again' : 'Build My Day'}
          </button>
          {timed.length > 0 && <p className="font-subhead text-sm text-charcoal">Building again replaces the stops below.</p>}
        </div>
        {props.ai && ableToBuild && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              askHelper()
            }}
            data-testid="saturday-ai"
            className="grid gap-2 border-t border-[#E7E6EB] pt-4"
          >
            <label htmlFor="saturday-ai-text" className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal">
              <Sparkles className="size-4" aria-hidden="true" />
              Tell Us Your Day
            </label>
            <textarea
              id="saturday-ai-text"
              value={wish}
              onChange={(e) => setWish(e.target.value.slice(0, SATURDAY_AI_MAX_INPUT))}
              maxLength={SATURDAY_AI_MAX_INPUT}
              rows={2}
              placeholder="Brunch, a gallery, then something fun for the kids"
              aria-describedby="saturday-ai-fine"
              className={`min-h-11 w-full resize-y border border-ground/30 bg-white px-3 py-2 font-subhead text-[15px] text-ink ${TILE_RADIUS} ${FOCUS_RING}`}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="submit"
                disabled={asking || !wish.trim()}
                data-testid="saturday-ai-submit"
                className={`${TARGET} border border-ground bg-white px-5 font-subhead text-[15px] font-semibold text-ink hover:bg-ground/5 disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
              >
                {asking ? 'Planning…' : 'Plan It for Me'}
              </button>
              <p className="font-subhead text-sm tabular-nums text-charcoal" aria-hidden="true">
                {wish.length}/{SATURDAY_AI_MAX_INPUT}
              </p>
            </div>
            <p id="saturday-ai-fine" className="font-subhead text-sm text-charcoal">
              Our AI helper drafts from places near you. We don&apos;t keep what you type.
            </p>
          </form>
        )}
        {!ableToBuild && timed.length === 0 && (
          <p className="font-subhead text-[15px] text-ink">
            Save a few places you&apos;d like to go, or add your city, and we&apos;ll plan from those.{' '}
            <Link href="/search" className={`${TARGET} font-semibold underline underline-offset-4 ${FOCUS_RING}`}>
              Find Places
            </Link>
          </p>
        )}
      </section>

      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
      {note && (
        <p className="font-subhead text-[15px] text-ink" data-testid="saturday-note">
          {note}
        </p>
      )}

      {timed.length > 0 && (
        <ol className="m-0 grid list-none gap-0 p-0" data-testid="saturday-timeline">
          {timed.map((t, i) => (
            <li key={`${i}:${t.place.id}`} className="grid">
              {t.travel && <TravelRow stop={t} />}
              <Stop
                stop={t}
                index={i}
                count={timed.length}
                mode={mode}
                swapping={panel?.kind === 'swap' && panel.index === i}
                onMinutes={(m) => change(stops.map((s, j) => (j === i ? { ...s, minutes: m } : s)), `${t.place.name}: ${durationLabel(m)}.`)}
                onMove={(by) => change(moveStop(stops, i, by), `${t.place.name} moved ${by < 0 ? 'up' : 'down'}.`)}
                onRemove={() => change(removeStop(stops, i), `${t.place.name} removed.`)}
                onSwap={() => setPanel(panel?.kind === 'swap' && panel.index === i ? null : { kind: 'swap', index: i })}
              />
              {panel?.kind === 'swap' && panel.index === i && (
                <SwapPanel
                  options={swapOptions(timed, i, props.pool, mode)}
                  name={t.place.name}
                  onPick={(p) => change(swapStop(stops, i, p.place, t.starts), `${p.place.name} in place of ${t.place.name}.`)}
                  onClose={() => setPanel(null)}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      {(timed.length > 0 || ableToBuild) && (
        <div className="grid gap-3">
          <div>
            <button
              type="button"
              disabled={stops.length >= MAX_STOPS}
              aria-expanded={panel?.kind === 'add'}
              onClick={() => setPanel(panel?.kind === 'add' ? null : { kind: 'add' })}
              data-testid="saturday-add"
              className={`${TARGET} gap-2 border border-ground/30 bg-white px-5 font-subhead text-[15px] font-semibold text-ink hover:border-ground disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add a Stop
            </button>
            {stops.length >= MAX_STOPS && <p className="mt-1 font-subhead text-sm text-charcoal">That&apos;s {MAX_STOPS} stops, the most a day holds.</p>}
          </div>
          {panel?.kind === 'add' && (
            <AddPanel
              options={addOptions(timed, props.pool, mode)}
              onPick={(p) => change(addStop(stops, timed, p), `${p.name} added.`)}
              onClose={() => setPanel(null)}
            />
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="font-subhead text-[15px] text-ink">
          {error}
        </p>
      )}

      {(timed.length > 0 || status === 'planned') && (
        <div
          className={`sticky bottom-0 z-10 -mx-4 grid gap-2 border-t border-[#E7E6EB] bg-white px-4 py-3 md:static md:mx-0 md:border md:rounded-2xl md:p-5`}
          data-testid="saturday-footer"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={save}
              disabled={pending || stops.length === 0 || saved}
              data-testid="saturday-save"
              className={`${TARGET} bg-ground px-5 font-subhead text-[15px] font-semibold text-white hover:bg-ground/90 disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
            >
              {saved ? 'Saved' : pending ? 'Saving…' : 'Save Plan'}
            </button>
            {dirty && stops.length > 0 && (
              <p className="font-subhead text-sm font-semibold text-ink" data-testid="saturday-unsaved">
                Not Saved Yet
              </p>
            )}
            {route && (
              <a href={route} target="_blank" rel="noopener noreferrer" className={`${TARGET} gap-2 font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
                <MapIcon className="size-4" aria-hidden="true" />
                Open Route in Google Maps
              </a>
            )}
            {saved && (
              <a href={CALENDAR_HREF} className={`${TARGET} gap-2 font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`} data-testid="saturday-calendar">
                <CalendarPlus className="size-4" aria-hidden="true" />
                Add to Calendar
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {status !== 'skipped' && (
              <button type="button" disabled={pending} onClick={() => skipOrClear('skip')} className={`${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`}>
                Not This Week
              </button>
            )}
            {status === 'planned' &&
              (confirmClear ? (
                <span className="flex flex-wrap items-center gap-x-3">
                  <span className="font-subhead text-sm text-ink">Clear the whole day?</span>
                  <button type="button" disabled={pending} onClick={() => skipOrClear('clear')} className={`${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`}>
                    Yes, Clear It
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)} className={`${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
                    Keep It
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmClear(true)} className={`${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
                  Clear Plan
                </button>
              ))}
          </div>
        </div>
      )}

      <div className="grid gap-1">
        <p className="flex items-start gap-2 font-subhead text-sm text-charcoal">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Travel times are estimates from distance. Check hours before you go.
        </p>
        <ReminderLine reminder={props.reminder} />
      </div>
    </div>
  )
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

function Chips({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string
  value: string
  options: { key: string; label: string; icon?: React.ReactNode }[]
  onChange: (v: string) => void
}) {
  return (
    <fieldset className="m-0 grid gap-1 border-0 p-0">
      <legend className="mb-1 font-subhead text-sm font-semibold text-charcoal">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = o.key === value
          return (
            <label
              key={o.key}
              className={`${TARGET} cursor-pointer gap-2 border px-4 font-subhead text-[15px] font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${PILL_RADIUS} ${
                on ? 'border-ground bg-ground text-white' : 'border-ground/30 bg-white text-ink hover:border-ground'
              }`}
            >
              <input type="radio" name={legend} value={o.key} checked={on} onChange={() => onChange(o.key)} className="sr-only" />
              {o.icon}
              {o.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function TravelRow({ stop }: { stop: TimedStop }) {
  const t = stop.travel!
  const Icon = t.mode === 'walk' ? Footprints : Car
  return (
    <p className="ml-[28px] flex flex-wrap items-center gap-x-2 border-l-2 border-dashed border-ground/25 py-2 pl-[22px] font-subhead text-sm text-charcoal" data-testid="saturday-travel">
      <Icon className="size-3.5" aria-hidden="true" />
      {travelLabel(t)}
      {stop.wait >= 10 && <span>· {durationLabel(stop.wait)} Free</span>}
    </p>
  )
}

function Stop({
  stop: t,
  index,
  count,
  mode,
  swapping,
  onMinutes,
  onMove,
  onRemove,
  onSwap,
}: {
  stop: TimedStop
  index: number
  count: number
  mode: TravelMode
  swapping: boolean
  onMinutes: (m: number) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
  onSwap: () => void
}) {
  const p = t.place
  const directions = directionsUrl(p)
  const lengths = LENGTH_CHOICES.includes(t.minutes) ? LENGTH_CHOICES : [...LENGTH_CHOICES, t.minutes].sort((a, b) => a - b)
  const link = `${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`
  const icon = `${TARGET} justify-center border border-ground/20 bg-white text-ink hover:border-ground disabled:opacity-40 ${PILL_RADIUS} ${FOCUS_RING}`
  return (
    <article className={`grid gap-3 border border-[#E7E6EB] bg-white p-4 ${CARD_RADIUS}`} data-testid="saturday-stop" data-place={p.id}>
      <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 md:grid-cols-[104px_minmax(0,1fr)]">
        <p className="grid content-start">
          <span className="whitespace-nowrap font-headline text-[19px] leading-tight tabular-nums text-ink" data-testid="saturday-stop-time">
            {clock(t.starts)}
          </span>
          <span className="whitespace-nowrap font-subhead text-sm tabular-nums text-charcoal">to {clock(t.ends)}</span>
        </p>
        <div className="grid min-w-0 gap-1">
          <h3 className="font-subhead text-[17px] font-semibold leading-snug text-ink">{p.name}</h3>
          <p className="font-subhead text-sm text-charcoal">{[p.area, SOURCE_TAG[p.source]].filter(Boolean).join(' · ')}</p>
          <p className="font-subhead text-sm text-ink">{t.hoursLine}</p>
          {t.help.map((h) => (
            <p key={h} className="flex items-start gap-1.5 font-subhead text-sm font-semibold text-ink" data-testid="saturday-help">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {h}
            </p>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal">
          Stay
          <select
            value={t.minutes}
            disabled={!!p.event}
            onChange={(e) => onMinutes(Number(e.target.value))}
            aria-label={actionName('How Long', p.name)}
            className={`min-h-11 border border-ground/30 bg-white px-2 font-subhead text-[15px] font-normal text-ink disabled:opacity-70 ${TILE_RADIUS} ${FOCUS_RING}`}
          >
            {lengths.map((m) => (
              <option key={m} value={m}>
                {durationLabel(m)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label={actionName('Move Up', p.name)} className={icon}>
          <ArrowUp className="size-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={actionName('Move Down', p.name)} className={icon}>
          <ArrowDown className="size-4" aria-hidden="true" />
        </button>
        {!p.event && (
          <button type="button" onClick={onSwap} aria-expanded={swapping} aria-label={actionName('Swap', p.name)} className={`${link} gap-1.5`}>
            <Repeat2 className="size-4" aria-hidden="true" />
            Swap
          </button>
        )}
        <button type="button" onClick={onRemove} aria-label={actionName('Remove', p.name)} className={`${link} gap-1.5`}>
          <X className="size-4" aria-hidden="true" />
          Remove
        </button>
        <Link href={p.href} aria-label={actionName('See Their Page', p.name)} className={link}>
          See Their Page
        </Link>
        {directions && (
          <a href={directions.replace('?api=1', `?api=1&travelmode=${mode === 'walk' ? 'walking' : 'driving'}`)} target="_blank" rel="noopener noreferrer" aria-label={actionName('Directions', p.name)} className={link}>
            Directions
          </a>
        )}
      </div>
    </article>
  )
}

function OptionRow({ option, verb, onPick }: { option: PlaceOption; verb: string; onPick: () => void }) {
  const p = option.place
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-[#E7E6EB] bg-white py-2 pl-3 pr-2 ${TILE_RADIUS}`} data-testid="saturday-option">
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate font-subhead text-[15px] font-semibold text-ink">{p.name}</span>
        <span className="font-subhead text-sm text-charcoal">
          {[p.area, SOURCE_TAG[p.source], option.miles !== null ? `${formatMiles(option.miles)} Away` : null].filter(Boolean).join(' · ')}
        </span>
        {p.event && <span className="font-subhead text-sm text-charcoal">Event · {clock(p.event.starts)}</span>}
      </span>
      <button type="button" onClick={onPick} aria-label={actionName(verb, p.name)} className={`${TARGET} border border-ground/30 bg-white px-4 font-subhead text-sm font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`}>
        {verb}
      </button>
    </li>
  )
}

function SwapPanel({ options, name, onPick, onClose }: { options: PlaceOption[]; name: string; onPick: (o: PlaceOption) => void; onClose: () => void }) {
  return (
    <div className={`mt-2 grid gap-2 border border-ground/20 bg-[#F4F4F7] p-3 ${CARD_RADIUS}`} data-testid="saturday-swap">
      <div className="flex items-center justify-between gap-3">
        <p className="font-subhead text-sm font-semibold text-ink">Instead of {name}</p>
        <button type="button" onClick={onClose} className={`${TARGET} justify-center font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
          Close
        </button>
      </div>
      {options.length === 0 ? (
        <p className="font-subhead text-sm text-ink">No other place like this is open then. Try Add a Stop.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {options.map((o) => (
            <OptionRow key={o.place.id} option={o} verb="Use This" onPick={() => onPick(o)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function AddPanel({ options, onPick, onClose }: { options: PlaceOption[]; onPick: (p: PlannerPlace) => void; onClose: () => void }) {
  const [filter, setFilter] = useState<PlaceSource | 'all'>('all')
  const [shown, setShown] = useState(ADD_PAGE)
  const list = filter === 'all' ? options : options.filter((o) => o.place.source === filter)
  const filters = ADD_FILTERS.filter((f) => f.key === 'all' || options.some((o) => o.place.source === f.key))
  return (
    <div className={`grid gap-3 border border-ground/20 bg-[#F4F4F7] p-3 md:p-4 ${CARD_RADIUS}`} data-testid="saturday-add-panel">
      <div className="flex items-center justify-between gap-3">
        <p className="font-subhead text-[15px] font-semibold text-ink">Add a Stop</p>
        <button type="button" onClick={onClose} className={`${TARGET} justify-center font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
          Close
        </button>
      </div>
      {filters.length > 2 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => {
                setFilter(f.key)
                setShown(ADD_PAGE)
              }}
              className={`${TARGET} border px-4 font-subhead text-sm font-semibold ${PILL_RADIUS} ${FOCUS_RING} ${
                filter === f.key ? 'border-ground bg-ground text-white' : 'border-ground/30 bg-white text-ink hover:border-ground'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p className="font-subhead text-sm text-ink">Nothing more to add here. Save a few places and they&apos;ll show up.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {list.slice(0, shown).map((o) => (
            <OptionRow key={o.place.id} option={o} verb="Add" onPick={() => onPick(o.place)} />
          ))}
        </ul>
      )}
      {list.length > shown && (
        <div>
          <button type="button" onClick={() => setShown(shown + ADD_PAGE)} className={`${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`}>
            Show More
          </button>
        </div>
      )}
    </div>
  )
}
