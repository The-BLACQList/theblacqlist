// =============================================================================
// Ticket 414 (founder 12-20): Plan Your Day, the planner's pure part.
//
// "Needs work to help generate a real plan and schedule. That could range
// anywhere from 1 item to an entire day's plan including travel times." Then:
// "plan around any day and or schedule".
//
// Build My Day turns the member's places (saves, this week's picks, places
// near home, events that day) into a timed day inside their From-Until
// window, around their Busy times. Each stop gets a time, a visit length from
// its kind (coffee 45 min, lunch 75, a gallery 75 ...), and an estimated
// travel time from the stop before it. What fills a window follows the clock
// (D6 A): coffee in the morning, lunch from 11:30, dinner from 5 PM, drinks
// and shows in the evening. Then the member edits it: change a length, move,
// swap, add or remove, and every time after it shifts (retime), still clear
// of Busy and flagged where it runs past Until.
//
// Busy (D3 A, founder pick 3): only ever "Busy", no labels. 15 minutes are
// kept clear before and after each one. Round 4 (founder 12-20): the trip
// after Busy is measured from the stop before it and says so ("from Long
// Table Kitchen"); Busy itself never has a place. Each leg has a Leave By.
//
// Travel is an estimate from straight-line distance, not a routing service
// (founder pick): driving at 25 mph over 1.3x the distance plus 5 minutes to
// park, walking at 3 mph over 1.2x, rounded up to 5 minutes. "Open Route in
// Google Maps" hands the real route to Google, with every stop on it.
//
// Times are minutes from midnight, that day, in the member's zone; Until may
// be 1440 (Midnight). Everything here is pure and runs on the server and in
// the browser.
// =============================================================================

import { CHECK_HOURS, dayLabel, longLabel, type ReminderState } from '@/lib/account/planDay'
import { purposeOf } from '@/lib/account/dayWords'
import { directionsUrl } from '@/lib/listings/directions'
import { formatTime } from '@/lib/listings/openStatus'
import { distanceMiles, formatMiles, type LatLng } from '@/lib/map/distance'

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
  /** A salon, barber, nail, skincare or massage visit: only a Self-Care day picks one (ticket 476). */
  | 'care'
  | 'service'

export type WindowKey = 'morning' | 'afternoon' | 'evening' | 'daytime'

/** The window chips (D2 C, founder pick 2): each shows its times. They replace Half Day and Full Day. */
export const WINDOWS: Record<WindowKey, { label: string; start: number; until: number }> = {
  morning: { label: 'Morning', start: 8 * 60, until: 12 * 60 },
  afternoon: { label: 'Afternoon', start: 12 * 60, until: 17 * 60 },
  evening: { label: 'Evening', start: 17 * 60, until: 22 * 60 },
  daytime: { label: 'Daytime', start: 10 * 60, until: 18 * 60 },
}
export const WINDOW_KEYS = ['morning', 'afternoon', 'evening', 'daytime'] as const satisfies readonly WindowKey[]
export const MAX_STOPS = 8
/** Build My Day fills a window with at most this many stops; Add takes it to MAX_STOPS. */
export const BUILD_STOPS = 6
/** A new day's window: Daytime, 10 AM to 6 PM. */
export const DEFAULT_START = WINDOWS.daytime.start
export const DEFAULT_UNTIL = WINDOWS.daytime.until
/** Midnight, as an Until. */
export const MIDNIGHT = 24 * 60
/** From: 6:00 AM to 11:30 PM, every half hour (36). */
export const FROM_CHOICES: readonly number[] = Array.from({ length: 36 }, (_, i) => 6 * 60 + i * 30)
/** Until: 6:30 AM to Midnight, every half hour (36). */
export const UNTIL_CHOICES: readonly number[] = Array.from({ length: 36 }, (_, i) => 6 * 60 + 30 + i * 30)
/** Up to 4 Busy times a day. */
export const MAX_BUSY = 4
/** Kept clear before and after each Busy time. */
export const BUSY_BUFFER = 15
/** Less room than this (after Busy) is "Not Enough Time for a Stop". */
export const MIN_ROOM = 45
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
  /** That day's hours, the owner's Holiday Hours applied. Null when not listed. Close past midnight is over 1440. */
  hours: { open: number; close: number } | null
  /** Known closed that day. */
  closed: boolean
  /** An event's fixed time that day, on the clock where it is held (`tz`). */
  event: { starts: number; minutes: number; tz?: string } | null
  /** "Hours May Differ Dec 25 · Check Before You Go": on a date when hours often change and the owner set none for it. */
  note?: string | null
  /** The category the owner picked (an event's subcategory), for the purpose word. */
  category?: string | null
  /** An event's purpose, from its subcategory and title (dayWords.eventPurpose). Places work theirs out by the clock. */
  purpose?: Purpose | null
  /** A pick's reason for the why line, or a nearby place's when it matches an interest: "Because You Chose Art". */
  pickWhy?: string | null
  /** A nearby place that matches one of the member's interests: ahead of other places nearby (ticket 476). */
  match?: boolean
}

/** Why a stop is in the day, under its time (founder 12-20, V3 B). Worked out, never typed or stored. */
export type Purpose =
  | 'Breakfast'
  | 'Coffee'
  | 'Lunch'
  | 'Dinner'
  | 'Drinks'
  | 'Something Sweet'
  | 'Art'
  | 'A Visit'
  | 'A Show'
  | 'A Class'
  | 'Shopping'
  | 'Self-Care'
  | 'An Event'

/** A stop as the plan keeps it: the place, how long, and a start it waits for (lunch at 11:30, say). */
export interface PlanStop {
  id: string
  minutes: number
  /** Don't start before this. Set by Build My Day or a saved plan; cleared when the stop moves. */
  at?: number
  /** Added by hand with Add a Stop: the why line says "You Added This". Not saved. */
  added?: true
}

// Kinds from the category the owner picked. Appointment-only services (a
// dentist, an accountant, a salon) aren't part of a day out: Build My Day
// leaves them out, though a saved one can still be added by hand. Self-care
// (ticket 476) is the exception: a Self-Care day books one. Never medical or
// therapy categories.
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
  'Hair Salons': 'care',
  "Barber Shops & Men's Grooming": 'care',
  "Men's Grooming": 'care',
  'Braiding & Extensions': 'care',
  'Locs & Natural Hair': 'care',
  'Nail Salons & Spas': 'care',
  'Estheticians & Skincare': 'care',
  'Lash & Brow': 'care',
  'Makeup Artists': 'care',
  'Massage Therapy': 'care',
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

/** Kept by appointment: never an automatic stop, except the one a Self-Care day books. */
export function byAppointment(kind: VisitKind): boolean {
  return kind === 'service' || kind === 'care'
}

/**
 * Farms and community gardens are often private land (Creative B2): Build My
 * Day and Swap use one only when it lists hours (a public stand) or the member
 * saved it. Add a Stop still offers it.
 */
