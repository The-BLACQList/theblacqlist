// =============================================================================
// Ticket 414 rework (founder 12-20): the Saturday planner, the pure part.
//
// "Needs work to help generate a real plan and schedule. That could range
// anywhere from 1 item to an entire day's plan including travel times."
//
// Build My Day turns the member's places (saves, this week's picks, places
// near home, events that Saturday) into a timed day: One Stop, Half Day (3)
// or Full Day (6). Each stop gets a time, a visit length from its kind
// (coffee 45 min, lunch 75, a gallery 75 ...), and an estimated travel time
// from the stop before it. Then the member edits it: change a length, move,
// swap, add or remove, and every time after it shifts (retime).
//
// Travel is an estimate from straight-line distance, not a routing service
// (founder pick): driving at 25 mph over 1.3x the distance plus 5 minutes to
// park, walking at 3 mph over 1.2x, rounded up to 5 minutes. "Open Route in
// Google Maps" hands the real route to Google, with every stop on it.
//
// Times are minutes from midnight, that Saturday, in the member's zone.
// Everything here is pure and runs on the server and in the browser.
// =============================================================================

import { CHECK_HOURS, saturdayLabel, type ReminderState } from '@/lib/account/saturday'
import { formatTime } from '@/lib/listings/openStatus'
import { distanceMiles, formatMiles, type LatLng } from '@/lib/map/distance'

export type DayLength = 'one' | 'half' | 'full'
export type TravelMode = 'drive' | 'walk'
export type PlaceSource = 'saved' | 'pick' | 'nearby' | 'event'
export type VisitKind =
  | 'coffee'
  | 'meal'
  | 'treat'
  | 'drinks'
  | 'culture'
  | 'show'
  | 'shop'
  | 'class'
  | 'general'
  | 'service'

export const DAY_LENGTHS: Record<DayLength, { label: string; stops: number }> = {
  one: { label: 'One Stop', stops: 1 },
  half: { label: 'Half Day', stops: 3 },
  full: { label: 'Full Day', stops: 6 },
}
export const DAY_LENGTH_KEYS = ['one', 'half', 'full'] as const satisfies readonly DayLength[]
export const MAX_STOPS = 8
/** 10 AM. */
export const DEFAULT_START = 10 * 60
/** 8 AM to 2 PM, every half hour. */
export const START_CHOICES: readonly number[] = Array.from({ length: 13 }, (_, i) => 8 * 60 + i * 30)
/** What a stop's length select offers, in minutes. The table allows 15 to 240. */
export const LENGTH_CHOICES: readonly number[] = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240]
export const MIN_MINUTES = 15
export const MAX_MINUTES = 240
/** The furthest one leg may go when Build My Day picks the next stop. */
export const MAX_LEG_MILES: Record<TravelMode, number> = { drive: 20, walk: 1.5 }
/** A leg this long or longer says so on the stop. */
export const LONG_LEG_MINUTES = 30
/** A stop with no map point gets this much travel before it. */
export const UNKNOWN_TRAVEL_MINUTES = 15
/** The table holds HH:MM, so no stop starts after 11:45 PM. */
export const LAST_START = 23 * 60 + 45
/** Build My Day adds no stop starting after 9:30 PM. */
const BUILD_UNTIL = 21 * 60 + 30
/** Build My Day waits at most this long for a place to open (or for lunch or dinner). */
const MAX_WAIT = 45
const LUNCH_FROM = 11 * 60 + 30
const DINNER_FROM = 17 * 60
/** Longest gap before a Full Day's dinner. */
const DINNER_GAP = 120

// ─── Places ──────────────────────────────────────────────────────────────────

export interface PlannerPlace {
  id: string
  name: string
  href: string
  imageSrc: string | null
  /** The second line: the category, else the city. */
  area: string | null
  kind: VisitKind
  source: PlaceSource
  lat: number | null
  lng: number | null
  street: string | null
  city: string | null
  state: string | null
  zip: string | null
  /** That Saturday's hours, the owner's override applied. Null when not listed. Close past midnight is over 1440. */
  hours: { open: number; close: number } | null
  /** Known closed that Saturday. */
  closed: boolean
  /** An event's fixed time that Saturday. */
  event: { starts: number; minutes: number } | null
}

