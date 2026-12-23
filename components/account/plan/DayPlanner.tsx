'use client'

import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, CalendarDays, CalendarPlus, Car, Check as Tick, ChevronRight, Footprints, Info, LocateFixed, Map as MapIcon, MapPin, Pencil, Plus, Repeat2, Sparkles, X } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, PILL_RADIUS, TARGET, TILE_RADIUS } from '@/components/account/refresh/look'
import { DayMap } from '@/components/account/plan/DayMap'
import { DayStrip } from '@/components/account/plan/DayStrip'
import { KindOfDay } from '@/components/account/plan/KindOfDay'
import { StartFrom } from '@/components/account/plan/StartFrom'
import { ReminderLine } from '@/components/account/refresh/member/PlanYourDay'
import { clearDayPlanAction, saveDayPlanAction } from '@/lib/actions/account/dayPlan'
import { tellUsYourDayAction } from '@/lib/actions/account/tellUsYourDay'
import { PLAN_AI_MAX_INPUT } from '@/lib/ai/dayPlan'
import { choiceLabel, keepsTo, kindsFor, shapeOf, windowFor, type Choice, type Pace } from '@/lib/account/dayKinds'
import type { PlanFrom } from '@/lib/account/dayPlanData'
import { addDays, chipLabel, dateChips, dayLabel, daysBetween, fullLabel, PLAN_AHEAD_DAYS, weekdayOf, type ReminderState } from '@/lib/account/planDay'
import {
  addOptions,
  addStop,
  buildDay,
  busyLabel,
  BUSY_BUFFER,
  busyProblem,
  canBuild,
  clock,
  legLine,
  nextDoor,
  dayRoutes,
  durationLabel,
  FROM_CHOICES,
  LENGTH_CHOICES,
  MAX_BUSY,
  MAX_STOPS,
  MIDNIGHT,
  moveStop,
  nextUp,
  planMeta,
  rangeLabel,
  removeStop,
  retime,
  startFrom,
  statusLine,
  startTravel,
  swapOptions,
  swapStop,
  timelineItems,
  timeOption,
  toHHMM,
  UNTIL_CHOICES,
  untilHHMM,
  windowOf,
  windowState,
  WINDOW_KEYS,
  WINDOWS,
  type Busy,
  type PlaceOption,
  type PlaceSource,
  type PlannerPlace,
  type StartLeg,
  type PlanStop,
  type TimedStop,
  type TravelMode,
  type UpcomingPlan,
} from '@/lib/account/dayPlanner'
import { dayStrip } from '@/lib/account/dayStrip'
import { kindLine, purposeOf, stopWhy, whereOf, whyOf } from '@/lib/account/dayWords'
import { directionsUrl } from '@/lib/listings/directions'
import { formatMiles, type LatLng } from '@/lib/map/distance'

export const PLAN_HREF = '/account/plan'
export const CALENDAR_HREF = '/account/plan/calendar'
/** Where a member with no area sets one (the city ask on My Account). */
const AREA_HREF = '/account#account-city'