const OPEN_IF_LISTED: ReadonlySet<string> = new Set(['Farms & Farm Stands', 'Urban Farming & Community Gardens'])
function buildable(p: PlannerPlace): boolean {
  return !OPEN_IF_LISTED.has(p.category ?? '') || p.hours !== null || p.source === 'saved'
}
/**
 * Round 5 (founder 12-21, addresses as on the listing page): a place with no
 * public street address is never an automatic pick. The member's own saves,
 * and places the member asked for, still go in; their stop says "No Public
 * Address · See Their Page".
 */
export function hasStreet(p: Pick<PlannerPlace, 'street'>): boolean {
  return !!p.street?.trim()
}
function autoPickable(p: PlannerPlace, prefer?: ReadonlySet<string>): boolean {
  return hasStreet(p) || p.source === 'saved' || !!prefer?.has(p.id)
}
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
    case 'care':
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
    case 'care':
      return at >= 9 * 60 && at < 18 * 60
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

/** Minutes from an Until "HH:MM": as fromHHMM, plus "24:00" for Midnight. */
export function fromUntil(value: unknown): number | null {
  if (value === '24:00' || value === '24:00:00') return MIDNIGHT
  return fromHHMM(value)
}

/** "24:00" for Midnight, else "HH:MM". */
export function untilHHMM(minutes: number): string {
  if (minutes >= MIDNIGHT) return '24:00'
  const m = Math.max(0, Math.round(minutes))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** What a From or Until option says: "10:00 AM", "12:00 PM Noon", "12:00 AM Midnight". */
export function timeOption(minutes: number): string {
  if (minutes === 12 * 60) return '12:00 PM Noon'
  if (minutes === 0 || minutes === MIDNIGHT) return '12:00 AM Midnight'
  return clock(minutes)
}

/** "10 AM", with Midnight for 1440. */
function windowClock(minutes: number): string {
  return minutes >= MIDNIGHT ? 'Midnight' : shortClock(minutes)
}

/** "10 AM to 6 PM", "6 to 10 PM", "10 PM to Midnight". */
export function rangeLabel(start: number, until: number): string {
  const a = windowClock(start)
  const b = windowClock(until)
  const half = (m: number) => (m >= MIDNIGHT ? 'x' : m < 12 * 60 ? 'AM' : 'PM')
  if (half(start) === half(until) && b !== 'Midnight') return `${a.replace(/ (AM|PM)$/, '')} to ${b}`
  return `${a} to ${b}`
}

/** "8 Hours", "1 Hour", "3.5 Hours", "1 Hr 15 Min". */
export function hoursPhrase(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m % 60 === 0) return `${m / 60} ${m === 60 ? 'Hour' : 'Hours'}`
  if (m % 30 === 0) return `${m / 60} Hours`
  const h = Math.floor(m / 60)
  return h === 0 ? `${m} Min` : `${h} Hr ${m % 60} Min`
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
  /** After Busy: the stop the trip is measured from. */
  from?: string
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

/** The same spot or next door (a market hall, a shared address): a few steps, not a drive. */
export function nextDoor(t: Pick<Travel, 'minutes' | 'miles'>): boolean {
  return t.miles !== null && (t.minutes === 0 || t.miles < 0.05)
}

/** The few steps next door: no "0.0 mi", and not a drive (Creative 12-21). */
const nextDoorLabel = (minutes: number) => (minutes > 0 ? `Next Door · About ${minutes} min` : 'Next Door')

/** "About 12 min drive · 4.1 mi", "… · from Long Table Kitchen" after Busy, "Next Door · About 5 min", or "No Map Pin · About 15 min". */
export function travelLabel(t: Travel): string {
  if (t.miles === null) return `No Map Pin · About ${t.minutes} min`
  if (nextDoor(t)) return nextDoorLabel(t.minutes)
  const leg = `About ${t.minutes} min ${t.mode === 'walk' ? 'walk' : 'drive'} · ${formatMiles(t.miles)}`
  return t.from ? `${leg} · from ${t.from}` : leg
}

/** The quiet leg line (founder 12-20, V2 A): "Leave by 10:50 AM · About 10 min drive · 1.4 mi". */
export function legLine(stop: Pick<TimedStop, 'travel' | 'leaveBy'>): string | null {
  if (!stop.travel || stop.leaveBy === null) return null
  return `Leave by ${clock(stop.leaveBy)} · ${travelLabel(stop.travel)}`
}

/** The first leg, from where the day starts (founder 12-20, V6): miles rounded, as the start point is. */
export interface StartLeg {
  travel: Travel
  /** The first stop's start less the trip. */
  leaveBy: number
  /** "About 5 min drive · Under 1 mi", or "No Map Pin · About 15 min". */
  label: string
}

/** "Under 1 mi", "About 4 mi": the start point is rounded, so its miles are too. */
export function roundMiles(miles: number): string {
  return miles < 1 ? 'Under 1 mi' : `About ${Math.round(miles)} mi`
}

/**
 * The trip from where the day starts to the first stop. A walking day may
 * start a drive away (Build My Day allows it), so a start past the walk limit
 * is a drive. Null with no start point or no stop.
 */
export function startTravel(origin: LatLng | null, first: Pick<TimedStop, 'place' | 'starts'> | undefined, mode: TravelMode): StartLeg | null {
  if (!origin || !first) return null
  const to = pointOf(first.place)
  if (!to) {
    const travel: Travel = { mode, minutes: UNKNOWN_TRAVEL_MINUTES, miles: null }
    return { travel, leaveBy: first.starts - travel.minutes, label: travelLabel(travel) }
  }
  const miles = distanceMiles(origin, to)
  const legMode: TravelMode = mode === 'walk' && miles > MAX_LEG_MILES.walk ? 'drive' : mode
  const travel: Travel = { mode: legMode, minutes: travelMinutes(miles, legMode), miles }
  const label = nextDoor(travel) ? nextDoorLabel(travel.minutes) : `About ${travel.minutes} min ${legMode === 'walk' ? 'walk' : 'drive'} · ${roundMiles(miles)}`
  return { travel, leaveBy: first.starts - travel.minutes, label }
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
  /** The first stop after a Busy time: its trip in is from the stop before Busy. */
  afterBusy?: true
  /** The latest time to leave the stop before: the start less the trip. Null on the first stop. */
  leaveBy: number | null
  /** Added by hand (Add a Stop). */
  added?: true
}

/** That day's hours as the stop shows them, with the "Hours May Differ" line on the dates it applies. */
export function hoursLine(p: PlannerPlace): string {
  if (p.event) return `Event · ${shortClock(p.event.starts)} to ${shortClock(p.event.starts + p.event.minutes)}`
  if (p.closed) return 'Closed That Day'
  if (!p.hours) return p.note ?? CHECK_HOURS
  const open = p.hours.close - p.hours.open >= 1440 ? 'Open All Day' : `Open ${shortClock(p.hours.open)} to ${shortClock(p.hours.close)}`
  return p.note ? `${open} · ${p.note}` : open
}

// ─── The window and Busy ────────────────────────────────────────────────────

/** A Busy time: only ever "Busy" (founder pick 3). Minutes from midnight; ends may be 1440. */
export interface Busy {
  starts: number
  ends: number
}

/** When the day is planned for, and how travel is estimated. */
export interface Schedule {
  start: number
  until: number
  busy: readonly Busy[]
  mode: TravelMode
}

/** "1:00 PM to 3:00 PM". */
export function busyLabel(b: Busy): string {
  return `${clock(b.starts)} to ${b.ends >= MIDNIGHT ? '12:00 AM' : clock(b.ends)}`
}

const byStart = (busy: readonly Busy[]) => [...busy].sort((a, b) => a.starts - b.starts)

/** The chip a window matches, if any. */
export function windowOf(start: number, until: number): WindowKey | null {
  return WINDOW_KEYS.find((k) => WINDOWS[k].start === start && WINDOWS[k].until === until) ?? null
}

/** The window with Busy and its 15 minutes either side taken out: the spans stops can go in, in order. */
export function freeSpans(w: { start: number; until: number; busy: readonly Busy[] }): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = []
  let at = w.start
  for (const b of byStart(w.busy)) {
    const from = Math.max(w.start, b.starts - BUSY_BUFFER)
    const to = Math.min(w.until, b.ends + BUSY_BUFFER)
    if (to <= at) continue
    if (from > at) out.push({ start: at, end: Math.min(from, w.until) })
    at = Math.max(at, to)
    if (at >= w.until) break
  }
  if (at < w.until) out.push({ start: at, end: w.until })
  return out.filter((s) => s.end > s.start)
}