/** A stop as the plan keeps it: the place, how long, and a start it waits for (lunch at 11:30, say). */
export interface PlanStop {
  id: string
  minutes: number
  /** Don't start before this. Set by Build My Day or a saved plan; cleared when the stop moves. */
  at?: number
}

// Kinds from the category the owner picked. Appointment-only services (a
// dentist, an accountant, a salon) aren't part of a day out: Build My Day
// leaves them out, though a saved one can still be added by hand.
const KIND_BY_CATEGORY: Record<string, VisitKind> = {
  'Cafes & Coffee': 'coffee',
  'Bakeries & Pastry Shops': 'coffee',
  'Juice Bars & Smoothies': 'coffee',
  Restaurants: 'meal',
  'Food Trucks': 'meal',
  'Ice Cream & Desserts': 'treat',
  'Bars & Lounges': 'drinks',
  'Wine, Beer & Spirits': 'shop',
  'Grocery & Markets': 'shop',
  'Catering & Bar Service': 'service',
  'Meal Prep & Delivery': 'service',
  'Museums & Galleries': 'culture',
  'Cultural Organizations': 'culture',
  'Cultural Events & Festivals': 'culture',
  'Visual Art & Illustration': 'culture',
  'Urban Farming & Community Gardens': 'culture',
  'Book Clubs & Literary Events': 'culture',
  'Theater & Performing Arts': 'show',
  'Poetry & Spoken Word': 'show',
  'DJs & Live Music': 'show',
  'Art Classes & Workshops': 'class',
  'Art Instruction & Workshops': 'class',
  'Cooking Classes': 'class',
  'Dance Studios': 'class',
  'Yoga & Pilates': 'class',
  'Fitness Studios': 'class',
  'Farms & Farm Stands': 'shop',
  'Plant Shops & Nurseries': 'shop',
  'Furniture & Decor': 'shop',
  'Tailoring & Alterations': 'service',
  'Authors & Writers': 'service',
}
const KIND_BY_PARENT: Record<string, VisitKind> = {
  'Food & Dining': 'meal',
  'Arts & Culture': 'culture',
  'Retail & Gifts': 'shop',
  'Fashion & Apparel': 'shop',
  'Books & Publishing': 'shop',
}

/** The kind of visit a place is, from its category and that category's parent. No category: a general stop. */
export function visitKind(category: string | null | undefined, parent: string | null | undefined): VisitKind {
  if (!category) return 'general'
  return KIND_BY_CATEGORY[category] ?? KIND_BY_PARENT[parent ?? ''] ?? KIND_BY_PARENT[category] ?? 'service'
}

const FOOD: ReadonlySet<VisitKind> = new Set(['coffee', 'meal', 'treat', 'drinks'])
const ACTIVITY: readonly VisitKind[] = ['culture', 'shop', 'class', 'general']
const EVENING: readonly VisitKind[] = ['show', 'drinks', 'culture', 'shop', 'general']

/** How long a visit of this kind usually is. Dinner runs longer than lunch. */
export function defaultMinutes(kind: VisitKind, at: number): number {
  switch (kind) {
    case 'coffee':
      return 45
    case 'meal':
      return at >= DINNER_FROM ? 90 : 75
    case 'treat':
      return 30
    case 'drinks':
      return 90
    case 'culture':
      return 75
    case 'show':
      return 120
    case 'class':
      return 60
    case 'service':
      return 60
    default:
      return 45
  }
}

/** Kinds that make sense at that time of day: no bar at 10 AM, no coffee stop at 7 PM. */
function fitsTime(kind: VisitKind, at: number): boolean {
  switch (kind) {
    case 'coffee':
      return at < 15 * 60
    case 'meal':
      return (at >= 11 * 60 && at <= 14 * 60 + 30) || at >= DINNER_FROM - MAX_WAIT
    case 'drinks':
      return at >= 16 * 60
    case 'show':
      return at >= 12 * 60
    case 'class':
      return at < 18 * 60
    case 'service':
      return false
    default:
      return true
  }
}

// ─── Clock ───────────────────────────────────────────────────────────────────