export interface DayPlannerProps {
  date: string
  today: string
  /** Minutes past midnight now, in the member's zone. */
  now: number
  /** A plan is saved for this date. */
  saved: boolean
  start: number
  until: number
  busy: Busy[]
  mode: TravelMode
  stops: PlanStop[]
  pool: PlannerPlace[]
  origin: LatLng | null
  /** Where `origin` is: their location (this browser), their area, or nothing known. */
  from: PlanFrom
  reminder: ReminderState
  upcoming: UpcomingPlan[]
  /** Arrived from the card's Quick Plan: build on arrival (or say a plan is already there). */
  build: boolean
  /** Arrived from the card's Pick a Kind of Day: open the question (or say a plan is already there). */
  ask?: boolean
  /** The ?date= asked for, when it couldn't be opened. */
  asked: 'passed' | 'not-open' | null
  /** A saved stop now opens later than its saved time: "Hours Changed · Now Opens 11 AM". */
  hoursChanged: string | null
  /** Show Tell Us Your Day (FEATURE_PLAN_AI). */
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
/** Your Plans shows this many, then Show N More Plans. */
const PLANS_SHOWN = 5

const link = `${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`
const linkLg = `${TARGET} font-subhead text-[15px] font-semibold text-ink underline underline-offset-4 ${FOCUS_RING}`
/** DR-018: Directions is the button, Change a link (Creative r5 S6). */
const directionsBtn = `${TARGET} gap-1.5 border px-4 font-subhead text-sm font-semibold ${PILL_RADIUS} ${FOCUS_RING}`
const primary = `${TARGET} bg-ground px-5 font-subhead text-[15px] font-semibold text-white hover:bg-ground/90 disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`
const select = `min-h-11 border border-ground/30 bg-white px-3 font-subhead text-[15px] font-normal text-ink ${TILE_RADIUS} ${FOCUS_RING}`
const eyebrow = 'font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal'

/** Busy choices: every 15 minutes inside the window. */
function busyChoices(start: number, until: number): number[] {
  const out: number[] = []
  for (let m = Math.ceil(start / 15) * 15; m <= until; m += 15) out.push(m)
  return out
}

/** A new Busy time: an hour after the last one (or two hours into the window), kept inside it. */
function nextBusy(busy: readonly Busy[], start: number, until: number): Busy {
  const after = busy.reduce((m, b) => Math.max(m, b.ends + 60), start + 120)
  const starts = Math.min(Math.ceil(after / 15) * 15, Math.max(start, until - 60))
  return { starts, ends: Math.min(until, starts + 60) }
}

/** The note after Build My Day. */
function builtNote(timed: readonly TimedStop[], oneStop: boolean): string {
  const n = timed.length
  if (n === 0) return ''
  if (oneStop) return `Built your stop: ${timed[0]!.place.name} at ${clock(timed[0]!.starts)}.`
  return `Built your day: ${n} ${n === 1 ? 'Stop' : 'Stops'}. Change anything you like.`
}

/**
 * Ticket 414 (founder 12-20): Plan Your Day. Pick a date (Today to Today +
 * 30), a From-Until window and any Busy times; Build My Day fills it from the
 * member's places with times and the travel between. The day is worked out
 * here as it's edited (the engine is pure), and again on the server when it's
 * saved. Nothing is kept until Save Plan.
 */
export function DayPlanner(props: DayPlannerProps) {
  const router = useRouter()
  // Every place seen on this visit: when Starting From changes, the pool is
  // read again near the new point, and stops already on the page keep theirs.
  const [seen, setSeen] = useState(() => new Map(props.pool.map((p) => [p.id, p])))
  const [seenPool, setSeenPool] = useState(props.pool)
  if (seenPool !== props.pool) {
    setSeenPool(props.pool)
    setSeen((m) => new Map([...m, ...props.pool.map((p) => [p.id, p] as const)]))
  }
  const places = seen
  const ableToBuild = useMemo(() => canBuild(props.pool), [props.pool])
  const isToday = props.date === props.today

  const [start, setStart] = useState(props.start)
  const [until, setUntil] = useState(props.until)
  const [busy, setBusy] = useState<Busy[]>(props.busy)
  const [mode, setMode] = useState<TravelMode>(props.mode)
  const [oneStop, setOneStop] = useState(false)
  const schedule = useMemo(() => ({ start, until, busy, mode }), [start, until, busy, mode])

  // Ticket 476: the kind of day and pace this day was built from (null for a quick plan).
  const [picked, setPicked] = useState<{ choice: Choice; pace: Pace } | null>(null)
  // Times the member picked (or saved) are kept; otherwise a kind of day brings its own.
  const [timesChosen, setTimesChosen] = useState(props.saved)

  // The card's Quick Plan: build on arrival, unless a plan is already saved.
  const [first] = useState(() => {
    if (!props.build || props.saved || props.stops.length > 0) return { stops: props.stops, empty: false, note: '' }
    const s = { ...schedule, start: startFrom(props.start, isToday ? props.now : null) }
    const built = buildDay(props.pool, { ...s, origin: props.origin })
    const note = builtNote(retime(built.stops, places, s), false)
    return { stops: built.stops, empty: built.empty, note }
  })
  const [stops, setStops] = useState<PlanStop[]>(first.stops)
  // Built on arrival and not changed since: a new Starting From builds it again.
  const [untouched, setUntouched] = useState(first.stops.length > 0 && !props.saved)
  const [saved, setSaved] = useState(props.saved)
  const [dirty, setDirty] = useState(first.stops.length > 0 && !props.saved)
  const [empty, setEmpty] = useState(first.empty)
  const [panel, setPanel] = useState<Panel>(null)
  const [note, setNote] = useState(first.note)
  const [announce, setAnnounce] = useState(first.note)
  const [error, setError] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [already, setAlready] = useState((props.build || !!props.ask) && props.saved)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  const [includeBusy, setIncludeBusy] = useState(false)
  const [pending, startTransition] = useTransition()
  const [wish, setWish] = useState('')
  const [asking, startAsking] = useTransition()

  const fromRef = useRef<HTMLSelectElement>(null)
  const untilRef = useRef<HTMLSelectElement>(null)
  const addBusyRef = useRef<HTMLButtonElement>(null)
  const busyFromRefs = useRef<(HTMLSelectElement | null)[]>([])
  // Where focus goes after the Busy list changes; read once the new rows are drawn.
  const focusBusy = useRef<number | 'add' | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const timed = useMemo(() => retime(stops, places, schedule), [stops, places, schedule])
  const items = useMemo(() => timelineItems(timed, busy), [timed, busy])
  const routes = useMemo(() => dayRoutes(timed, busy, mode), [timed, busy, mode])
  // Round 4: the first leg from where the day starts, and the strip over the day.
  const startLeg = useMemo(() => startTravel(props.origin, timed[0], mode), [props.origin, timed, mode])
  const strip = useMemo(() => dayStrip(timed, schedule, startLeg), [timed, schedule, startLeg])
  const [showMap, setShowMap] = useState(false)
  // Round 5 (W2 B, W3 B): the setup folds to one line once there are stops; each stop's Change panel opens on its own.
  const [setupOpen, setSetupOpen] = useState(false)
  const [openStop, setOpenStop] = useState<string | null>(null)
  const [removed, setRemoved] = useState<{ before: PlanStop[]; id: string; name: string; index: number; starts: number } | null>(null)
  // The calendar file was taken this visit: a later save says it's out of date.
  const [calendarTaken, setCalendarTaken] = useState(false)
  const [calendarStale, setCalendarStale] = useState(false)
  const noteRef = useRef<HTMLParagraphElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const changeRefs = useRef(new Map<string, HTMLButtonElement>())
  // Where focus goes once the next render is drawn (focus is never dropped after a change).
  const focusAfter = useRef<(() => void) | null>(null)
  const [focusNote, setFocusNote] = useState(0)
  const state = windowState(schedule, isToday ? props.now : null)
  // Pick a Kind of Day: the question, with only the kinds this area can fill on this date.
  const readKinds = () =>
    kindsFor(props.pool, (c) => {
      const w = timesChosen ? { start, until } : windowFor(c)
      return {
        start: startFrom(w.start, isToday ? props.now : null),
        until: w.until,
        busy: busy.filter((x) => x.starts >= w.start && x.ends <= w.until),
        mode,
        origin: props.origin,
      }
    })
  const [pickOpen, setPickOpen] = useState(!!props.ask && !props.saved)
  // The question stands alone while it has choices; with none, the times and date below stay in reach.
  const [pickAlone, setPickAlone] = useState(() => !!props.ask && !props.saved && readKinds().length > 0)
  const [arrived, setArrived] = useState(!!props.ask && !props.saved)
  const asksKind = pickOpen && ableToBuild
  const kinds = asksKind ? readKinds() : []
  const asksAlone = asksKind && pickAlone
  const pickRef = useRef<HTMLButtonElement>(null)
  const problem = busyProblem(busy, start, until)
  const plannedDates = useMemo(() => new Set(props.upcoming.map((p) => p.date)), [props.upcoming])
  const chips = useMemo(() => {
    const c = dateChips(props.today)
    return c.includes(props.date) ? c : [...c, props.date]
  }, [props.today, props.date])
  const morePlanned = props.upcoming.filter((p) => !chips.includes(p.date)).length

  // Unsaved edits: ask before the page is left.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    const go = focusAfter.current
    if (!go) return
    focusAfter.current = null
    go()
  })

  useEffect(() => {
    if (focusNote > 0) noteRef.current?.focus()
  }, [focusNote])

  // The sticky Save bar never hides a focused control (round 5 build rule).
  const hasStops = timed.length > 0
  useEffect(() => {
    if (!hasStops) return
    const root = document.documentElement
    const was = root.style.scrollPaddingBottom
    root.style.scrollPaddingBottom = '96px'
    return () => {
      root.style.scrollPaddingBottom = was
    }
  }, [hasStops])

  // Busy focus rules (Creative Q4): after Add, the new row's From; after Remove, the next row or Add Busy Time.
  useEffect(() => {
    const to = focusBusy.current
    if (to === null) return
    focusBusy.current = null
    if (to === 'add') addBusyRef.current?.focus()
    else busyFromRefs.current[to]?.focus()
  }, [busy])

  function edited() {
    if (stops.length) setDirty(true)
    setUntouched(false)
  }

  function change(next: PlanStop[], said: string) {
    setRemoved(null)
    setUntouched(false)
    setStops(next)
    setDirty(true)
    setPanel(null)
    setNote('')
    setError('')
    setEmpty(false)
    setAnnounce(said)
  }

  function goTo(date: string, build = false) {
    const href = `${PLAN_HREF}?date=${date}${build ? '&build=1' : ''}`
    if (dirty && stops.length > 0) {
      setLeaveTo(href)
      return
    }
    router.push(href)
  }

  function setWindow(s: number, u: number) {
    setTimesChosen(true)
    setStart(s)
    setUntil(u)
    // Busy times that no longer fit the window go.
    setBusy((b) => b.filter((x) => x.starts >= s && x.ends <= u))
    edited()
  }

  function build(opts?: {
    prefer?: readonly string[]
    start?: number
    until?: number
    mode?: TravelMode
    said?: (n: number) => string
    /** Built again on its own (a new Starting From): focus stays where it is. */
    quiet?: boolean
    /** A kind of day, or null for a quick plan. Left out, the day keeps the kind it has. */
    as?: { choice: Choice; pace: Pace } | null
    oneStop?: boolean
  }) {
    const from = opts?.start ?? start
    const to = opts?.until ?? until
    const s = {
      start: startFrom(from, isToday ? props.now : null),
      until: to,
      // The same Busy times setWindow keeps, when the helper moved the window.
      busy: busy.filter((x) => x.starts >= from && x.ends <= to),
      mode: opts?.mode ?? mode,
    }
    const one = opts?.oneStop ?? oneStop
    // The helper's picks and "Rebuild Around It" are asked for by name, so they build the plain way.
    let as = opts?.prefer ? null : opts?.as !== undefined ? opts.as : picked
    const base = { ...s, origin: props.origin, prefer: opts?.prefer ?? [], oneStop: one }
    let built = buildDay(props.pool, as ? { ...base, shape: shapeOf(as.choice), pace: as.pace } : base)
    // Changed times can leave nothing the kind is about: say so, and build the quick way.
    const lost = as && !built.leads ? as : null
    if (lost) {
      as = null
      built = buildDay(props.pool, base)
    }
    // Built from this pool only, so time it against this pool (`places` may lag a pool just read).
    const t = retime(built.stops, new Map(props.pool.map((p) => [p.id, p])), s)
    const said = built.empty
      ? 'Nothing Open Then Near You.'
      : lost
        ? `We couldn't fit ${choiceLabel(lost.choice)} in these times, so this is a quick plan. ${builtNote(t, one)}`
        : (opts?.said?.(t.length) ?? builtNote(t, one))
    setPicked(as)
    if (!opts?.quiet) setPickOpen(false)
    // A plain build can follow a new Starting From; the helper's picks are the member's words, so they stay.
    setUntouched(built.stops.length > 0 && !opts?.prefer?.length)
    setStops(built.stops)
    setDirty(built.stops.length > 0 || stops.length > 0)
    setEmpty(built.empty)
    setPanel(null)
    setError('')
    setAlready(false)
    setNote(built.empty ? '' : said)
    setAnnounce(said)
    setSetupOpen(false)
    setOpenStop(null)
    setRemoved(null)
    // After Build, focus goes to the note that says what was built (state, not a ref: build can run in render).
    if (!built.empty && !opts?.quiet) setFocusNote((n) => n + 1)
  }

  /** Open the question (from the setup, or Start Over). */
  function askKind() {
    setArrived(false)
    setPickAlone(readKinds().length > 0)
    setPickOpen(true)
    setPanel(null)
    setAlready(false)
    setSetupOpen(false)
  }

  function closeKind() {
    setPickOpen(false)
    if (timed.length > 0) setSetupOpen(true)
    focusAfter.current = () => pickRef.current?.focus()
  }

  /** Build from the question: a kind and pace, or a quick plan. */
  function buildAs(as: { choice: Choice; pace: Pace } | null) {
    const w = timesChosen ? { start, until } : as ? windowFor(as.choice) : { start: props.start, until: props.until }
    setStart(w.start)
    setUntil(w.until)
    setBusy((b) => b.filter((x) => x.starts >= w.start && x.ends <= w.until))
    setOneStop(false)
    build({ as, start: w.start, until: w.until, oneStop: false })
    // Nothing fit: there's no note to land on, so land on the times.
    focusAfter.current = () => {
      if (!noteRef.current) fromRef.current?.focus()
    }
  }

  /** Tell Us Your Day: the helper picks, buildDay builds; on any "no", the plain build. */
  function askHelper() {
    const text = wish.trim()
    if (!text) return
    setError('')
    startAsking(async () => {
      const result = await tellUsYourDayAction({
        text,
        date: props.date,
        start: toHHMM(start),
        until: untilHHMM(until),
        busy: busy.map((b) => ({ starts: toHHMM(b.starts), ends: untilHHMM(b.ends) })),
      })
      if (result.kind === 'fallback' && result.reason === 'sign_in') {
        setError('Please sign in again to do that.')
        return
      }
      const plan = result.kind === 'plan' ? result : null
      // Only times the member asked for move the window, and only when they still make one.
      const s = plan?.start ?? start
      const u = plan?.until ?? until
      const moved = plan && (plan.start !== null || plan.until !== null) && u > s
      if (moved) setWindow(s, u)
      if (plan?.mode) setMode(plan.mode)
      build({
        prefer: plan?.prefer ?? [],
        start: moved ? s : undefined,
        until: moved ? u : undefined,
        mode: plan?.mode ?? undefined,
        said: (n) =>
          plan
            ? `Here's a day from what you told us: ${n} ${n === 1 ? 'Stop' : 'Stops'}. Change anything you like.`
            : "Our helper couldn't plan that one, so we built your day the usual way.",
      })
    })
  }

  /** Save the plan; `then` runs once it's saved (Add to Calendar saves first). */
  function save(then?: () => void) {
    setError('')
    if (problem || until <= start) {
      setError('Fix the times above, then save.')
      return
    }
    startTransition(async () => {
      const result = await saveDayPlanAction({
        date: props.date,
        start: toHHMM(start),
        until: untilHHMM(until),
        busy: busy.map((b) => ({ starts: toHHMM(b.starts), ends: untilHHMM(b.ends) })),
        mode,
        stops: stops.map((s) => ({ id: s.id, minutes: s.minutes, ...(s.at !== undefined ? { at: toHHMM(s.at) } : {}) })),
      })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setDirty(false)
      setSaved(true)
      setUntouched(false)
      const dropped =
        result.dropped > 0 ? ` ${result.dropped} ${result.dropped === 1 ? 'place is' : 'places are'} no longer listed and came off.` : ''
      // Add to Calendar saved it: say the file is coming (Creative Q2). A failed save returns above, so nothing downloads.
      const stale = !then && calendarTaken
      const said = then
        ? `Plan saved.${dropped} Calendar file downloading.`
        : stale
          ? `Plan saved.${dropped} Your calendar file is out of date. Add to Calendar again.`
          : dropped
            ? `Plan saved.${dropped}`
            : 'Plan saved.'
      if (then) {
        setCalendarTaken(true)
        setCalendarStale(false)
      } else if (stale) setCalendarStale(true)
      setNote(said)
      setAnnounce(said)
      router.refresh()
      then?.()
    })
  }

  function clear() {
    setError('')
    startTransition(async () => {
      const result = await clearDayPlanAction({ date: props.date })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setConfirmClear(false)
      setStops([])
      setDirty(false)
      setSaved(false)
      setAlready(false)
      setNote('Plan cleared.')
      setAnnounce('Plan cleared.')
      router.refresh()
    })
  }

  // Starting From changed (their location came in, or they stopped using it):
  // a day built and not changed since is built again from the new start.
  // Anything they changed or saved stays as it is.
  const originKey = props.origin ? `${props.origin.lat},${props.origin.lng}` : ''
  const [builtFrom, setBuiltFrom] = useState(originKey)
  if (builtFrom !== originKey) {
    setBuiltFrom(originKey)
    if (untouched && !saved && stops.length > 0) {
      build({ quiet: true, said: (n) => `Built again from ${props.from === 'here' ? 'your location' : 'your area'}: ${n} ${n === 1 ? 'Stop' : 'Stops'}.` })
    }
  }

  const isSaved = saved && !dirty
  const calendarHref = `${CALENDAR_HREF}?date=${props.date}${includeBusy && busy.length ? '&busy=1' : ''}`
  const untilInvalid = until <= start
  const folded = timed.length > 0 && !setupOpen
  const windowKey = windowOf(start, until)
  const quickState = timesChosen ? state : windowState({ ...schedule, start: props.start, until: props.until }, isToday ? props.now : null)
  const setupLine = [
    picked ? choiceLabel(picked.choice, picked.pace) : null,
    windowKey ? WINDOWS[windowKey].label : rangeLabel(start, until),
    props.from === 'here' ? 'Your Location' : props.from === 'area' ? 'Your Area' : null,
    mode === 'walk' ? 'Walk' : 'Drive',
  ]
    .filter(Boolean)
    .join(' · ')
  // "Near Your Start" is said once, on the Starting From card, when it's true of most stops.
  const nearCount = timed.filter((t) => whyOf(t.place, { starts: t.starts, added: t.added }) === 'Near Your Start').length
  const nearMost = nearCount > 0 && nearCount * 2 >= timed.length
  // W4 A: on the saved plan's own day, the stop that's next.
  const up = isToday && isSaved ? nextUp(timed, props.now, startLeg?.leaveBy ?? null) : null
  const upIndex = up && up.state !== 'done' ? up.index : -1
  const upLine = up && up.state !== 'done' ? up.line : null

  /** Open the setup (when folded), then run `go` once it's drawn. */
  function withSetup(go: () => void) {
    if (!folded) {
      go()
      return
    }
    focusAfter.current = go
    setSetupOpen(true)
  }

  function toggleStop(id: string) {
    if (openStop === id) {
      setOpenStop(null)
      return
    }
    setPanel(null)
    setOpenStop(id)
    focusAfter.current = () => document.getElementById(`plan-change-${id}`)?.querySelector<HTMLElement>('select:not(:disabled), button, a')?.focus()
  }

  function doneStop(id: string) {
    setOpenStop(null)
    setPanel(null)
    focusAfter.current = () => changeRefs.current.get(id)?.focus()
  }

  function moveBy(index: number, by: -1 | 1) {
    const name = timed[index]!.place.name
    const to = index + by
    if (to < 0 || to >= stops.length) {
      setAnnounce(`${name} is already the ${to < 0 ? 'first' : 'last'} stop.`)
      return
    }
    change(moveStop(stops, index, by), `${name} moved ${by < 0 ? 'earlier' : 'later'}. Now stop ${to + 1}.`)
  }

  function removeAt(index: number) {
    const t = timed[index]!
    const before = stops
    change(removeStop(stops, index), `${t.place.name} removed. Undo is next.`)
    setOpenStop(null)
    setRemoved({ before, id: t.place.id, name: t.place.name, index, starts: t.starts })
    focusAfter.current = () => undoRef.current?.focus()
  }

  function undoRemove() {
    if (!removed) return
    const r = removed
    change(r.before, `${r.name} is back.`)
    focusAfter.current = () => changeRefs.current.get(r.id)?.focus()
  }

  // The Undo row sits where the removed stop was (Creative r5 N3): before the stop
  // that followed it, or before a Busy that came after it, whichever is first.
  const undoAt = removed
    ? (items.find((i) => (i.type === 'busy' ? i.busy.starts > removed.starts : i.index >= removed.index)) ?? null)
    : null

  const undoRow = removed && (
    <li className="grid py-2" data-testid="plan-removed">
      <p className={`flex flex-wrap items-center gap-x-3 border border-dashed border-[#85838A] bg-white px-4 py-1 font-subhead text-[15px] text-ink ${CARD_RADIUS}`}>
        <span>{removed.name} Removed.</span>
        <button ref={undoRef} type="button" onClick={undoRemove} aria-label={`Undo, Put ${removed.name} Back`} className={linkLg}>
          Undo
        </button>
      </p>
    </li>
  )

  return (
    <div className="grid gap-5 pb-24 md:pb-0">
      <header className="grid gap-1">
        <p className={eyebrow}>Plan Your Day</p>
        <h1 className="font-headline text-3xl leading-tight text-ink" data-testid="plan-day-heading">
          {fullLabel(props.date)}
        </h1>
        {isSaved && (
          <p className="flex items-center gap-1.5 font-subhead text-sm font-semibold text-ink" data-testid="plan-saved-tag">
            <Tick className="size-4" aria-hidden="true" />
            Saved to My Account
          </p>
        )}
      </header>

      {props.asked === 'passed' && (
        <Notice heading="That Day Has Passed" testid="plan-edge-passed-date">
          <button type="button" onClick={() => dialogRef.current?.showModal()} className={linkLg}>
            Plan Another Day
          </button>
        </Notice>
      )}
      {props.asked === 'not-open' && <Notice heading="Too Far Ahead · Plans Open 30 Days Ahead" testid="plan-edge-not-open" />}

      {props.upcoming.length > 0 && <YourPlans plans={props.upcoming} current={props.date} onOpen={(d) => goTo(d)} />}

      {leaveTo && (
        <Notice heading="Your Changes Aren't Saved" testid="plan-leave">
          <button type="button" onClick={() => save()} disabled={pending} className={linkLg}>
            Save Plan
          </button>
          <button type="button" onClick={() => router.push(leaveTo)} className={linkLg}>
            Switch Days Anyway
          </button>
          <button type="button" onClick={() => setLeaveTo(null)} className={linkLg}>
            Stay Here
          </button>
        </Notice>
      )}

      {asksKind && (
        <KindOfDay
          kinds={kinds}
          times={timesChosen ? rangeLabel(start, until) : null}
          replaces={timed.length > 0}
          arrived={arrived}
          onPick={(choice, pace) => buildAs({ choice, pace })}
          onQuick={quickState === 'ok' && !problem ? () => buildAs(null) : null}
          onClose={closeKind}
        />
      )}

      <section
        aria-label="Your Day"
        hidden={asksAlone && timed.length === 0}
        className={`${asksAlone && timed.length === 0 ? 'hidden' : 'grid'} border border-[#E7E6EB] bg-white ${folded ? 'px-4 py-1 md:px-5' : 'gap-5 p-4 md:p-5'} ${CARD_RADIUS}`}
        data-testid="plan-setup"
        data-folded={folded ? 'yes' : 'no'}
      >
        {/* Round 5, W2 B: once there are stops, the setup is one plain line with Change. */}
        {timed.length > 0 && (
          <div className={`flex flex-wrap items-center justify-between gap-x-4 ${folded ? '' : '-mb-2 border-b border-[#E7E6EB] pb-2'}`}>
            <p className="min-w-0 font-subhead text-[15px] font-semibold text-ink" data-testid="plan-setup-line">
              {setupLine}
            </p>
            <button
              type="button"
              aria-expanded={!folded}
              aria-controls="plan-setup-full"
              onClick={() => setSetupOpen(!setupOpen)}
              className={`${link} gap-1.5`}
              data-testid="plan-setup-change"
            >
              <Pencil className="size-4" aria-hidden="true" />
              {folded ? 'Change' : 'Close'}
              <span className="sr-only"> Your Day Setup</span>
            </button>
          </div>
        )}
        <div id="plan-setup-full" hidden={folded} className={folded ? 'hidden' : 'contents'}>
        {/* D1 A: the day. */}
        <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
          <legend className="mb-1 font-subhead text-base font-semibold text-ink">Day</legend>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((d) => (
              <ChipRadio
                key={d}
                name="plan-date"
                checked={d === props.date}
                onChange={() => goTo(d)}
                label={chipLabel(d, props.today)}
                sub={plannedDates.has(d) ? 'Planned' : undefined}
                testid="plan-date-chip"
                value={d}
              />
            ))}
          </div>
          <div>
            <button type="button" onClick={() => dialogRef.current?.showModal()} className={`${link} gap-2`} data-testid="plan-pick-date">
              <CalendarDays className="size-4" aria-hidden="true" />
              Pick a Date{morePlanned > 0 && ` · ${morePlanned} More Planned`}
            </button>
          </div>
        </fieldset>

        {/* D2 C: the window. */}
        <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
          <legend className="mb-1 font-subhead text-base font-semibold text-ink">Window</legend>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4" role="radiogroup" aria-label="Quick Windows">
            {WINDOW_KEYS.map((k) => {
              const w = WINDOWS[k]
              const on = windowOf(start, until) === k
              return (
                <label
                  key={k}
                  className={`grid min-h-14 min-w-0 cursor-pointer content-center gap-0.5 bg-white px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${TILE_RADIUS} ${
                    on ? 'border-2 border-ground' : 'border border-[#85838A]'
                  }`}
                  data-testid="plan-window"
                  data-window={k}
                >
                  <input type="radio" name="plan-window" value={k} checked={on} onChange={() => setWindow(w.start, w.until)} className="sr-only" />
                  <span className="flex items-center gap-1.5 font-subhead text-base font-semibold text-ink">
                    {on && <Check />}
                    {w.label}
                  </span>
                  <span className="whitespace-nowrap font-subhead text-sm text-charcoal">{rangeLabel(w.start, w.until)}</span>
                </label>
              )
            })}
          </div>
          <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
            <label className="grid gap-1 font-subhead text-sm font-semibold text-charcoal">
              From
              <select
                ref={fromRef}
                value={start}
                onChange={(e) => setWindow(Number(e.target.value), until)}
                data-testid="plan-from"
                className={select}
              >
                {withValue(FROM_CHOICES, start).map((m) => (
                  <option key={m} value={m}>
                    {timeOption(m)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 font-subhead text-sm font-semibold text-charcoal">
              Until
              <select
                ref={untilRef}
                value={until}
                onChange={(e) => {
                  const u = Number(e.target.value)
                  setWindow(start, u)
                  if (u <= start) setTimeout(() => untilRef.current?.focus(), 0)
                }}
                aria-invalid={untilInvalid || undefined}
                aria-describedby={untilInvalid ? 'plan-until-error' : undefined}
                data-testid="plan-until"
                className={`${select} ${untilInvalid ? 'border-2 border-ink' : ''}`}
              >
                {withValue(UNTIL_CHOICES, until).map((m) => (
                  <option key={m} value={m}>
                    {timeOption(m)}
                  </option>
                ))}
              </select>
              {untilInvalid && (
                <span id="plan-until-error" className="font-subhead text-sm font-semibold text-ink" data-testid="plan-until-error">
                  Pick an Until Time After {clock(start)}
                </span>
              )}
            </label>
          </div>
          {!untilInvalid && (
            <p className="font-subhead text-sm text-charcoal" data-testid="plan-status">
              {statusLine(schedule)}
            </p>
          )}
          <Switch
            on={oneStop}
            onChange={setOneStop}
            label="Just One Stop"
            sub="One place in this window"
          />
        </fieldset>

        {/* D3 A: Busy, only ever "Busy". */}
        <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0" id="plan-busy" data-testid="plan-busy">
          <legend className="mb-1 font-subhead text-base font-semibold text-ink">Busy Time</legend>
          <p className="font-subhead text-sm text-charcoal">We&apos;ll plan around it, with {BUSY_BUFFER} minutes either side.</p>
          {busy.map((b, i) => {
            const own = problem && problem.index === i ? problem : null
            const choices = busyChoices(start, until)
            return (
              <div
                key={i}
                role="group"
                aria-label={`${busyLabel(b)}, Busy`}
                className={`grid gap-2 border bg-white p-3 ${TILE_RADIUS} ${own ? 'border-2 border-ink' : 'border-[#85838A]'}`}
                data-testid="plan-busy-row"
              >
                <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
                  <label className="grid gap-1 font-subhead text-sm font-semibold text-charcoal">
                    From
                    <select
                      ref={(el) => {
                        busyFromRefs.current[i] = el
                      }}
                      value={b.starts}
                      onChange={(e) => {
                        setBusy(busy.map((x, j) => (j === i ? { ...x, starts: Number(e.target.value) } : x)))
                        edited()
                      }}
                      aria-invalid={own ? true : undefined}
                      className={select}
                      data-testid="plan-busy-from"
                    >
                      {withValue(choices.filter((m) => m < MIDNIGHT), b.starts).map((m) => (
                        <option key={m} value={m}>
                          {timeOption(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 font-subhead text-sm font-semibold text-charcoal">
                    Until
                    <select
                      value={b.ends}
                      onChange={(e) => {
                        setBusy(busy.map((x, j) => (j === i ? { ...x, ends: Number(e.target.value) } : x)))
                        edited()
                      }}
                      aria-invalid={own ? true : undefined}
                      className={select}
                      data-testid="plan-busy-until"
                    >
                      {withValue(choices, b.ends).map((m) => (
                        <option key={m} value={m}>
                          {timeOption(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setBusy(busy.filter((_, j) => j !== i))
                      edited()
                      focusBusy.current = i < busy.length - 1 ? i : 'add'
                    }}
                    aria-label={`Remove Busy Time, ${busyLabel(b)}`}
                    className={`${link} gap-1.5`}
                  >
                    <X className="size-4" aria-hidden="true" />
                    Remove
                  </button>
                </div>
                {own && (
                  <p className="font-subhead text-sm font-semibold text-ink" data-testid="plan-busy-error">
                    {own.kind === 'overlap'
                      ? `Overlaps Your ${busyLabel(own.other)} Busy Time`
                      : own.kind === 'order'
                        ? 'Pick an Until Time After Its From'
                        : 'Keep It Inside Your Window'}
                  </p>
                )}
              </div>
            )
          })}
          <div>
            {busy.length >= MAX_BUSY ? (
              <p className="font-subhead text-sm text-ink" data-testid="plan-busy-max">
                {MAX_BUSY} of {MAX_BUSY} Busy Times. Remove One to Add Another.
              </p>
            ) : (
              <button
                ref={addBusyRef}
                type="button"
                disabled={untilInvalid}
                onClick={() => {
                  setBusy([...busy, nextBusy(busy, start, until)])
                  edited()
                  focusBusy.current = busy.length
                }}
                className={`${TARGET} gap-2 border border-ground/30 bg-white px-4 font-subhead text-[15px] font-semibold text-ink hover:border-ground disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
                data-testid="plan-busy-add"
              >
                <Plus className="size-4" aria-hidden="true" />
                Add Busy Time
              </button>
            )}
          </div>
        </fieldset>

        <StartFrom from={props.from} onAnnounce={setAnnounce} />

        <Chips
          legend="Getting Around"
          value={mode}
          options={[
            { key: 'drive', label: 'Drive', icon: <Car className="size-4" aria-hidden="true" /> },
            { key: 'walk', label: 'Walk', icon: <Footprints className="size-4" aria-hidden="true" /> },
          ]}
          onChange={(v) => {
            setMode(v as TravelMode)
            edited()
          }}
        />

        {!problem && !untilInvalid && ableToBuild && !asksKind && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {state === 'ok' && (
              <button type="button" onClick={() => build()} data-testid="plan-build" className={primary}>
                {timed.length ? 'Build My Day Again' : 'Build My Day'}
              </button>
            )}
            <button
              ref={pickRef}
              type="button"
              onClick={askKind}
              className={`${TARGET} border border-ground/30 bg-white px-5 font-subhead text-base font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`}
              data-testid="plan-pick-kind"
            >
              Pick a Kind of Day
            </button>
            {timed.length > 0 && <p className="font-subhead text-sm text-charcoal">Building again replaces the stops below.</p>}
          </div>
        )}

        {props.ai && ableToBuild && state === 'ok' && !problem && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              askHelper()
            }}
            data-testid="plan-ai"
            className="grid gap-2 border-t border-[#E7E6EB] pt-4"
          >
            <label htmlFor="plan-ai-text" className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal">
              <Sparkles className="size-4" aria-hidden="true" />
              Tell Us Your Day
            </label>
            <textarea
              id="plan-ai-text"
              value={wish}
              onChange={(e) => setWish(e.target.value.slice(0, PLAN_AI_MAX_INPUT))}
              maxLength={PLAN_AI_MAX_INPUT}
              rows={2}
              placeholder="Dinner, then something with live music"
              aria-describedby="plan-ai-fine"
              className={`min-h-11 w-full resize-y border border-ground/30 bg-white px-3 py-2 font-subhead text-[15px] text-ink ${TILE_RADIUS} ${FOCUS_RING}`}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="submit"
                disabled={asking || !wish.trim()}
                data-testid="plan-ai-submit"
                className={`${TARGET} border border-ground bg-white px-5 font-subhead text-[15px] font-semibold text-ink hover:bg-ground/5 disabled:opacity-70 ${PILL_RADIUS} ${FOCUS_RING}`}
              >
                {asking ? 'Planning…' : 'Plan It for Me'}
              </button>
              <p className="font-subhead text-sm tabular-nums text-charcoal" aria-hidden="true">
                {wish.length}/{PLAN_AI_MAX_INPUT}
              </p>
            </div>
            <p id="plan-ai-fine" className="font-subhead text-sm text-charcoal">
              Our AI helper drafts from places near you. We don&apos;t keep what you type.
            </p>
          </form>
        )}
        </div>
      </section>

      {/* Edge states: a heading and buttons, never colour alone. */}
      {state === 'passed' && !asksAlone && (
        <Notice heading="Today's Window Has Passed" testid="plan-edge-passed">
          <button type="button" onClick={() => withSetup(() => fromRef.current?.focus())} className={linkLg}>
            Change Window
          </button>
          <button type="button" onClick={() => goTo(addDays(props.today, 1))} className={linkLg}>
            Plan Tomorrow
          </button>
        </Notice>
      )}
      {state === 'busy-full' && !problem && !asksAlone && (
        <Notice heading="No Time Left to Plan" testid="plan-edge-busy-full">
          <button type="button" onClick={() => withSetup(() => fromRef.current?.focus())} className={linkLg}>
            Change Window
          </button>
          <button type="button" onClick={() => withSetup(() => busyFromRefs.current[0]?.focus())} className={linkLg}>
            Edit Busy Times
          </button>
        </Notice>
      )}
      {state === 'too-short' && !problem && !asksAlone && (
        <Notice heading="Not Enough Time for a Stop" testid="plan-edge-too-short">
          <button type="button" onClick={() => withSetup(() => fromRef.current?.focus())} className={linkLg}>
            Change Window
          </button>
        </Notice>
      )}
      {state === 'ok' && empty && (
        <Notice heading="Nothing Open Then Near You" testid="plan-edge-empty">
          <button type="button" onClick={() => withSetup(() => fromRef.current?.focus())} className={linkLg}>
            Change Window
          </button>
          <button type="button" onClick={() => dialogRef.current?.showModal()} className={linkLg}>
            Pick Another Day
          </button>
        </Notice>
      )}
      {!ableToBuild && timed.length === 0 && (
        <Notice heading={props.origin ? 'Save a Few Places to Plan From' : 'Add Your Area to Plan a Day'} testid="plan-edge-area">
          {props.origin ? (
            <Link href="/search" className={linkLg}>
              Find Places
            </Link>
          ) : (
            <Link href={AREA_HREF} className={linkLg}>
              Set My Area
            </Link>
          )}
        </Notice>
      )}
      {already && (
        <Notice heading={`You Have a Plan for ${dayLabel(props.date)}`} testid="plan-edge-already">
          <button type="button" onClick={() => setAlready(false)} className={linkLg}>
            Open It
          </button>
          <button type="button" onClick={() => (props.ask ? askKind() : build())} className={linkLg}>
            Start Over
          </button>
        </Notice>
      )}
      {props.hoursChanged && isSaved && (
        <Notice heading={`Hours Changed · ${props.hoursChanged}`} testid="plan-edge-hours">
          <button type="button" onClick={() => build({ prefer: stops.map((s) => s.id) })} className={linkLg}>
            Rebuild Around It
          </button>
        </Notice>
      )}

      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
      {note && (
        <p ref={noteRef} tabIndex={-1} className={`font-subhead text-[15px] text-ink ${FOCUS_RING}`} data-testid="plan-note">
          {note}
        </p>
      )}

      {timed.length > 0 && (
        <section aria-labelledby="plan-day-list" className="grid gap-4" data-testid="plan-day">
          <h2 id="plan-day-list" className="sr-only">
            Your Day, Stop by Stop
          </h2>
          {strip && <DayStrip strip={strip} />}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:hidden">
            {/* "Map", not "Show Map": with "Route:" beside it, both still fit one row at 390, so stop 1 clears the Save bar.
                One fixed name; aria-expanded says whether it's open (Creative r5 re-walk). */}
            <button
              type="button"
              aria-expanded={showMap}
              aria-controls="plan-map-box"
              onClick={() => setShowMap(!showMap)}
              className={`${TARGET} gap-2 border border-ground/30 bg-white px-4 font-subhead text-[15px] font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`}
              data-testid="plan-map-toggle"
            >
              <MapIcon className="size-4" aria-hidden="true" />
              Map
            </button>
            <div className="md:hidden">
              <RouteLinks routes={routes} where="top" />
            </div>
          </div>
          {/* V5 C: the map beside the list on a computer, behind the button on a phone. */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
            <div id="plan-map-box" className={`${showMap ? 'block' : 'hidden'} lg:sticky lg:top-4 lg:order-last lg:block`}>
              <DayMap timed={timed} busy={busy} origin={props.origin} from={props.from} />
            </div>
            <ol className="m-0 grid min-w-0 list-none gap-0 p-0" data-testid="plan-timeline">
              {startLeg && (
                <li className="grid">
                  <StartLegCard leg={startLeg} from={props.from} near={nearMost} />
                </li>
              )}
              {items.map((item) =>
                item.type === 'busy' ? (
                  <Fragment key={`busy:${item.index}`}>
                    {item === undoAt && undoRow}
                    <li className="grid py-2">
                      <BusyBand busy={item.busy} onEdit={() => withSetup(() => busyFromRefs.current[item.index]?.focus())} />
                    </li>
                  </Fragment>
                ) : (
                  <StopItem key={`stop:${item.stop.place.id}`} undo={item === undoAt ? undoRow : null}>
                    {(item.index > 0 || startLeg) && <LegRow stop={item.stop} first={item.index === 0} />}
                    <Stop
                      stop={item.stop}
                      index={item.index}
                      count={timed.length}
                      mode={mode}
                      open={openStop === item.stop.place.id}
                      nextUp={item.index === upIndex ? upLine : null}
                      changeRef={(el) => {
                        if (el) changeRefs.current.set(item.stop.place.id, el)
                        else changeRefs.current.delete(item.stop.place.id)
                      }}
                      onToggle={() => toggleStop(item.stop.place.id)}
                      onDone={() => doneStop(item.stop.place.id)}
                      swapping={panel?.kind === 'swap' && panel.index === item.index}
                      onMinutes={(m) => {
                        change(stops.map((s, j) => (j === item.index ? { ...s, minutes: m } : s)), `${item.stop.place.name}: ${durationLabel(m)}.`)
                      }}
                      onMove={(by) => moveBy(item.index, by)}
                      onRemove={() => removeAt(item.index)}
                      onSwap={() => setPanel(panel?.kind === 'swap' && panel.index === item.index ? null : { kind: 'swap', index: item.index })}
                    >
                      {panel?.kind === 'swap' && panel.index === item.index && (
                        <SwapPanel
                          options={swapOptions(timed, item.index, picked ? props.pool.filter((p) => keepsTo(picked.choice, p)) : props.pool, mode)}
                          name={item.stop.place.name}
                          onPick={(p) => {
                            change(swapStop(stops, item.index, p.place, item.stop.starts), `${p.place.name} in place of ${item.stop.place.name}.`)
                            setOpenStop(null)
                            focusAfter.current = () => changeRefs.current.get(p.place.id)?.focus()
                          }}
                          onClose={() => setPanel(null)}
                        />
                      )}
                    </Stop>
                  </StopItem>
                )
              )}
              {removed && !undoAt && undoRow}
            </ol>
          </div>
        </section>
      )}

      {(timed.length > 0 || (ableToBuild && state === 'ok' && !asksKind)) && (
        <div className="grid gap-3">
          <div>
            <button
              type="button"
              disabled={stops.length >= MAX_STOPS}
              aria-expanded={panel?.kind === 'add'}
              onClick={() => setPanel(panel?.kind === 'add' ? null : { kind: 'add' })}
              data-testid="plan-add"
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
              onPick={(p) => change(addStop(stops, timed, p, startFrom(start, isToday ? props.now : null)), `${p.name} added.`)}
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

      {(timed.length > 0 || saved) && (
        // One card from md up. On a phone the card is `contents`: the bar is only Save Plan and Add to
        // Calendar, sticky at the bottom; the rest falls under the list (Creative build check 12-21, Q1).
        <div className="grid gap-2 max-md:contents md:rounded-2xl md:border md:border-[#E7E6EB] md:bg-white md:p-5" data-testid="plan-footer-card">
          <div
            className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#E7E6EB] bg-white px-4 py-3 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0"
            data-testid="plan-footer"
            data-quick-bar="shown"
          >
            <button type="button" onClick={() => save()} disabled={pending || stops.length === 0 || isSaved} data-testid="plan-save" className={primary}>
              {isSaved ? (
                <>
                  <Tick className="mr-1.5 size-4" aria-hidden="true" />
                  Saved
                </>
              ) : pending ? (
                'Saving…'
              ) : (
                'Save Plan'
              )}
            </button>
            {/* Always shown (founder 12-20): before the plan is saved, one tap saves it, then the file comes. */}
            {isSaved ? (
              <a
                href={calendarHref}
                onClick={() => {
                  setCalendarTaken(true)
                  setCalendarStale(false)
                }}
                className={`${linkLg} gap-2`}
                data-testid="plan-calendar"
              >
                <CalendarPlus className="size-4" aria-hidden="true" />
                Add to Calendar
              </a>
            ) : (
              <button
                type="button"
                // The calendar link is a route that downloads a .ics file, not a page: the router can't fetch it.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                onClick={() => save(() => window.location.assign(calendarHref))}
                disabled={pending || stops.length === 0}
                aria-describedby="plan-calendar-saves"
                className={`${linkLg} gap-2 disabled:opacity-70`}
                data-testid="plan-calendar"
              >
                <CalendarPlus className="size-4" aria-hidden="true" />
                Add to Calendar
              </button>
            )}
            {isSaved && calendarStale && (
              <p className="font-subhead text-sm font-semibold text-ink" data-testid="plan-calendar-stale">
                Calendar File Out of Date
              </p>
            )}
            {/* On a phone the Save button's own "Saved" says it. */}
            {dirty && stops.length > 0 && (
              <p className="hidden font-subhead text-sm font-semibold text-ink md:block" data-testid="plan-unsaved">
                Not Saved Yet
              </p>
            )}
            {routes.map((r) => (
              <a key={r.label} href={r.url} target="_blank" rel="noopener noreferrer" className={`${linkLg} gap-2 max-md:hidden`} data-testid="plan-route">
                <MapIcon className="size-4" aria-hidden="true" />
                {r.label}
              </a>
            ))}
          </div>
          {timed.length > 0 && (
            <div className="md:hidden">
              <RouteLinks routes={routes} where="end" />
            </div>
          )}
          {(!isSaved || busy.length > 0) && stops.length > 0 && (
            <div className={`${busy.length > 0 ? 'flex' : 'hidden md:flex'} flex-wrap items-center gap-x-4 gap-y-1`}>
              {!isSaved && (
                <p id="plan-calendar-saves" className="hidden font-subhead text-sm text-charcoal md:block">
                  Add to Calendar saves your plan first.
                </p>
              )}
              {busy.length > 0 && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 font-subhead text-sm text-ink">
                  <input type="checkbox" checked={includeBusy} onChange={(e) => setIncludeBusy(e.target.checked)} className={`size-5 accent-ground ${FOCUS_RING}`} />
                  Include Busy Times
                </label>
              )}
            </div>
          )}
          {saved && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {confirmClear ? (
                <span className="flex flex-wrap items-center gap-x-3">
                  <span className="font-subhead text-sm text-ink">Clear the whole day?</span>
                  <button type="button" disabled={pending} onClick={clear} className={link}>
                    Yes, Clear It
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)} className={link}>
                    Keep It
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmClear(true)} className={link} data-testid="plan-clear">
                  Clear Plan
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-1">
        <p className="flex items-start gap-2 font-subhead text-sm text-charcoal">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Travel times are estimates from distance. Check hours before you go.
        </p>
        <ReminderLine reminder={props.reminder} />
      </div>

      <DateDialog
        dialogRef={dialogRef}
        today={props.today}
        chosen={props.date}
        planned={plannedDates}
        onPick={(d) => {
          dialogRef.current?.close()
          goTo(d)
        }}
      />
    </div>
  )
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

/** The choices, with `value` added in order when it isn't one (an older plan). */
function withValue(choices: readonly number[], value: number): number[] {
  return choices.includes(value) ? [...choices] : [...choices, value].sort((a, b) => a - b)
}

function Check() {
  return <span aria-hidden="true" className="mb-1 inline-block h-[5px] w-[10px] -rotate-45 border-b-2 border-l-2 border-current" />
}

function Notice({ heading, testid, children }: { heading: string; testid: string; children?: React.ReactNode }) {
  return (
    <section className={`grid gap-1 border-2 border-ink bg-white px-4 py-3 ${CARD_RADIUS}`} data-testid={testid} aria-label={heading}>
      <h2 className="font-subhead text-[17px] font-semibold text-ink">{heading}</h2>
      {children && <div className="flex flex-wrap items-center gap-x-5 gap-y-1">{children}</div>}
    </section>
  )
}

function ChipRadio({
  name,
  value,
  checked,
  onChange,
  label,
  sub,
  testid,
}: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  label: string
  sub?: string
  testid: string
}) {
  return (
    <label
      className={`${TARGET} cursor-pointer gap-1.5 bg-white font-subhead text-[15px] font-semibold text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${PILL_RADIUS} ${
        checked ? 'border-2 border-ground pl-[9px] pr-[10px]' : 'border border-[#85838A] px-[11px] hover:border-ground'
      }`}
      data-testid={testid}
      data-date={value}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      {checked && <Check />}
      {label}
      {sub && <span className="font-normal text-charcoal">· {sub}</span>}
    </label>
  )
}

function Switch({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex min-h-11 w-full items-center justify-between gap-3 text-left ${FOCUS_RING}`}
      data-testid="plan-one-stop"
    >
      <span className="grid">
        <span className="font-subhead text-base font-semibold text-ink">{label}</span>
        <span className="font-subhead text-sm text-charcoal">{sub}</span>
      </span>
      <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full border ${on ? 'border-ground bg-ground' : 'border-[#85838A] bg-[#ECEBEF]'}`}>
        <span className={`absolute top-[3px] size-5 rounded-full ${on ? 'left-[23px] bg-white' : 'left-[3px] bg-[#85838A]'}`} />
      </span>
    </button>
  )
}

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
      <legend className="mb-1 font-subhead text-base font-semibold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = o.key === value
          return (
            <label
              key={o.key}
              className={`${TARGET} cursor-pointer gap-2 bg-white font-subhead text-[15px] font-semibold text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ground ${PILL_RADIUS} ${
                on ? 'border-2 border-ground pl-[9px] pr-[10px]' : 'border border-[#85838A] px-[11px] hover:border-ground'
              }`}
            >
              <input type="radio" name={legend} value={o.key} checked={on} onChange={() => onChange(o.key)} className="sr-only" />
              {on && <Check />}
              {o.icon}
              {o.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** D5 A: the plans coming up, 5 then Show N More Plans. */
function YourPlans({ plans, current, onOpen }: { plans: UpcomingPlan[]; current: string; onOpen: (date: string) => void }) {
  const [all, setAll] = useState(false)
  const shown = all ? plans : plans.slice(0, PLANS_SHOWN)
  return (
    <section aria-labelledby="your-plans" className={`grid gap-1 border border-[#E7E6EB] bg-white p-4 md:p-5 ${CARD_RADIUS}`} data-testid="plan-your-plans">
      <h2 id="your-plans" className="font-subhead text-base font-semibold text-ink">
        Your Plans
      </h2>
      <ul className="m-0 grid list-none gap-0 p-0">
        {shown.map((p) => {
          const here = p.date === current
          return (
            <li key={p.date} className="border-t border-[#E7E6EB] first:border-t-0">
              <a
                href={`${PLAN_HREF}?date=${p.date}`}
                onClick={(e) => {
                  e.preventDefault()
                  onOpen(p.date)
                }}
                aria-current={here ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-between gap-3 py-2 font-subhead text-[15px] text-ink no-underline ${FOCUS_RING}`}
                data-testid="plan-your-plans-row"
              >
                <span className="grid min-w-0">
                  <span className="font-semibold">
                    {dayLabel(p.date)}
                    {here && <span className="font-normal text-charcoal"> · Showing</span>}
                  </span>
                  <span className="text-sm text-charcoal">{planMeta(p)}</span>
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
              </a>
            </li>
          )
        })}
      </ul>
      {plans.length > PLANS_SHOWN && !all && (
        <div>
          <button type="button" onClick={() => setAll(true)} className={link}>
            Show {plans.length - PLANS_SHOWN} More {plans.length - PLANS_SHOWN === 1 ? 'Plan' : 'Plans'}
          </button>
        </div>
      )}
    </section>
  )
}

/** D3 A: a Busy band in the timeline. Only ever "Busy". */
function BusyBand({ busy, onEdit }: { busy: Busy; onEdit: () => void }) {
  return (
    <div
      role="group"
      aria-label={`${busyLabel(busy)}, Busy`}
      className={`grid grid-cols-[88px_minmax(0,1fr)] gap-3 border border-[#85838A] bg-[#ECEBEF] p-4 md:grid-cols-[104px_minmax(0,1fr)] ${CARD_RADIUS}`}
      data-testid="plan-busy-band"
    >
      <p className="grid content-start">
        <span className="whitespace-nowrap font-headline text-[19px] leading-tight tabular-nums text-ink">{clock(busy.starts)}</span>
        <span className="whitespace-nowrap font-subhead text-sm tabular-nums text-ink">to {busy.ends >= MIDNIGHT ? '12:00 AM' : clock(busy.ends)}</span>
      </p>
      <div className="grid min-w-0 gap-0.5">
        <p className={eyebrow.replace('text-charcoal', 'text-ink')}>Busy</p>
        <p className="font-subhead text-sm text-ink">Allowing {BUSY_BUFFER} min Before and After</p>
        <div>
          <button type="button" onClick={onEdit} className={link}>
            Edit
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Round 4, V6: the first leg, above stop 1, as a Starting From card.
 * "From Your Location · Leave by about 9:55 AM · About 5 min drive · Under 1 mi".
 */
function StartLegCard({ leg, from, near }: { leg: StartLeg; from: PlanFrom; near: boolean }) {
  const Icon = from === 'here' ? LocateFixed : MapPin
  return (
    <div className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 border border-[#E7E6EB] bg-[#F4F4F7] px-4 py-3 ${CARD_RADIUS}`} data-testid="plan-start-leg">
      <Icon className="mt-0.5 size-4 text-ink" aria-hidden="true" />
      <div className="grid min-w-0 gap-0.5">
        <p className="font-subhead text-[15px] font-semibold text-ink">{from === 'here' ? 'From Your Location' : 'From Your Area'}</p>
        <p className="font-subhead text-sm text-ink">
          Leave by about <span className="tabular-nums">{clock(leg.leaveBy)}</span>
          <span className="text-charcoal"> · {leg.label}</span>
        </p>
        {near && <p className="font-subhead text-sm text-charcoal">Most Stops Are Near Your Start</p>}
      </div>
    </div>
  )
}

/**
 * The quiet line between two stops (founder 12-20, V2 A): any free time, then
 * "Leave by 10:50 AM · About 10 min drive · 1.4 mi". After Busy the trip is
 * from the stop before Busy, and the line says so.
 */
/**
 * The route links on a phone, where they're out of the sticky bar (Creative 12-21):
 * "Open Route: Before Busy · After Busy" under the strip key and after the list.
 */
function RouteLinks({ routes, where }: { routes: readonly { label: string; url: string }[]; where: 'top' | 'end' }) {
  if (routes.length === 0) return null
  const one = routes.length === 1
  return (
    <p className="flex flex-wrap items-center gap-x-2 font-subhead text-[15px] text-ink" data-testid={`plan-routes-${where}`}>
      {/* At the top, Show Map beside it already has the map icon: one row at 390 (Creative r5 SHOULD). */}
      {where === 'end' && <MapIcon className="size-4" aria-hidden="true" />}
      {/* At the top it shares a row with Show Map, so the label goes (first screen at 390, Creative v3). */}
      {/* The route word at the top too (Creative r5 N6), short so it still shares Show Map's row at 390. */}
      {!one && <span className="font-semibold">{where === 'end' ? 'Open Route:' : 'Route:'}</span>}
      {routes.map((r, i) => (
        <span key={r.label} className="flex items-center gap-x-2">
          {i > 0 && <span aria-hidden="true">·</span>}
          <a href={r.url} target="_blank" rel="noopener noreferrer" aria-label={r.label} className={linkLg} data-testid="plan-route-phone">
            {one ? r.label : r.label.replace(/^Route /, '')}
          </a>
        </span>
      ))}
    </p>
  )
}

function LegRow({ stop, first }: { stop: TimedStop; first: boolean }) {
  const line = legLine(stop)
  const free = !first && stop.wait >= 10
  if (!line && !free) return <span aria-hidden="true" className="ml-[13px] block h-3 border-l-2 border-dashed border-ground/25" />
  // Next door is a few steps: never the car (Creative 12-21).
  const Icon = stop.travel?.mode === 'walk' || (stop.travel && nextDoor(stop.travel)) ? Footprints : Car
  return (
    <div className="ml-[13px] grid gap-1 border-l-2 border-dashed border-ground/25 py-2 pl-[25px]">
      {free && (
        <p className="font-subhead text-sm text-charcoal" data-testid="plan-free">
          {durationLabel(stop.wait)} Free
        </p>
      )}
      {line && (
        <p className="flex flex-wrap items-center gap-x-2 font-subhead text-sm text-charcoal" data-testid="plan-travel">
          <Icon className="size-3.5" aria-hidden="true" />
          {line}
        </p>
      )}
    </div>
  )
}

/** A stop's list item, with the Undo row before it when the removed stop sat just before it. */
function StopItem({ undo, children }: { undo: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      {undo}
      <li className="grid">{children}</li>
    </>
  )
}

/**
 * Round 5, W3 B: a stop reads first (time, purpose, name, where, why, Directions),
 * and the controls sit behind Change, one stop at a time.
 */
function Stop({
  stop: t,
  index,
  count,
  mode,
  open,
  nextUp,
  changeRef,
  swapping,
  onToggle,
  onDone,
  onMinutes,
  onMove,
  onRemove,
  onSwap,
  children,
}: {
  stop: TimedStop
  index: number
  count: number
  mode: TravelMode
  open: boolean
  /** On the plan's own day, this stop's Next Up line ("Leave by about 9:50 AM"), else null. */
  nextUp: string | null
  changeRef: (el: HTMLButtonElement | null) => void
  swapping: boolean
  onToggle: () => void
  onDone: () => void
  onMinutes: (m: number) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
  onSwap: () => void
  children?: React.ReactNode
}) {
  const p = t.place
  const n = index + 1
  const purpose = purposeOf(p, t.starts)
  const where = whereOf(p, purpose)
  const kind = kindLine(p, purpose)
  const why = stopWhy(p, { starts: t.starts, added: t.added })
  // Hours only when they say something the time doesn't: none listed, or a note.
  const showHours = !p.event && (!p.hours || !!p.note)
  const directions = directionsUrl(p)
  const lengths = LENGTH_CHOICES.includes(t.minutes) ? LENGTH_CHOICES : [...LENGTH_CHOICES, t.minutes].sort((a, b) => a - b)
  const panelId = `plan-change-${p.id}`
  const first = index === 0
  const last = index === count - 1
  const icon = `${TARGET} gap-1.5 border border-ground/20 bg-white px-3 font-subhead text-sm font-semibold text-ink hover:border-ground aria-disabled:opacity-40 ${PILL_RADIUS} ${FOCUS_RING}`
  return (
    <article
      className={`grid gap-3 border bg-white p-4 ${nextUp ? 'border-2 border-ink' : 'border-[#E7E6EB]'} ${CARD_RADIUS}`}
      data-testid="plan-stop"
      data-place={p.id}
      data-open={open ? 'yes' : 'no'}
    >
      <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 md:grid-cols-[104px_minmax(0,1fr)]">
        <p className="grid content-start">
          <span className="whitespace-nowrap font-headline text-[19px] leading-tight tabular-nums text-ink" data-testid="plan-stop-time">
            {clock(t.starts)}
          </span>
          <span className="whitespace-nowrap font-subhead text-sm tabular-nums text-charcoal">to {clock(t.ends)}</span>
          {/* V3 B: what the stop is for, under its time. */}
          <span className="mt-1 font-subhead text-[13px] font-semibold leading-tight text-ink" data-testid="plan-stop-purpose">
            {purpose}
          </span>
        </p>
        <div className="grid min-w-0 content-start gap-1">
          {nextUp && (
            <p className="grid gap-0.5" data-testid="plan-next-up">
              <span className="font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-ink">Next Up</span>
              {/* The same line as the My Account card (Creative r5 S2). */}
              <span className="font-subhead text-[15px] font-semibold text-ink" data-testid="plan-next-up-line">
                {nextUp}
              </span>
            </p>
          )}
          <h3 className="flex items-start gap-2 font-subhead text-[17px] font-semibold leading-snug text-ink">
            <span
              aria-hidden="true"
              className="mt-px grid size-6 shrink-0 place-items-center rounded-full bg-[#1D1C1D] text-[13px] font-semibold leading-none text-white"
              data-testid="plan-stop-number"
            >
              {n}
            </span>
            <span className="min-w-0">
              <span className="sr-only">Stop {n}: </span>
              {p.name}
            </span>
          </h3>
          {/* W1 A: where it is, the street the listing page shows; "In Person" for shopping. */}
          <p className="flex items-start gap-1.5 font-subhead text-sm text-ink" data-testid="plan-where" data-address={where.address ? 'yes' : 'no'}>
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">
              {where.lead && <b className="font-semibold">{where.lead} · </b>}
              {where.text}
            </span>
          </p>
          {kind && (
            <p className="font-subhead text-sm text-charcoal" data-testid="plan-kind">
              {kind}
            </p>
          )}
          {showHours && (
            <p className="font-subhead text-sm text-ink" data-testid="plan-hours">
              {t.hoursLine}
            </p>
          )}
          {why && (
            <p className="font-subhead text-sm text-charcoal" data-testid="plan-why">
              {why}
            </p>
          )}
          {t.help.map((h) => (
            <p key={h} className="flex items-start gap-1.5 font-subhead text-sm font-semibold text-ink" data-testid="plan-help">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {h}
            </p>
          ))}
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            {directions && (
              <a
                href={directions.replace('?api=1', `?api=1&travelmode=${mode === 'walk' ? 'walking' : 'driving'}`)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Directions to ${p.name}`}
                className={nextUp ? `${directionsBtn} border-ink bg-ink text-white hover:bg-ink/90` : `${directionsBtn} border-ground/30 bg-white text-ink hover:border-ground`}
                data-testid="plan-directions"
              >
                <MapPin className="size-4" aria-hidden="true" />
                Directions
              </a>
            )}
            <button
              ref={changeRef}
              type="button"
              onClick={onToggle}
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={`Change Stop ${n}`}
              className={`${link} gap-1.5`}
              data-testid="plan-stop-change"
            >
              <Pencil className="size-4" aria-hidden="true" />
              Change
            </button>
          </div>
        </div>
      </div>
      <div id={panelId} hidden={!open} className="grid gap-3 border-t border-[#E7E6EB] pt-3" data-testid="plan-change">
        {open && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <label className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal">
                Stay
                <select
                  value={t.minutes}
                  disabled={!!p.event}
                  onChange={(e) => onMinutes(Number(e.target.value))}
                  aria-label={actionName('Stay', p.name)}
                  className={`min-h-11 border border-ground/30 bg-white px-2 font-subhead text-[15px] font-normal text-ink disabled:opacity-70 ${TILE_RADIUS} ${FOCUS_RING}`}
                >
                  {lengths.map((m) => (
                    <option key={m} value={m}>
                      {durationLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
              {/* aria-disabled, not disabled: focus stays put and the end says why (round 5 build rule).
                  Earlier and Later stay together on one row (Creative r5 N4). */}
              <span className="flex items-center gap-3">
                <button type="button" onClick={() => onMove(-1)} aria-disabled={first} aria-label={actionName('Move Earlier', p.name)} className={icon}>
                  <ArrowUp className="size-4" aria-hidden="true" />
                  Earlier
                </button>
                <button type="button" onClick={() => onMove(1)} aria-disabled={last} aria-label={actionName('Move Later', p.name)} className={icon}>
                  <ArrowDown className="size-4" aria-hidden="true" />
                  Later
                </button>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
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
              <button type="button" onClick={onDone} aria-label={actionName('Done', `Stop ${n}`)} className={`${link} ml-auto`} data-testid="plan-change-done">
                Done
              </button>
            </div>
            {children}
          </>
        )}
      </div>
    </article>
  )
}

function OptionRow({ option, verb, onPick }: { option: PlaceOption; verb: string; onPick: () => void }) {
  const p = option.place
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-[#E7E6EB] bg-white py-2 pl-3 pr-2 ${TILE_RADIUS}`} data-testid="plan-option">
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate font-subhead text-[15px] font-semibold text-ink">{p.name}</span>
        <span className="font-subhead text-sm text-charcoal">
          {[p.area, SOURCE_TAG[p.source], option.miles !== null ? `${formatMiles(option.miles)} Away` : null].filter(Boolean).join(' · ')}
        </span>
        {p.event && <span className="font-subhead text-sm text-charcoal">Event · {clock(p.event.starts)}</span>}
      </span>
      <button
        type="button"
        onClick={onPick}
        aria-label={actionName(verb, p.name)}
        className={`${TARGET} border border-ground/30 bg-white px-4 font-subhead text-sm font-semibold text-ink hover:border-ground ${PILL_RADIUS} ${FOCUS_RING}`}
      >
        {verb}
      </button>
    </li>
  )
}

function SwapPanel({ options, name, onPick, onClose }: { options: PlaceOption[]; name: string; onPick: (o: PlaceOption) => void; onClose: () => void }) {
  return (
    <div className={`mt-2 grid gap-2 border border-ground/20 bg-[#F4F4F7] p-3 ${CARD_RADIUS}`} data-testid="plan-swap">
      <div className="flex items-center justify-between gap-3">
        <p className="font-subhead text-sm font-semibold text-ink">Instead of {name}</p>
        <button type="button" onClick={onClose} className={`${link} justify-center`}>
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
    <div className={`grid gap-3 border border-ground/20 bg-[#F4F4F7] p-3 md:p-4 ${CARD_RADIUS}`} data-testid="plan-add-panel">
      <div className="flex items-center justify-between gap-3">
        <p className="font-subhead text-[15px] font-semibold text-ink">Add a Stop</p>
        <button type="button" onClick={onClose} className={`${link} justify-center`}>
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
          <button type="button" onClick={() => setShown(shown + ADD_PAGE)} className={link}>
            Show More
          </button>
        </div>
      )}
    </div>
  )
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/**
 * D1 A: Pick a Date. A dialog with a month grid from this week to Today + 30:
 * one tab stop with roving focus (arrows, Home and End, Enter and Space,
 * Escape closes). Each day is named in full, with Planned or Too Far Ahead.
 */
function DateDialog({
  dialogRef,
  today,
  chosen,
  planned,
  onPick,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>
  today: string
  chosen: string
  planned: ReadonlySet<string>
  onPick: (date: string) => void
}) {
  const first = addDays(today, -weekdayOf(today))
  const last = addDays(today, PLAN_AHEAD_DAYS)
  const end = addDays(last, 6 - weekdayOf(last))
  const days: string[] = []
  for (let d = first; d <= end; d = addDays(d, 1)) days.push(d)
  const weeks: string[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  const [focus, setFocus] = useState(chosen)
  const cells = useRef(new Map<string, HTMLButtonElement | null>())
  const open = (d: string) => daysBetween(today, d) >= 0 && daysBetween(today, d) <= PLAN_AHEAD_DAYS

  function move(to: string) {
    const clamped = to < today ? today : to > last ? last : to
    setFocus(clamped)
    cells.current.get(clamped)?.focus()
  }

  function onKey(e: React.KeyboardEvent, d: string) {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (e.key in by) {
      e.preventDefault()
      move(addDays(d, by[e.key]!))
    } else if (e.key === 'Home') {
      e.preventDefault()
      move(addDays(d, -weekdayOf(d)))
    } else if (e.key === 'End') {
      e.preventDefault()
      move(addDays(d, 6 - weekdayOf(d)))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (open(d)) onPick(d)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="plan-date-dialog"
      className={`w-[min(100vw-32px,420px)] border border-[#E7E6EB] bg-white p-4 backdrop:bg-ink/40 ${CARD_RADIUS}`}
      data-testid="plan-date-dialog"
      onClose={() => setFocus(chosen)}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="plan-date-dialog" className="font-subhead text-[17px] font-semibold text-ink">
          Pick a Date
        </h2>
        <button type="button" onClick={() => dialogRef.current?.close()} className={`${link} justify-center`}>
          Close
        </button>
      </div>
      <table role="grid" aria-labelledby="plan-date-dialog" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {WEEKDAYS.map((w) => (
              <th key={w} scope="col" className="pb-1 font-subhead text-xs font-semibold text-charcoal">
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const ok = open(d)
                const isPlanned = planned.has(d)
                const ahead = daysBetween(today, d)
                const name = `${fullLabel(d)}${isPlanned ? ', Planned' : ''}${ahead < 0 ? ', Passed' : !ok ? ', Too Far Ahead · Plans Open 30 Days Ahead' : ''}`
                const day = Number(d.slice(8))
                return (
                  <td key={d} role="gridcell" aria-selected={d === chosen} className="p-0.5 text-center">
                    <button
                      ref={(el) => {
                        cells.current.set(d, el)
                      }}
                      type="button"
                      tabIndex={d === focus ? 0 : -1}
                      aria-label={name}
                      aria-disabled={!ok || undefined}
                      aria-current={d === today ? 'date' : undefined}
                      onClick={() => ok && onPick(d)}
                      onKeyDown={(e) => onKey(e, d)}
                      className={`relative grid min-h-11 w-full place-items-center font-subhead text-[15px] tabular-nums ${TILE_RADIUS} ${FOCUS_RING} ${
                        d === chosen ? 'font-semibold text-ink shadow-[inset_0_0_0_2px_currentColor]' : ok ? 'text-ink hover:bg-[#F4F4F7]' : 'text-[#6E6C72]'
                      } ${d === today ? 'font-semibold' : ''}`}
                      data-testid="plan-date-cell"
                      data-date={d}
                    >
                      <span>
                        {day === 1 && <span className="block text-xs font-semibold leading-none">{new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))}</span>}
                        {day}
                      </span>
                      {isPlanned && <span aria-hidden="true" className="absolute bottom-1.5 left-1/2 h-0.5 w-[18px] -translate-x-1/2 bg-ink" />}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 font-subhead text-sm text-charcoal">A line under a day means it&apos;s planned. Plans open 30 days ahead.</p>
    </dialog>
  )
}