/** Minutes in the window that Busy doesn't take (the status line; no buffer). */
export function freeMinutes(w: { start: number; until: number; busy: readonly Busy[] }): number {
  let busy = 0
  let at = w.start
  for (const b of byStart(w.busy)) {
    const from = Math.max(at, b.starts, w.start)
    const to = Math.min(b.ends, w.until)
    if (to > from) busy += to - from
    at = Math.max(at, to)
  }
  return Math.max(0, w.until - w.start - busy)
}

/** "8 Hours · 6 Hours to Plan Around Busy". */
export function statusLine(w: { start: number; until: number; busy: readonly Busy[] }): string {
  const total = hoursPhrase(w.until - w.start)
  return w.busy.length ? `${total} · ${hoursPhrase(freeMinutes(w))} to Plan Around Busy` : total
}

/** What's wrong with a window, before anything is built. */
export type WindowState = 'ok' | 'until-before-from' | 'passed' | 'busy-full' | 'too-short'

/**
 * The window's edge state. `now` is minutes past midnight when the day is
 * Today (the window starts no earlier than now), else null.
 */
export function windowState(w: { start: number; until: number; busy: readonly Busy[] }, now: number | null): WindowState {
  if (w.until <= w.start) return 'until-before-from'
  if (now !== null && now >= w.until) return 'passed'
  const spans = freeSpans({ ...w, start: now !== null ? Math.max(w.start, now) : w.start })
  if (spans.length === 0) return 'busy-full'
  if (!spans.some((s) => s.end - s.start >= MIN_ROOM)) return 'too-short'
  return 'ok'
}

/** A Busy time that breaks the rules: outside the window, ends before it starts, or overlaps another. */
export type BusyProblem =
  | { index: number; kind: 'order' }
  | { index: number; kind: 'outside' }
  | { index: number; kind: 'overlap'; other: Busy }

/** The first problem with these Busy times in this window, or null. */
export function busyProblem(busy: readonly Busy[], start: number, until: number): BusyProblem | null {
  if (busy.length > MAX_BUSY) return { index: MAX_BUSY, kind: 'outside' }
  for (let i = 0; i < busy.length; i++) {
    const b = busy[i]!
    if (b.ends <= b.starts) return { index: i, kind: 'order' }
    if (b.starts < start || b.ends > until) return { index: i, kind: 'outside' }
    for (let j = 0; j < i; j++) {
      const o = busy[j]!
      if (b.starts < o.ends && o.starts < b.ends) return { index: i, kind: 'overlap', other: o }
    }
  }
  return null
}

/** What the page (and Save) says about a window and its Busy times; null when they're fine. */
export function scheduleError(start: number, until: number, busy: readonly Busy[]): string | null {
  if (until <= start) return `Pick an Until Time After ${clock(start)}.`
  const problem = busyProblem(busy, start, until)
  if (problem?.kind === 'overlap') return `Overlaps Your ${busyLabel(problem.other)} Busy Time.`
  if (problem?.kind === 'order') return 'Pick a Busy End Time After Its Start.'
  if (problem) return 'Keep Busy Times Inside Your Window.'
  return null
}

/** Today's window starts no earlier than now, on the next quarter hour. */
export function startFrom(start: number, now: number | null): number {
  return now === null ? start : Math.max(start, Math.ceil(now / 15) * 15)
}

/** One step of the day: when this stop starts and ends after `prev`, clear of Busy. */
function place(
  p: PlannerPlace,
  minutes: number,
  at: number | undefined,
  prev: { place: PlannerPlace; ends: number } | null,
  s: Schedule
): TimedStop {
  const busy = byStart(s.busy)
  let travel = prev ? travelBetween(prev.place, p, s.mode) : null
  let arrive = prev ? prev.ends + travel!.minutes : s.start
  // A theater or venue with nothing listed that day may be dark (ticket 476).
  const help: string[] = p.kind === 'care' ? ['Book Ahead'] : p.kind === 'show' && !p.event ? ["Check What's On"] : []
  let starts = Math.max(arrive, at ?? 0)
  let length = minutes
  if (p.event) {
    starts = p.event.starts
    length = p.event.minutes
    const clash = busy.find((b) => starts < b.ends && b.starts < starts + length)
    if (clash) help.push(`Overlaps Your ${busyLabel(clash)} Busy Time`)
    if (arrive > p.event.starts) help.push(`Starts at ${shortClock(p.event.starts)}, you'd arrive ${shortClock(arrive)}`)
    else if (prev) help.push(`Starts at ${shortClock(p.event.starts)}, leave by ${shortClock(p.event.starts - travel!.minutes)}`)
  } else {
    if (p.hours && starts < p.hours.open) starts = p.hours.open
    starts = clearOfBusy(starts, length, busy)
  }
  // Busy between the stop before (or the window's start) and this one: the
  // trip in is measured from the stop before Busy and says so (founder
  // 12-20). The trip starts when Busy ends; with no stop before, the 15
  // minutes after Busy stand in for it.
  const since = prev ? prev.ends : s.start
  const between = busy.filter((b) => b.starts >= since && b.ends <= starts).pop()
  if (between) {
    if (travel && prev) travel = { ...travel, from: prev.place.name }
    if (!p.event) {
      arrive = between.ends + (travel ? travel.minutes : BUSY_BUFFER)
      if (arrive > starts) starts = clearOfBusy(arrive, length, busy)
    }
  }
  if (!p.event) {
    if (p.closed) {
      help.push('Closed That Day. Swap it for another place.')
    } else if (p.hours) {
      if (starts >= p.hours.close) help.push(`Closes at ${shortClock(p.hours.close)}, you'd arrive ${shortClock(starts)}`)
      else if (starts + length > p.hours.close)
        help.push(`Closes at ${shortClock(p.hours.close)}, so you'd have ${durationLabel(p.hours.close - starts)}`)
    }
  }
  if (starts + length > s.until) help.push(`Runs Past ${windowClock(s.until)}`)
  if (starts > LAST_START) {
    starts = LAST_START
    help.push('Too Late in the Day. Remove a stop or start earlier.')
  }
  if (travel && travel.miles !== null && travel.minutes >= LONG_LEG_MINUTES) {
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
    ...(between && !p.event ? { afterBusy: true } : {}),
    leaveBy: travel ? starts - travel.minutes : null,
  }
}