/** "10:00 AM". Past midnight wraps. */
export function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return formatTime(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`)
}

/** "10 AM", "4:30 PM". */
export function shortClock(minutes: number): string {
  return clock(minutes).replace(':00 ', ' ')
}

/** "10:00" for the table. */
export function toHHMM(minutes: number): string {
  const m = Math.max(0, Math.min(LAST_START, Math.round(minutes)))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Minutes from "HH:MM" (or "HH:MM:SS"); null when it isn't a time. */
export function fromHHMM(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const m = /^([01]\d|2[0-3]):([0-5]\d)(:\d\d)?$/.exec(value)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** "45 min", "1 hr", "1 hr 15 min". */
export function durationLabel(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`
}

// ─── Travel ──────────────────────────────────────────────────────────────────

export interface Travel {
  mode: TravelMode
  /** Rounded up to 5. A guess of 15 when a place has no map point. */
  minutes: number
  /** Straight-line miles; null when a place has no map point. */
  miles: number | null
}

const pointOf = (p: Pick<PlannerPlace, 'lat' | 'lng'>): LatLng | null =>
  typeof p.lat === 'number' && typeof p.lng === 'number' ? { lat: p.lat, lng: p.lng } : null

const up5 = (n: number) => Math.ceil(n / 5) * 5

/** Minutes to cover these straight-line miles. */
export function travelMinutes(miles: number, mode: TravelMode): number {
  if (mode === 'walk') return miles <= 0 ? 0 : Math.max(5, up5(((miles * 1.2) / 3) * 60))
  return up5(((miles * 1.3) / 25) * 60 + 5)
}

/** The estimated trip from one place to the next. */
export function travelBetween(
  from: Pick<PlannerPlace, 'lat' | 'lng'>,
  to: Pick<PlannerPlace, 'lat' | 'lng'>,
  mode: TravelMode
): Travel {
  const a = pointOf(from)
  const b = pointOf(to)
  if (!a || !b) return { mode, minutes: UNKNOWN_TRAVEL_MINUTES, miles: null }
  const miles = distanceMiles(a, b)
  return { mode, minutes: travelMinutes(miles, mode), miles }
}

/** "About 12 min drive · 4.1 mi", or "Travel Time Unknown". */
export function travelLabel(t: Travel): string {
  if (t.miles === null) return 'Travel Time Unknown'
  // Same spot (a market hall, a shared address): no "0.0 mi".
  if (t.minutes === 0 || t.miles < 0.05) return 'Next Door'
  return `About ${t.minutes} min ${t.mode === 'walk' ? 'walk' : 'drive'} · ${formatMiles(t.miles)}`
}

// ─── Timeline ────────────────────────────────────────────────────────────────

export interface TimedStop {
  place: PlannerPlace
  starts: number
  minutes: number
  ends: number
  /** Set when the start waits for something (opening time, lunch, an event). */
  at?: number
  /** From the stop before; null on the first. */
  travel: Travel | null
  /** Free time before this stop: waiting for it to open, or for its set time. */
  wait: number
  /** "Open 10 AM to 4 PM", "Hours Not Listed · Check Before You Go", "Event · 2 PM to 4 PM". */
  hoursLine: string
  /** Words, never only colour: "Closes at 4 PM, you'd arrive 4:10 PM". */
  help: string[]
}

/** That Saturday's hours as the stop shows them. */
export function hoursLine(p: PlannerPlace): string {
  if (p.event) return `Event · ${shortClock(p.event.starts)} to ${shortClock(p.event.starts + p.event.minutes)}`
  if (p.closed) return 'Closed This Saturday'
  if (!p.hours) return CHECK_HOURS
  if (p.hours.close - p.hours.open >= 1440) return 'Open All Day'
  return `Open ${shortClock(p.hours.open)} to ${shortClock(p.hours.close)}`
}

