// =============================================================================
// Ticket 414 (My Account round 3, G0): Plan Your Saturday, the pure part.
//
// The card offers three places open on the coming Saturday, drawn from this
// week's picks and the places the member saved. Each one shows its Saturday
// hours ("Open 10 AM to 4 PM"), with a holiday or one-off override for that
// date winning over the weekly hours. Only places you go to: online-only and
// come-to-you businesses are left out, and so is a place closed that Saturday.
// Few owners list hours yet (founder 12-20), so a place with none still fills
// a spot after the known-open ones, labelled "Hours Not Listed · Check Before
// You Go".
//
// Add to Saturday keeps one private plan; Not This Week hides the card until
// the next Saturday's week. The Friday reminder (6 PM local, once) is
// opt-in and capped. The reads are saturdayData.ts; everything here is pure.
// =============================================================================

import { formatTime } from '@/lib/listings/openStatus'
import { overrideDayHours } from '@/lib/listings/hoursOverrides'
import { localClock } from '@/lib/notify/clock'
import type { DayHours, HoursOverride, WeeklyHours } from '@/types'

export const SATURDAY_PLACES = 3
/** The Friday reminder goes from 6 PM local; two more hourly runs cover a missed one. The ref holds it to once. */
export const REMINDER_FROM = 18
export const REMINDER_UNTIL = 21
/** Places you go to. Online and come-to-you businesses have no door to plan a Saturday around. */
const VISIT_TYPES: ReadonlySet<string> = new Set(['physical', 'hybrid'])

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

/** A YYYY-MM-DD key `days` after `date`, in calendar days (no time zone involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10)
}

/** The coming Saturday in the member's zone, as YYYY-MM-DD. On a Saturday, that day. */
export function saturdayOf(now: Date, timezone: string | null | undefined): string {
  const clock = localClock(now, timezone)
  return addDays(clock.date, (6 - clock.weekday + 7) % 7)
}

/** True for a YYYY-MM-DD that is a Saturday. */
export function isSaturday(date: unknown): date is string {
  if (typeof date !== 'string' || !DATE.test(date)) return false
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const at = new Date(Date.UTC(y, m - 1, d))
  return at.toISOString().slice(0, 10) === date && at.getUTCDay() === 6
}

/** "Dec 26". Read at noon UTC so the day never shifts. */
export function saturdayLabel(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`)
  )
}

/** The Saturday a Friday reminder is for: the member's tomorrow, on a Friday from 6 PM. Null otherwise. */
export function reminderSaturday(now: Date, timezone: string | null | undefined): string | null {
  const clock = localClock(now, timezone)
  if (clock.weekday !== 5 || clock.hour < REMINDER_FROM || clock.hour >= REMINDER_UNTIL) return null
  return addDays(clock.date, 1)
}

/** "10 AM", "7:30 PM". */
function shortTime(t: string): string {
  return formatTime(t).replace(':00 ', ' ')
}

/** The place's Saturday hours: the override for that date if it has one, else the weekly hours. Null when closed. */
export function saturdayHours(hours: WeeklyHours | null, override: HoursOverride | null): DayHours | null {
  const day = (override && overrideDayHours(override)) ?? hours?.saturday ?? null
  return day && !day.closed ? day : null
}

/** The line a place with no hours listed shows in place of its hours. */
export const CHECK_HOURS = 'Hours Not Listed · Check Before You Go'

/** "Open 10 AM to 4 PM"; the same open and close reads "Open All Day". */
export function hoursLabel(day: DayHours): string {
  return day.open === day.close ? 'Open All Day' : `Open ${shortTime(day.open)} to ${shortTime(day.close)}`
}

export interface SaturdayCandidate {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  /** The second line before the hours: the category, else the city. */
  area: string | null
  cityId: string | null
  locationType: string | null
  hours: WeeklyHours | null
  /** The owner's override for that Saturday, if any. */
  override: HoursOverride | null
}

export interface SaturdayOption {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  area: string | null
  hours: string
  /** No hours listed for that Saturday: open isn't known, so it ranks after the known-open places. */
  checkHours?: boolean
}

/** The candidate as the card shows it, or null when it can't be planned for that Saturday (closed, or not a place to go). */
export function saturdayOption(c: SaturdayCandidate): SaturdayOption | null {
  if (!c.locationType || !VISIT_TYPES.has(c.locationType)) return null
  const base = { listingId: c.listingId, name: c.name, href: c.href, imageSrc: c.imageSrc, area: c.area }
  // No override and no weekly hours: open isn't known, so say to check.
  if (!c.override && !c.hours) return { ...base, hours: CHECK_HOURS, checkHours: true }
  const day = saturdayHours(c.hours, c.override)
  if (!day) return null
  return { ...base, hours: hoursLabel(day) }
}

/**
 * Three places for Saturday, in the order given (this week's pick, then
 * saved places newest first, then the other picks): known-open places first,
 * then places with no hours listed; within each, the member's home city ahead
 * of the rest. Never a place closed that Saturday, never one place twice.
 */
export function pickSaturdayPlaces(
  candidates: readonly SaturdayCandidate[],
  opts: { homeCityId?: string | null; count?: number } = {}
): SaturdayOption[] {
  const count = opts.count ?? SATURDAY_PLACES
  const seen = new Set<string>()
  const open: { option: SaturdayOption; home: boolean }[] = []
  for (const c of candidates) {
    if (seen.has(c.listingId)) continue
    seen.add(c.listingId)
    const option = saturdayOption(c)
    if (option) open.push({ option, home: !!opts.homeCityId && c.cityId === opts.homeCityId })
  }
  // A stable sort: known-open before check-hours, home city first, the given order kept within each group.
  const rank = (o: (typeof open)[number]) => (o.option.checkHours ? 2 : 0) + (o.home ? 0 : 1)
  const ranked = [...open].sort((a, b) => rank(a) - rank(b))
  return ranked.slice(0, count).map((o) => o.option)
}

/** What the reminder line on the card says. 'none' when alerts are off sitewide, or it's Saturday already. */
export type ReminderState = 'on' | 'off' | 'none'

export interface SaturdayPlanRow {
  status: 'planned' | 'skipped'
  listingId: string | null
}

export type SaturdayCard =
  | { show: false }
  | {
      show: true
      mode: 'pick' | 'planned'
      saturday: string
      /** "Dec 26" */
      label: string
      /** Up to three places for that Saturday (known-open first); also what Change Plan offers. */
      options: SaturdayOption[]
      /** The planned place. Null in pick mode, or when the planned place has left the site. */
      plan: SaturdayOption | null
      reminder: ReminderState
    }

/**
 * The card for this week. Not This Week hides it. A plan shows its place (one
 * that has since closed for the day says so); otherwise three places, or no
 * card when there are none.
 */
export function composeSaturday(input: {
  saturday: string
  row: SaturdayPlanRow | null
  options: readonly SaturdayOption[]
  planned: SaturdayOption | null
  reminder: ReminderState
}): SaturdayCard {
  const { saturday, row, reminder } = input
  const base = { show: true as const, saturday, label: saturdayLabel(saturday), options: [...input.options], reminder }
  if (row?.status === 'skipped') return { show: false }
  if (row?.status === 'planned') return { ...base, mode: 'planned', plan: input.planned }
  if (input.options.length === 0) return { show: false }
  return { ...base, mode: 'pick', plan: null }
}