/** The first start at or after `starts` clear of each Busy time and its 15 minutes either side. */
function clearOfBusy(starts: number, length: number, busy: readonly Busy[]): number {
  let at = starts
  for (const b of busy) {
    if (at < b.ends + BUSY_BUFFER && at + length > b.starts - BUSY_BUFFER) at = b.ends + BUSY_BUFFER
  }
  return at
}

/**
 * The day's times after any change: each stop starts when the one before ends
 * plus the travel, or later when it waits to open, for its set time or for a
 * Busy time to pass. An event keeps its own time. A stop past Until says so.
 * Stops whose place is no longer in `places` go.
 */
export function retime(stops: readonly PlanStop[], places: ReadonlyMap<string, PlannerPlace>, opts: Schedule): TimedStop[] {
  const out: TimedStop[] = []
  for (const s of stops.slice(0, MAX_STOPS)) {
    const p = places.get(s.id)
    if (!p) continue
    const prev = out[out.length - 1] ?? null
    const t = place(p, clampMinutes(s.minutes), s.at, prev, opts)
    out.push(s.added ? { ...t, added: true } : t)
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
  opts: Schedule
): PlanStop[] {
  const out: PlanStop[] = []
  let prev: TimedStop | null = null
  for (const s of saved.slice(0, MAX_STOPS)) {
    const p = places.get(s.id)
    if (!p) continue
    const free = place(p, clampMinutes(s.minutes), undefined, prev, opts)
    const at = !p.event && s.starts > free.starts ? s.starts : undefined
    const stop: PlanStop = { id: s.id, minutes: clampMinutes(s.minutes), ...(at !== undefined ? { at } : {}) }
    prev = place(p, stop.minutes, at, prev, opts)
    out.push(stop)
  }
  return out
}

/**
 * The first saved stop that now opens after its saved time: "Now Opens 11 AM"
 * for the Hours Changed notice. Null when every stop still fits its hours.
 */
export function hoursChanged(
  saved: readonly { id: string; starts: number }[],
  places: ReadonlyMap<string, PlannerPlace>
): string | null {
  for (const s of saved) {
    const p = places.get(s.id)
    if (!p || p.event || !p.hours) continue
    if (s.starts < p.hours.open) return `Now Opens ${shortClock(p.hours.open)}`
  }
  return null
}

export function clampMinutes(m: number): number {
  if (!Number.isFinite(m)) return 45
  return Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, Math.round(m)))
}

// ─── Build My Day ────────────────────────────────────────────────────────────

const SOURCE_WEIGHT: Record<PlaceSource, number> = { saved: 0, event: 4, pick: 8, nearby: 16 }
/** Saves, then picks, then places that match an interest, then other places nearby (ticket 476). */
const weightOf = (p: PlannerPlace) => (p.source === 'nearby' && p.match ? 12 : SOURCE_WEIGHT[p.source])

/** One sort of stop a kind of day asks for (ticket 476, lib/account/dayKinds.ts). */
export interface DayWant {
  key: string
  test: (p: PlannerPlace) => boolean
  /** What the day is about: every day of this kind has at least one. */
  lead?: true
  /** The most in one day (1 when not set). */
  max?: number
  /** Not before this time of day. */
  from?: number
  /** No start after this. */
  until?: number
  /** Not looked for until the day has reached this time, so lunch doesn't cut the morning short. */
  due?: number
  /** Only in a Full day. */
  full?: true
}

/** A kind of day: its stops in the order they're looked for, each step the best of its wants. */
export interface DayShape {
  steps: readonly (readonly DayWant[])[]
  /** Something to do between two food stops, when the day has room. */
  between?: true
}

type Tier = readonly VisitKind[] | 'preferred' | { wants: readonly DayWant[] }

interface Choice {
  place: PlannerPlace
  want?: DayWant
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
  tiers: readonly Tier[],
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
    /** Free time is kept until here; the visit then starts within MAX_WAIT of it (lookLater). */
    freeUntil?: number
    /** The visit ends by this: the next Busy time's buffer, or Until. */
    deadline: number
  }
): Choice | null {
  for (const tier of tiers) {
    let best: Choice | null = null
    for (const p of pool) {
      if (used.has(placeKey(p)) || p.event || p.closed || p.kind === 'service' || !buildable(p) || !autoPickable(p, ctx.prefer)) continue
      const want = typeof tier === 'object' && 'wants' in tier ? tier.wants.find((w) => w.test(p)) : undefined
      if (!want) {
        const inTier = tier === 'preferred' ? ctx.prefer.has(p.id) : 'wants' in tier ? false : tier.includes(p.kind)
        if (!inTier || byAppointment(p.kind)) continue
      }
      const travel = ctx.prev ? travelBetween(ctx.prev, p, ctx.mode) : null
      // From home the limit is the drive's: a walking day can start a drive away.
      if (travel?.miles != null && travel.miles > MAX_LEG_MILES[ctx.fromHome ? 'drive' : ctx.mode]) continue
      const arrive = ctx.prevEnds + (ctx.fromHome ? 0 : (travel?.minutes ?? 0))
      let starts = Math.max(arrive, ctx.floor ?? 0, want?.from ?? 0)
      if (!fitsTime(p.kind, starts) && tier !== 'preferred') continue
      const minutes = defaultMinutes(p.kind, starts)
      if (p.hours) {
        starts = Math.max(starts, p.hours.open)
        if (starts + minutes > p.hours.close) continue
      }
      if (starts + minutes > ctx.deadline) continue
      if (want?.until !== undefined && starts > want.until) continue
      const wait = starts - arrive
      if (wait > (ctx.maxWait ?? MAX_WAIT)) continue
      if (ctx.freeUntil !== undefined && starts - Math.max(arrive, ctx.freeUntil) > MAX_WAIT) continue
      const score =
        (travel?.minutes ?? 0) +
        weightOf(p) +
        (p.hours ? 0 : 6) +
        (p.kind === ctx.prevKind ? 12 : 0) +
        wait / 2 +
        (ctx.prefer.has(p.id) ? -60 : 0)
      if (!best || score < best.score || (score === best.score && p.name < best.place.name)) {
        best = { place: p, starts, minutes, score, ...(want ? { want } : {}) }
      }
    }
    if (best) return best
  }
  return null
}