/** One step of the day: when this stop starts and ends after `prev`, ending at `prevEnd`. */
function place(
  p: PlannerPlace,
  minutes: number,
  at: number | undefined,
  prev: { place: PlannerPlace; ends: number } | null,
  start: number,
  mode: TravelMode
): TimedStop {
  const travel = prev ? travelBetween(prev.place, p, mode) : null
  const arrive = prev ? prev.ends + travel!.minutes : start
  const help: string[] = []
  let starts = Math.max(arrive, at ?? 0)
  let length = minutes
  if (p.event) {
    starts = p.event.starts
    length = p.event.minutes
    if (arrive > p.event.starts) help.push(`Starts at ${shortClock(p.event.starts)}, you'd arrive ${shortClock(arrive)}`)
    else if (prev) help.push(`Starts at ${shortClock(p.event.starts)}, leave by ${shortClock(p.event.starts - travel!.minutes)}`)
  } else if (p.closed) {
    help.push('Closed This Saturday. Swap it for another place.')
  } else if (p.hours) {
    if (starts < p.hours.open) starts = p.hours.open
    if (starts >= p.hours.close) help.push(`Closes at ${shortClock(p.hours.close)}, you'd arrive ${shortClock(starts)}`)
    else if (starts + length > p.hours.close)
      help.push(`Closes at ${shortClock(p.hours.close)}, so you'd have ${durationLabel(p.hours.close - starts)}`)
  }
  if (starts > LAST_START) {
    starts = LAST_START
    help.push('Too Late in the Day. Remove a stop or start earlier.')
  }
  if (travel && travel.minutes >= LONG_LEG_MINUTES) {
    help.push(`Long ${travel.mode === 'walk' ? 'Walk' : 'Drive'} (${durationLabel(travel.minutes)})`)
  }
  return {
    place: p,
    starts,
    minutes: length,
    ends: starts + length,
    ...(at !== undefined ? { at } : {}),
    travel,
    wait: Math.max(0, starts - arrive),
    hoursLine: hoursLine(p),
    help,
  }
}

/**
 * The day's times after any change: each stop starts when the one before ends
 * plus the travel, or later when it waits to open or for its set time. An
 * event keeps its own time. Stops whose place is no longer in `places` go.
 */
export function retime(
  stops: readonly PlanStop[],
  places: ReadonlyMap<string, PlannerPlace>,
  opts: { start: number; mode: TravelMode }
): TimedStop[] {
  const out: TimedStop[] = []
  for (const s of stops.slice(0, MAX_STOPS)) {
    const p = places.get(s.id)
    if (!p) continue
    const prev = out[out.length - 1] ?? null
    out.push(place(p, clampMinutes(s.minutes), s.at, prev, opts.start, opts.mode))
  }
  return out
}

/**
 * A saved day back as stops: where it was saved starting later than it would
 * now (a wait for lunch, say), that start is kept as the stop's set time, so
 * reloading shows the day as it was saved.
 */
export function restore(
  saved: readonly { id: string; minutes: number; starts: number }[],
  places: ReadonlyMap<string, PlannerPlace>,
  opts: { start: number; mode: TravelMode }
): PlanStop[] {
  const out: PlanStop[] = []
  let prev: TimedStop | null = null
  for (const s of saved.slice(0, MAX_STOPS)) {
    const p = places.get(s.id)
    if (!p) continue
    const free = place(p, clampMinutes(s.minutes), undefined, prev, opts.start, opts.mode)
    const at = !p.event && s.starts > free.starts ? s.starts : undefined
    const stop: PlanStop = { id: s.id, minutes: clampMinutes(s.minutes), ...(at !== undefined ? { at } : {}) }
    prev = place(p, stop.minutes, at, prev, opts.start, opts.mode)
    out.push(stop)
  }
  return out
}

export function clampMinutes(m: number): number {
  if (!Number.isFinite(m)) return 45
  return Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, Math.round(m)))
}

// ─── Build My Day ────────────────────────────────────────────────────────────

const SOURCE_WEIGHT: Record<PlaceSource, number> = { saved: 0, event: 4, pick: 8, nearby: 16 }

interface Choice {
  place: PlannerPlace
  starts: number
  minutes: number
  score: number
}

/**
 * The best next place at `arrive` after `prev`, from the first tier of kinds
 * that has one. Nearest wins, with saves ahead of picks ahead of places
 * nearby; a place with hours must be open for the whole visit.
 */
/**
 * One place, however many listings it has: some places are listed twice under
 * the same name in the same city, and a day never shows a name twice.
 */
export function placeKey(p: Pick<PlannerPlace, 'name' | 'city'>): string {
  return `${p.name.trim().toLowerCase()}|${(p.city ?? '').trim().toLowerCase()}`
}

/** First of each place, in order. */
function onePerPlace<T extends { place: PlannerPlace }>(options: readonly T[]): T[] {
  const seen = new Set<string>()
  return options.filter((o) => !seen.has(placeKey(o.place)) && !!seen.add(placeKey(o.place)))
}

function choose(
  pool: readonly PlannerPlace[],
  used: ReadonlySet<string>,
  tiers: readonly (readonly VisitKind[] | 'preferred')[],
  ctx: {
    prev: Pick<PlannerPlace, 'lat' | 'lng'> | null
    /** `prev` is home: its distance ranks the first stop but adds no travel time. */
    fromHome: boolean
    prevKind: VisitKind | null
    prevEnds: number
    mode: TravelMode
    prefer: ReadonlySet<string>
    floor?: number
    /** Longest gap allowed before the visit starts (default MAX_WAIT). */
    maxWait?: number
  }
): Choice | null {
  for (const tier of tiers) {
    let best: Choice | null = null
    for (const p of pool) {
      if (used.has(placeKey(p)) || p.event || p.closed || p.kind === 'service') continue
      const inTier = tier === 'preferred' ? ctx.prefer.has(p.id) : tier.includes(p.kind)
      if (!inTier) continue
      const travel = ctx.prev ? travelBetween(ctx.prev, p, ctx.mode) : null
      // From home the limit is the drive's: a walking day can start a drive away.
      if (travel?.miles != null && travel.miles > MAX_LEG_MILES[ctx.fromHome ? 'drive' : ctx.mode]) continue
      const arrive = ctx.prevEnds + (ctx.fromHome ? 0 : (travel?.minutes ?? 0))
      let starts = Math.max(arrive, ctx.floor ?? 0)
      if (!fitsTime(p.kind, starts) && tier !== 'preferred') continue
      const minutes = defaultMinutes(p.kind, starts)
      if (p.hours) {
        starts = Math.max(starts, p.hours.open)
        if (starts + minutes > p.hours.close) continue
      }
      const wait = starts - arrive
      if (wait > (ctx.maxWait ?? MAX_WAIT)) continue
      const score =
        (travel?.minutes ?? 0) +
        SOURCE_WEIGHT[p.source] +
        (p.hours ? 0 : 6) +
        (p.kind === ctx.prevKind ? 12 : 0) +
        wait / 2 +
        (ctx.prefer.has(p.id) ? -60 : 0)
      if (!best || score < best.score || (score === best.score && p.name < best.place.name)) {
        best = { place: p, starts, minutes, score }
      }
    }
    if (best) return best
  }
  return null
}

/** What this stop of the day should be, by the time and what the day has had. */
function tiersFor(
  step: number,
  total: number,
  at: number,
  day: { lunch: boolean; dinner: boolean }
): { tiers: (readonly VisitKind[] | 'preferred')[]; floor?: number; meal?: 'lunch' | 'dinner'; maxWait?: number } {
  const any: VisitKind[] = ['meal', 'coffee', 'culture', 'shop', 'show', 'class', 'treat', 'drinks', 'general']
  if (total === 1) return { tiers: ['preferred', any] }
  if (step === 0 && at < 11 * 60) return { tiers: ['preferred', ['coffee'], ACTIVITY] }
  if (!day.lunch && at >= 11 * 60 && at <= 14 * 60) return { tiers: ['preferred', ['meal'], ACTIVITY], floor: LUNCH_FROM, meal: 'lunch' }
  const last = step === total - 1
  if (!day.dinner && at >= DINNER_FROM - 15) {
    return { tiers: ['preferred', ['meal'], EVENING], floor: DINNER_FROM, meal: 'dinner' }
  }
  // A Full Day ends with dinner: its last stop may wait up to two hours for it
  // (time to head home and change), shown as a set time.
  if (!day.dinner && last && total >= 6 && at >= DINNER_FROM - DINNER_GAP) {
    return { tiers: ['preferred', ['meal'], EVENING, ACTIVITY], floor: DINNER_FROM, meal: 'dinner', maxWait: DINNER_GAP }
  }
  if (at >= DINNER_FROM) return { tiers: ['preferred', EVENING] }
  return { tiers: ['preferred', ACTIVITY, ['treat', 'show']] }
}