/** What this stop of the day should be, by the time and what the day has had. */
type Plan = { tiers: Tier[]; floor?: number; meal?: 'lunch' | 'dinner'; maxWait?: number }

const ANY: readonly VisitKind[] = ['meal', 'coffee', 'culture', 'shop', 'show', 'class', 'treat', 'drinks', 'general']

/** What this stop of the day should be, by the clock and what the day has had (D6 A). */
function tiersFor(step: number, at: number, day: { lunch: boolean; dinner: boolean }, oneStop: boolean, deadline: number): Plan {
  if (oneStop) {
    // One place in the window: a meal when the window holds a mealtime. The
    // one stop can start anywhere in the window, so it waits for the meal
    // (10 AM to 6 PM gives lunch at 11:30, not coffee at 10). buildDay tries
    // a preferred place first and anything at From when no meal fits.
    if (at < 11 * 60 && deadline <= LUNCH_FROM) return { tiers: ['preferred', ['coffee'], ANY] }
    const wait = deadline - at
    if (at <= 14 * 60 && deadline >= LUNCH_FROM + MIN_ROOM) return { tiers: [['meal']], floor: Math.max(at, LUNCH_FROM), meal: 'lunch', maxWait: wait }
    if (deadline >= DINNER_FROM + MIN_ROOM) return { tiers: [['meal']], floor: Math.max(at, DINNER_FROM), meal: 'dinner', maxWait: wait }
    return { tiers: ['preferred', ANY] }
  }
  if (step === 0 && at < 11 * 60) return { tiers: ['preferred', ['coffee'], ACTIVITY] }
  if (!day.lunch && at >= 11 * 60 && at <= 14 * 60) return { tiers: ['preferred', ['meal'], ACTIVITY], floor: LUNCH_FROM, meal: 'lunch' }
  if (!day.dinner && at >= DINNER_FROM - 15) {
    return { tiers: ['preferred', ['meal'], EVENING], floor: DINNER_FROM, meal: 'dinner' }
  }
  if (at >= DINNER_FROM) return { tiers: ['preferred', EVENING] }
  return { tiers: ['preferred', ACTIVITY, ['treat', 'show']] }
}

/** The day so far, for a kind of day. */
interface ShapeDay {
  shape: DayShape
  full: boolean
  /** Stops of each want so far, by key. */
  had: Map<string, number>
  hasLead: boolean
  /** Stops still to come, this one included. */
  left: number
  prevFood: boolean
}

/** What this stop of a kind of day should be. The last stop is kept for a lead until the day has one. */
function shapeTiers(d: ShapeDay, at: number): Plan {
  const open = (w: DayWant) => (d.had.get(w.key) ?? 0) < (w.max ?? 1) && (!w.full || d.full) && at >= (w.due ?? 0)
  const only = (w: DayWant) => open(w) && (d.hasLead || d.left > 1 || !!w.lead)
  const steps = d.shape.steps.map((s) => s.filter(only)).filter((s) => s.length > 0)
  // Something to do between two food stops; a meal that's due still comes first.
  const wait = (s: readonly DayWant[]) => !!d.shape.between && d.prevFood && d.left > 2 && s.some((w) => w.lead && w.due === undefined)
  return { tiers: [...steps.filter((s) => !wait(s)), ...steps.filter(wait)].map((wants) => ({ wants })) }
}

/** When nothing fits the afternoon, a day that runs into the evening may wait up to two hours for dinner (shown as a set time). */
const DINNER_WAIT: Plan = { tiers: ['preferred', ['meal'], EVENING, ACTIVITY], floor: DINNER_FROM, meal: 'dinner', maxWait: DINNER_GAP }

/**
 * Nothing fits right now, so look later, a quarter hour at a time, asking what
 * each time calls for: after a 10 AM coffee with no shop or museum open yet,
 * lunch at 11:30 (ticket 470). Between stops the free time is two hours at
 * most, as it is for dinner; a day with no stops yet can start at any time.
 */
function lookLater(
  pool: readonly PlannerPlace[],
  used: ReadonlySet<string>,
  ctx: Parameters<typeof choose>[3],
  step: number,
  day: { lunch: boolean; dinner: boolean },
  shaped: ShapeDay | null
): { choice: Choice; plan: Plan } | null {
  const from = Math.max(ctx.prevEnds, ctx.floor ?? 0)
  for (let at = (Math.floor(from / 15) + 1) * 15; at < ctx.deadline; at += 15) {
    const plan = shaped ? shapeTiers(shaped, at) : tiersFor(step, at, day, false, ctx.deadline)
    const choice = choose(pool, used, plan.tiers, {
      ...ctx,
      floor: Math.max(at, plan.floor ?? 0),
      freeUntil: at,
      maxWait: ctx.fromHome ? Infinity : DINNER_GAP,
    })
    if (choice) return { choice, plan }
  }
  return null
}

export interface BuildResult {
  stops: PlanStop[]
  /** Nothing in the pool fits the window: "Nothing Open Then Near You". */
  empty: boolean
  /** A kind of day: how many stops are what the day is about. */
  leads?: number
}

export type BuildOptions = Schedule & {
  /** Where the day starts from (home), for the first stop's distance. */
  origin?: LatLng | null
  /** Places to use first (Tell Us Your Day). */
  prefer?: readonly string[]
  /** Just One Stop: one place in the window. */
  oneStop?: boolean
  /** Pick a Kind of Day (ticket 476): what the day leads with and how it fills. */
  shape?: DayShape
  /** With `shape`: up to 3 stops, or up to 6. */
  pace?: 'easy' | 'full'
}

/** The most stops at each pace. */
export const PACE_STOPS = { easy: 3, full: BUILD_STOPS } as const

/**
 * Build My Day: a timed day inside the window, around Busy, from the pool.
 * Events the member saved (or `prefer` names) that day are held at their
 * times; other stops fill around them, up to 6 (or one, with Just One Stop).
 * Every stop starts at or after From and ends by Until, clear of Busy and its
 * 15 minutes either side. Never one place twice.
 */