export interface BuildResult {
  stops: PlanStop[]
  /** Fewer stops than asked for: the pool ran out within reach. */
  short: boolean
}

/**
 * Build My Day: a timed day of `length` stops from the pool, starting at
 * `start`. Events the member saved (or `prefer` names) that Saturday are held
 * at their times; other stops fill around them. Never one place twice.
 */
export function buildDay(
  pool: readonly PlannerPlace[],
  opts: {
    length: DayLength
    start: number
    mode: TravelMode
    /** Where the day starts from (home), for the first stop's distance. */
    origin?: LatLng | null
    /** Places to use first (Tell Us Your Day). */
    prefer?: readonly string[]
  }
): BuildResult {
  const total = DAY_LENGTHS[opts.length].stops
  const prefer = new Set(opts.prefer ?? [])
  const used = new Set<string>()
  const fixed = pool
    .filter((p) => p.event && (prefer.has(p.id) || p.source === 'saved') && p.event.starts >= opts.start && p.event.starts <= BUILD_UNTIL)
    .sort((a, b) => a.event!.starts - b.event!.starts)
    .slice(0, total)
  const stops: PlanStop[] = []
  const day = { lunch: false, dinner: false }
  let prev: PlannerPlace | null = null
  let ends = opts.start
  const origin = opts.origin ? { lat: opts.origin.lat, lng: opts.origin.lng } : null

  while (stops.length < total && stops.length < MAX_STOPS) {
    const next = fixed[0]
    const arriveBase = ends
    const plan = tiersFor(stops.length, total, arriveBase, day)
    // With only the held events left to fit, they go next.
    const room = total - stops.length > fixed.length
    const choice: Choice | null = room && arriveBase <= BUILD_UNTIL
      ? choose(pool, used, plan.tiers, {
          prev: prev ?? origin,
          fromHome: !prev,
          prevKind: prev?.kind ?? null,
          prevEnds: arriveBase,
          mode: opts.mode,
          prefer,
          floor: plan.floor,
          maxWait: plan.maxWait,
        })
      : null
    if (next) {
      const after = choice ? choice.starts + choice.minutes + travelBetween(choice.place, next, opts.mode).minutes : Infinity
      if (!choice || after > next.event!.starts) {
        fixed.shift()
        used.add(placeKey(next))
        stops.push({ id: next.id, minutes: clampMinutes(next.event!.minutes) })
        prev = next
        ends = next.event!.starts + next.event!.minutes
        continue
      }
    }
    if (!choice) break
    used.add(placeKey(choice.place))
    const arrive = arriveBase + (prev ? travelBetween(prev, choice.place, opts.mode).minutes : 0)
    const at = choice.starts > arrive ? choice.starts : undefined
    stops.push({ id: choice.place.id, minutes: choice.minutes, ...(at !== undefined ? { at } : {}) })
    if (choice.place.kind === 'meal' && plan.meal) day[plan.meal] = true
    else if (choice.place.kind === 'meal') day[choice.starts >= DINNER_FROM ? 'dinner' : 'lunch'] = true
    prev = choice.place
    ends = choice.starts + choice.minutes
  }
  return { stops, short: stops.length < total }
}

// ─── Editing ─────────────────────────────────────────────────────────────────

/** Move a stop up (-1) or down (+1). Moved stops lose their set time, so the day closes up. */
export function moveStop(stops: readonly PlanStop[], index: number, by: -1 | 1): PlanStop[] {
  const to = index + by
  if (index < 0 || index >= stops.length || to < 0 || to >= stops.length) return [...stops]
  const next = stops.map((s) => ({ ...s }))
  const [a, b] = [next[index]!, next[to]!]
  delete a.at
  delete b.at
  next[index] = b
  next[to] = a
  return next
}