export function buildDay(pool: readonly PlannerPlace[], opts: BuildOptions): BuildResult {
  const built = buildFrom(pool, opts)
  // A kind of day looks further whenever it has room left (ticket 476).
  const enough = opts.shape ? PACE_STOPS[opts.pace ?? 'full'] : 2
  if (opts.origin || opts.oneStop || built.stops.length >= enough) return built
  // With no start point the pool can hold several cities, and the first stop
  // can be the only place in its own (ticket 470). Take the area with the
  // fullest day instead, unless that drops a save or a place they asked for.
  const theirs = new Set([...pool.filter((p) => p.source === 'saved').map((p) => p.id), ...(opts.prefer ?? [])])
  const kept = (b: BuildResult) => b.stops.filter((s) => theirs.has(s.id)).length
  let best = built
  for (const area of areasOf(pool, MAX_LEG_MILES[opts.mode])) {
    const b = buildFrom(area, opts)
    if (b.stops.length > best.stops.length && kept(b) >= kept(built) && (b.leads ?? 0) >= (built.leads ?? 0)) best = b
  }
  return best
}

/** The pool by area: the places within `miles` of the first one on the map, then of the first one that leaves out, and so on. */
function areasOf(pool: readonly PlannerPlace[], miles: number): PlannerPlace[][] {
  const seeds: LatLng[] = []
  for (const p of pool) {
    const at = pointOf(p)
    if (at && !seeds.some((seed) => distanceMiles(seed, at) <= miles)) seeds.push(at)
  }
  return seeds.map((seed) =>
    pool.filter((p) => {
      const at = pointOf(p)
      return !!at && distanceMiles(seed, at) <= miles
    })
  )
}

/** The want an event answers on this kind of day. A gathering we can't place (a vigil, a memorial) answers none. */
function eventWant(p: PlannerPlace, shape: DayShape): DayWant | undefined {
  if (!p.event || p.closed || p.kind === 'general' || byAppointment(p.kind) || !p.purpose || p.purpose === 'An Event') return undefined
  const { starts } = p.event
  return shape.steps.flat().find((w) => w.lead && w.test(p) && starts >= (w.from ?? 0) && starts <= (w.until ?? MIDNIGHT))
}

/** The events a kind of day holds: the member's saved ones that suit it, or the nearest listed one. One of each sort. */
function shapeEvents(pool: readonly PlannerPlace[], opts: BuildOptions, shape: DayShape): PlannerPlace[] {
  const from = opts.origin ?? null
  const miles = (p: PlannerPlace) => {
    const at = pointOf(p)
    return from && at ? distanceMiles(from, at) : null
  }
  const suits = pool.filter((p) => eventWant(p, shape))
  const saved = suits.filter((p) => p.source === 'saved')
  const near = suits
    .filter((p) => hasStreet(p) && miles(p) !== null && miles(p)! <= MAX_LEG_MILES.drive)
    .sort((a, b) => miles(a)! - miles(b)! || a.name.localeCompare(b.name))
  const keys = new Set<string>()
  return (saved.length ? saved : near.slice(0, 1)).filter((p) => {
    const key = eventWant(p, shape)!.key
    return !keys.has(key) && !!keys.add(key)
  })
}

/** One pass over the pool, from the first stop that fits. */
function buildFrom(pool: readonly PlannerPlace[], opts: BuildOptions): BuildResult {
  const { shape } = opts
  const total = opts.oneStop ? 1 : shape ? PACE_STOPS[opts.pace ?? 'full'] : BUILD_STOPS
  const prefer = new Set(opts.prefer ?? [])
  const used = new Set<string>()
  const spans = freeSpans(opts)
  const inSpan = (from: number, to: number) => spans.some((sp) => from >= sp.start && to <= sp.end)
  const held = (p: PlannerPlace) => !!p.event && inSpan(p.event.starts, p.event.starts + p.event.minutes)
  const fixed = (shape ? shapeEvents(pool.filter(held), opts, shape) : pool.filter((p) => held(p) && (prefer.has(p.id) || p.source === 'saved')))
    .sort((a, b) => a.event!.starts - b.event!.starts)
    .slice(0, total)
  const stops: PlanStop[] = []
  const day = { lunch: false, dinner: false }
  const had = new Map<string, number>()
  let leads = 0
  const count = (w: DayWant | undefined) => {
    if (!w) return
    had.set(w.key, (had.get(w.key) ?? 0) + 1)
    if (w.lead) leads += 1
  }
  const origin = opts.origin ? { lat: opts.origin.lat, lng: opts.origin.lng } : null
  let span = 0
  let prev: PlannerPlace | null = null
  let ends = spans[0]?.start ?? opts.start
  // When the stop before really ends (`ends` moves on past a Busy time).
  let prevEnds = ends
  // After a Busy time: the trip is from the stop before it, starting when Busy
  // ends, and nothing starts inside the 15 minutes after it.
  let floor = 0

  while (stops.length < total && span < spans.length) {
    const deadline = spans[span]!.end
    const next = fixed[0] && fixed[0].event!.starts < deadline ? fixed[0] : null
    // An event still to come counts: it is the lead, and its sort isn't picked twice.
    const coming = new Map(had)
    if (shape) for (const e of fixed) coming.set(eventWant(e, shape)!.key, (coming.get(eventWant(e, shape)!.key) ?? 0) + 1)
    const shaped: ShapeDay | null = shape
      ? {
          shape,
          full: opts.pace !== 'easy',
          had: coming,
          hasLead: leads > 0 || fixed.length > 0,
          left: total - stops.length,
          prevFood: !!prev && FOOD.has(prev.kind),
        }
      : null
    const plan = shaped ? shapeTiers(shaped, ends) : tiersFor(stops.length, ends, day, !!opts.oneStop, deadline)
    // With only the held events left to fit, they go next.
    const room = total - stops.length > fixed.length
    const ctx = {
      prev: prev ?? origin,
      fromHome: !prev,
      prevKind: prev?.kind ?? null,
      prevEnds: ends,
      mode: opts.mode,
      prefer,
      floor,
      deadline,
    }
    let choice: Choice | null = null
    let used_plan = plan
    if (room) {
      // Just One Stop that waits for a meal: a preferred place at From comes first, and anything at From if no meal fits.
      const waitsForMeal = !!opts.oneStop && plan.floor != null
      if (waitsForMeal) choice = choose(pool, used, ['preferred'], ctx)
      choice ??= choose(pool, used, plan.tiers, { ...ctx, floor: Math.max(floor, plan.floor ?? 0), maxWait: plan.maxWait })
      if (!choice && waitsForMeal) choice = choose(pool, used, [ANY], ctx)
      if (!choice && !shape && !day.dinner && !opts.oneStop && deadline >= DINNER_FROM + 60 && ends >= DINNER_FROM - DINNER_GAP && ends < DINNER_FROM) {
        choice = choose(pool, used, DINNER_WAIT.tiers, { ...ctx, floor: Math.max(floor, DINNER_WAIT.floor ?? 0), maxWait: DINNER_WAIT.maxWait })
        used_plan = DINNER_WAIT
      }
      if (!choice && (shape || !opts.oneStop)) {
        const later = lookLater(pool, used, ctx, stops.length, day, shaped)
        if (later) {
          choice = later.choice
          used_plan = later.plan
        }
      }
    }
    if (next) {
      const after = choice ? choice.starts + choice.minutes + travelBetween(choice.place, next, opts.mode).minutes : Infinity
      if (!choice || after > next.event!.starts) {
        fixed.shift()
        used.add(placeKey(next))
        if (shape) count(eventWant(next, shape))
        stops.push({ id: next.id, minutes: clampMinutes(next.event!.minutes) })
        prev = next
        ends = next.event!.starts + next.event!.minutes
        prevEnds = ends
        floor = 0
        continue
      }
    }
    if (!choice) {
      // Nothing more fits before Busy (or Until): carry on after it. With a
      // stop before, the trip is from there and leaves when Busy ends.
      span += 1
      if (spans[span]) {
        floor = spans[span]!.start
        ends = prev ? floor - BUSY_BUFFER : floor
      }
      continue
    }
    used.add(placeKey(choice.place))
    count(choice.want)
    const arrive = Math.max(floor, ends + (prev ? travelBetween(prev, choice.place, opts.mode).minutes : 0))
    // Where the finished day would put it with no set time: before a Busy time
    // it was planned for after, if it fits there (lunch at 10 AM).
    const free = place(choice.place, choice.minutes, undefined, prev ? { place: prev, ends: prevEnds } : null, opts)
    const at = choice.starts > Math.min(arrive, free.starts) ? choice.starts : undefined
    stops.push({ id: choice.place.id, minutes: choice.minutes, ...(at !== undefined ? { at } : {}) })
    if (choice.place.kind === 'meal' && used_plan.meal) day[used_plan.meal] = true
    else if (choice.place.kind === 'meal') day[choice.starts >= DINNER_FROM ? 'dinner' : 'lunch'] = true
    prev = choice.place
    ends = choice.starts + choice.minutes
    prevEnds = ends
    floor = 0
  }
  return { stops, empty: stops.length === 0, ...(shape ? { leads } : {}) }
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
export function addStop(stops: readonly PlanStop[], timed: readonly TimedStop[], place: PlannerPlace, start: number): PlanStop[] {
  if (stops.length >= MAX_STOPS || stops.some((s) => s.id === place.id)) return [...stops]
  const ends = timed[timed.length - 1]?.ends ?? start
  if (place.event) {
    const i = timed.findIndex((t) => t.starts > place.event!.starts)
    const stop: PlanStop = { id: place.id, minutes: clampMinutes(place.event.minutes), added: true }
    if (i === -1) return [...stops, stop]
    const next: PlanStop[] = [...stops.slice(0, i), stop, ...stops.slice(i).map((s) => ({ ...s }))]
    if (next[i + 1]) delete next[i + 1]!.at
    return next
  }
  return [...stops, { id: place.id, minutes: defaultMinutes(place.kind, ends), added: true }]
}

export interface PlaceOption {
  place: PlannerPlace
  /** From the stop before (or the last stop, when adding). Null when either has no map point. */
  miles: number | null
}

const group = (k: VisitKind) => (FOOD.has(k) ? 'food' : k === 'care' ? 'care' : 'do')

/** Three places to swap in for stop `index`: the same sort of stop (self-care for self-care), open then, nearest the stop before. */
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
      if (used.has(placeKey(p)) || p.event || p.closed || p.kind === 'service' || !buildable(p) || !autoPickable(p) || group(p.kind) !== want) return false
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
    pool.filter((p) => !used.has(placeKey(p)) && !p.closed && (!byAppointment(p.kind) || p.source === 'saved')),
    last,
    mode
  ))
}