/** Take a stop out; the next one loses its set time so the day closes up. */
export function removeStop(stops: readonly PlanStop[], index: number): PlanStop[] {
  const next = stops.filter((_, i) => i !== index).map((s) => ({ ...s }))
  if (next[index]) delete next[index].at
  return next
}

/** Put another place in this stop's spot, at its usual length. */
export function swapStop(stops: readonly PlanStop[], index: number, place: PlannerPlace, at: number): PlanStop[] {
  return stops.map((s, i) =>
    i === index ? { id: place.id, minutes: place.event ? clampMinutes(place.event.minutes) : defaultMinutes(place.kind, at) } : { ...s }
  )
}

/** Add a place after the last stop (an event goes where its time puts it). */
export function addStop(stops: readonly PlanStop[], timed: readonly TimedStop[], place: PlannerPlace): PlanStop[] {
  if (stops.length >= MAX_STOPS || stops.some((s) => s.id === place.id)) return [...stops]
  const ends = timed[timed.length - 1]?.ends ?? DEFAULT_START
  if (place.event) {
    const i = timed.findIndex((t) => t.starts > place.event!.starts)
    const stop: PlanStop = { id: place.id, minutes: clampMinutes(place.event.minutes) }
    if (i === -1) return [...stops, stop]
    const next: PlanStop[] = [...stops.slice(0, i), stop, ...stops.slice(i).map((s) => ({ ...s }))]
    if (next[i + 1]) delete next[i + 1]!.at
    return next
  }
  return [...stops, { id: place.id, minutes: defaultMinutes(place.kind, ends) }]
}

export interface PlaceOption {
  place: PlannerPlace
  /** From the stop before (or the last stop, when adding). Null when either has no map point. */
  miles: number | null
}

const group = (k: VisitKind) => (FOOD.has(k) ? 'food' : 'do')

/** Three places to swap in for stop `index`: the same sort of stop, open then, nearest the stop before. */
export function swapOptions(
  timed: readonly TimedStop[],
  index: number,
  pool: readonly PlannerPlace[],
  mode: TravelMode,
  count = 3
): PlaceOption[] {
  const stop = timed[index]
  if (!stop) return []
  const used = new Set(timed.map((t) => placeKey(t.place)))
  const prev = timed[index - 1]?.place ?? null
  const want = group(stop.place.kind)
  return onePerPlace(rankOptions(
    pool.filter((p) => {
      if (used.has(placeKey(p)) || p.event || p.closed || p.kind === 'service' || group(p.kind) !== want) return false
      if (p.hours && (stop.starts < p.hours.open - MAX_WAIT || stop.starts + 30 > p.hours.close)) return false
      return true
    }),
    prev,
    mode
  )).slice(0, count)
}

/** Every place not already in the day, nearest the last stop first, saves first among equals. */
export function addOptions(timed: readonly TimedStop[], pool: readonly PlannerPlace[], mode: TravelMode): PlaceOption[] {
  const used = new Set(timed.map((t) => placeKey(t.place)))
  const last = timed[timed.length - 1]?.place ?? null
  return onePerPlace(rankOptions(
    pool.filter((p) => !used.has(placeKey(p)) && !p.closed && (p.kind !== 'service' || p.source === 'saved')),
    last,
    mode
  ))
}

function rankOptions(places: PlannerPlace[], from: PlannerPlace | null, mode: TravelMode): PlaceOption[] {
  return places
    .map((p) => {
      const t = from ? travelBetween(from, p, mode) : null
      return { place: p, miles: t?.miles ?? null, score: (t?.minutes ?? 0) + SOURCE_WEIGHT[p.source] }
    })
    .sort((a, b) => a.score - b.score || a.place.name.localeCompare(b.place.name))
    .map(({ place: p, miles }) => ({ place: p, miles }))
}

// ─── Route ───────────────────────────────────────────────────────────────────

const ROUTE_BASE = 'https://www.google.com/maps/dir/?api=1'

function routePoint(p: PlannerPlace): string | null {
  const street = p.street?.trim()
  if (street) {
    const stateZip = [p.state?.trim(), p.zip?.trim()].filter(Boolean).join(' ')
    return [p.name.trim(), street, p.city?.trim(), stateZip].filter(Boolean).join(', ')
  }
  const at = pointOf(p)
  return at ? `${at.lat},${at.lng}` : null
}