function rankOptions(places: PlannerPlace[], from: PlannerPlace | null, mode: TravelMode): PlaceOption[] {
  return places
    .map((p) => {
      const t = from ? travelBetween(from, p, mode) : null
      return { place: p, miles: t?.miles ?? null, score: (t?.minutes ?? 0) + weightOf(p) }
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

/** One route per stretch between Busy times: one Open Route, or Route Before Busy and Route After Busy when Busy splits the day. */
export function dayRoutes(timed: readonly TimedStop[], busy: readonly Busy[], mode: TravelMode): { label: string; url: string }[] {
  const groups: TimedStop[][] = [[]]
  for (let i = 0; i < timed.length; i++) {
    const t = timed[i]!
    const before = timed[i - 1]
    if (before && busy.some((b) => b.starts >= before.ends && b.ends <= t.starts)) groups.push([])
    groups[groups.length - 1]!.push(t)
  }
  const routes = groups.map((g) => routeUrl(g.map((t) => t.place), mode))
  if (groups.length === 1) return routes[0] ? [{ label: 'Open Route in Google Maps', url: routes[0] }] : []
  return routes.flatMap((url, i) => {
    if (!url) return []
    const label = i === 0 ? 'Route Before Busy' : i === groups.length - 1 ? 'Route After Busy' : 'Route Between Busy Times'
    return [{ label, url }]
  })
}

/** The day in time order: stops and Busy bands, for the timeline. */
export type TimelineItem = { type: 'stop'; stop: TimedStop; index: number } | { type: 'busy'; busy: Busy; index: number }

export function timelineItems(timed: readonly TimedStop[], busy: readonly Busy[]): TimelineItem[] {
  const items: TimelineItem[] = [
    ...timed.map((stop, index) => ({ type: 'stop' as const, stop, index })),
    ...busy.map((b, index) => ({ type: 'busy' as const, busy: b, index })),
  ]
  const at = (i: TimelineItem) => (i.type === 'stop' ? i.stop.starts : i.busy.starts)
  return items.sort((a, b) => at(a) - at(b) || (a.type === 'busy' ? -1 : 1))
}

/** "5 Stops · 9:55 AM to 5 PM": from leaving for the first stop (when known) to the end of the last. */
export function daySummary(timed: readonly TimedStop[], leaveBy?: number | null): string {
  if (timed.length === 0) return ''
  const n = timed.length
  const from = leaveBy ?? timed[0]!.starts
  return `${n} ${n === 1 ? 'Stop' : 'Stops'} · ${shortClock(from)} to ${shortClock(timed[n - 1]!.ends)}`
}

/**
 * That day's hours in minutes from the HH:MM day: the same open and
 * close is open all day; a close at or before the open is after midnight.
 */
export function hoursMinutes(day: { open: string; close: string }): { open: number; close: number } | null {
  const open = fromHHMM(day.open)
  const close = fromHHMM(day.close)
  if (open === null || close === null) return null
  if (open === close) return { open: 0, close: 1440 }
  return { open, close: close <= open ? close + 1440 : close }
}

// ─── The card on My Account (D4 B) ──────────────────────────────────────────

/** Stop rows the card shows before "+N More Stops". */
export const CARD_ROWS = 2
/** Other plans the card lists under the next one. */
export const CARD_OTHERS = 2

export interface DayCardRow {
  key: string
  /** "1 PM" */
  time: string
  /** "Lunch" (round 5: the row says what: "1 PM Lunch · Long Table Kitchen"). */
  purpose: Purpose
  name: string
  href: string
  /** The trip into this stop; null on the first. */
  travel: string | null
}

/** A saved plan as a line: the card's other plans and the planner's Your Plans list. */
export interface PlanLine {
  date: string
  /** "Tue, Dec 29" */
  label: string
  /** "6 to 10 PM · 2 Stops" */
  meta: string
}

export interface UpcomingPlan {
  date: string
  start: number
  until: number
  stops: number
}

/** "6 to 10 PM · 2 Stops". */
export function planMeta(p: { start: number; until: number; stops: number }): string {
  return `${rangeLabel(p.start, p.until)} · ${p.stops} ${p.stops === 1 ? 'Stop' : 'Stops'}`
}

export function planLine(p: UpcomingPlan): PlanLine {
  return { date: p.date, label: dayLabel(p.date), meta: planMeta(p) }
}

export interface DateChip {
  date: string
  /** Today, Tomorrow, "Sat, Dec 26" */
  label: string
  /** The card's heading for it: "This Saturday, Dec 26", "Tomorrow, Dec 21". */
  heading: string
}

export type DayCard =
  | { show: false }
  | {
      show: true
      mode: 'planned'
      date: string
      /** "Saturday, Dec 26" */
      heading: string
      /** "10 AM to 6 PM · 5 Stops" */
      meta: string
      rows: DayCardRow[]
      /** Stops past the rows shown. */
      more: number
      routes: { label: string; url: string }[]
      others: PlanLine[]
      reminder: ReminderState
      /** On the plan's date only (round 5, W4 A). */
      nextUp: NextUp | null
    }
  | {
      show: true
      mode: 'start'
      chips: DateChip[]
      /** The chip chosen to start: This Saturday when it's a chip. */
      chosen: string
      reminder: ReminderState
      /** They have saves, picks or interests to start from: the line under the buttons (ticket 476). */
      knows: boolean
    }

/**
 * The card. A plan: the next one, its first stops with their times and
 * travel, then up to 2 more plans. No plan (or every planned place gone):
 * date chips to plan a day, when there's somewhere to go.
 */
export function composeDayCard(input: {
  next: { date: string; start: number; until: number; busy: readonly Busy[]; timed: readonly TimedStop[]; mode: TravelMode } | null
  /** Today and the minutes past midnight now, in the member's zone: Next Up shows when the plan is today's. */
  today?: string
  now?: number
  others: readonly UpcomingPlan[]
  chips: readonly DateChip[]
  chosen: string
  /** The pool has at least one place Build My Day could use. */
  canBuild: boolean
  reminder: ReminderState
  knows?: boolean
}): DayCard {
  const next = input.next
  if (next && next.timed.length > 0) {
    return {
      show: true,
      mode: 'planned',
      date: next.date,
      heading: longLabel(next.date),
      meta: planMeta({ start: next.start, until: next.until, stops: next.timed.length }),
      rows: next.timed.slice(0, CARD_ROWS).map((t, i) => ({
        key: `${i}:${t.place.id}`,
        time: shortClock(t.starts),
        purpose: purposeOf(t.place, t.starts),
        name: t.place.name,
        href: t.place.href,
        // After Busy the label says where the trip is from ("· from Long Table Kitchen").
        travel: t.travel ? travelLabel(t.travel) : null,
      })),
      more: Math.max(0, next.timed.length - CARD_ROWS),
      routes: dayRoutes(next.timed, next.busy, next.mode),
      others: input.others.slice(0, CARD_OTHERS).map(planLine),
      reminder: input.reminder,
      nextUp: input.today === next.date && input.now !== undefined ? nextUp(next.timed, input.now) : null,
    }
  }
  if (!input.canBuild || input.chips.length === 0) return { show: false }
  return { show: true, mode: 'start', chips: [...input.chips], chosen: input.chosen, reminder: input.reminder, knows: input.knows ?? false }
}

/**
 * Round 5, W4 A (founder 12-21): Next Up, on the plan's date only.
 * - Before a stop's leave time: "Leave by 2:30 PM" (no trip known: "At 2:40 PM").
 * - From its leave time to its start: "Leave Now".
 * - Once it starts: that stop's own times ("2:40 PM to 3:55 PM"), never Leave Now.
 * - After the last stop ends: "That's Your Day".
 * `then` is the stop after it: "Then Something Sweet at 4:05 PM."
 */
export type NextUp =
  | {
      state: 'leave' | 'leave-now' | 'on'
      /** The stop's index in the day. */
      index: number
      /** "Leave by 2:30 PM", "At 2:40 PM", "Leave Now", "2:40 PM to 3:55 PM" */
      line: string
      /** "Art · Kiln Studio" */
      what: string
      name: string
      href: string
      directions: string | null
      then: string | null
    }
  | { state: 'done' }

export function nextUp(timed: readonly TimedStop[], now: number, startLeave?: number | null): NextUp | null {
  if (timed.length === 0) return null
  const index = timed.findIndex((t) => now < t.ends)
  if (index === -1) return { state: 'done' }
  const t = timed[index]!
  const leave = t.travel ? t.starts - t.travel.minutes : index === 0 && startLeave != null ? startLeave : null
  const state = now >= t.starts ? 'on' : leave !== null && now >= leave ? 'leave-now' : 'leave'
  // From the start card the leave time is "about" (the start is approximate), as that card says.
  const about = !t.travel && index === 0 && startLeave != null ? 'about ' : ''
  const line =
    state === 'on'
      ? `${clock(t.starts)} to ${clock(t.ends)}`
      : state === 'leave-now'
        ? 'Leave Now'
        : leave !== null
          ? `Leave by ${about}${clock(leave)}`
          : `At ${clock(t.starts)}`
  const after = timed[index + 1]
  return {
    state,
    index,
    line,
    what: `${purposeOf(t.place, t.starts)} · ${t.place.name}`,
    name: t.place.name,
    href: t.place.href,
    directions: directionsUrl(t.place),
    then: after ? `Then ${purposeOf(after.place, after.starts)} at ${clock(after.starts)}.` : null,
  }
}

/** True when Build My Day has at least one place to use. */
export function canBuild(pool: readonly PlannerPlace[]): boolean {
  return pool.some((p) => !p.closed && (p.event || !byAppointment(p.kind)))
}