/**
 * The whole day in Google Maps, from wherever the member is: the last stop
 * is the destination and the others are waypoints, in order. Google's Maps
 * URLs take up to 9 waypoints and need no key. Null when no stop has an
 * address or a map point.
 */
export function routeUrl(places: readonly PlannerPlace[], mode: TravelMode): string | null {
  const points = places.map(routePoint).filter((p): p is string => !!p)
  if (points.length === 0) return null
  const destination = points[points.length - 1]!
  const waypoints = points.slice(0, -1)
  const travel = mode === 'walk' ? 'walking' : 'driving'
  return (
    `${ROUTE_BASE}&destination=${encodeURIComponent(destination)}` +
    (waypoints.length ? `&waypoints=${waypoints.map(encodeURIComponent).join('%7C')}` : '') +
    `&travelmode=${travel}`
  )
}

/** "10:00 AM to 1:35 PM · 3 Stops". */
export function daySummary(timed: readonly TimedStop[]): string {
  if (timed.length === 0) return ''
  const n = timed.length
  return `${clock(timed[0]!.starts)} to ${clock(timed[n - 1]!.ends)} · ${n} ${n === 1 ? 'Stop' : 'Stops'}`
}

/**
 * That Saturday's hours in minutes from the HH:MM day: the same open and
 * close is open all day; a close at or before the open is after midnight.
 */
export function hoursMinutes(day: { open: string; close: string }): { open: number; close: number } | null {
  const open = fromHHMM(day.open)
  const close = fromHHMM(day.close)
  if (open === null || close === null) return null
  if (open === close) return { open: 0, close: 1440 }
  return { open, close: close <= open ? close + 1440 : close }
}

// ─── The card on My Account ──────────────────────────────────────────────────

/** Rows the card shows before "+N More". */
export const CARD_ROWS = 4

export interface SaturdayCardRow {
  key: string
  /** "10:00 AM" */
  time: string
  name: string
  href: string
  /** The trip into this stop; null on the first. */
  travel: string | null
}

export type SaturdayCard =
  | { show: false }
  | {
      show: true
      /** start: no plan yet, offer One Stop, Half Day and Full Day. */
      mode: 'start' | 'planned'
      saturday: string
      /** "Dec 26" */
      label: string
      rows: SaturdayCardRow[]
      /** Stops past the rows shown. */
      more: number
      /** "10:00 AM to 1:35 PM · 3 Stops" */
      summary: string
      route: string | null
      reminder: ReminderState
    }

/**
 * The card for this week. Not This Week hides it. A plan shows its first
 * stops with their times and travel; with no plan (or every planned place
 * gone) it offers to build one, when there's somewhere to go.
 */
export function composeSaturdayCard(input: {
  saturday: string
  status: 'none' | 'planned' | 'skipped'
  timed: readonly TimedStop[]
  mode: TravelMode
  /** The pool has at least one place Build My Day could use. */
  canBuild: boolean
  reminder: ReminderState
}): SaturdayCard {
  if (input.status === 'skipped') return { show: false }
  const base = { show: true as const, saturday: input.saturday, label: saturdayLabel(input.saturday), reminder: input.reminder }
  if (input.status === 'planned' && input.timed.length > 0) {
    return {
      ...base,
      mode: 'planned',
      rows: input.timed.slice(0, CARD_ROWS).map((t, i) => ({
        key: `${i}:${t.place.id}`,
        time: clock(t.starts),
        name: t.place.name,
        href: t.place.href,
        travel: t.travel ? travelLabel(t.travel) : null,
      })),
      more: Math.max(0, input.timed.length - CARD_ROWS),
      summary: daySummary(input.timed),
      route: routeUrl(
        input.timed.map((t) => t.place),
        input.mode
      ),
    }
  }
  if (!input.canBuild) return { show: false }
  return { ...base, mode: 'start', rows: [], more: 0, summary: '', route: null }
}

/** True when Build My Day has at least one place to use. */
export function canBuild(pool: readonly PlannerPlace[]): boolean {
  return pool.some((p) => !p.closed && (p.event || p.kind !== 'service'))
}
