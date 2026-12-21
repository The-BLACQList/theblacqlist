// =============================================================================
// Ticket 414 (My Account round 3, G0): Plan Your Day, the date and hours
// helpers. The planner itself (Build My Day, times, travel, Busy) is
// dayPlanner.ts; the reads are dayPlanData.ts.
//
// Founder 12-20: any date from Today to Today + 30 in the member's own zone,
// one plan per date. A day's hours come from the weekly hours for that
// weekday, with the owner's Holiday Hours (a one-off override for that date)
// winning. Few owners list hours yet, so a place with none says "Hours Not
// Listed · Check Before You Go". On a handful of dates where hours often
// change (Dec 24, 25, 31, Jan 1 and the US federal holidays) a place with no
// hours for that date also says "Hours May Differ {Dec 25}". That date list
// only adds the hours line: no holiday content, markers or greetings anywhere
// (ticket Scope 7).
//
// The reminder (from 6 PM the evening before, once) is opt-in and capped.
// =============================================================================

import { formatTime } from '@/lib/listings/openStatus'
import { overrideDayHours } from '@/lib/listings/hoursOverrides'
import { localClock } from '@/lib/notify/clock'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'
import type { DayHours, HoursOverride, WeeklyHours } from '@/types'

/** Plans open this many days ahead: Today plus 30 more, 31 dates. */
export const PLAN_AHEAD_DAYS = 30

/** The reminder goes from 6 PM local the evening before; two more hourly runs cover a missed one. The ref holds it to once. */
export const REMINDER_FROM = 18
export const REMINDER_UNTIL = 21

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

/** A YYYY-MM-DD key `days` after `date`, in calendar days (no time zone involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Whole days from `a` to `b` (both YYYY-MM-DD). */
export function daysBetween(a: string, b: string): number {
  const at = (s: string) => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number]
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((at(b) - at(a)) / DAY_MS)
}

/** True for a real calendar date written YYYY-MM-DD. */
export function isDateKey(date: unknown): date is string {
  if (typeof date !== 'string' || !DATE.test(date)) return false
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) === date
}

/** 0 = Sunday ... 6 = Saturday, for a YYYY-MM-DD. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

/** Today in the member's zone, YYYY-MM-DD. */
export function todayOf(now: Date, timezone: string | null | undefined): string {
  return localClock(now, timezone).date
}

/** Minutes past midnight now, in the member's zone. */
export function minutesNow(now: Date, timezone: string | null | undefined): number {
  const zone = cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  )
  return (Number(parts.hour) % 24) * 60 + Number(parts.minute)
}

/** The last date a plan can be made for: Today + 30. */
export function lastPlanDate(now: Date, timezone: string | null | undefined): string {
  return addDays(todayOf(now, timezone), PLAN_AHEAD_DAYS)
}

/** True for a date from Today to Today + 30 in the member's zone. */
export function isPlanDate(date: unknown, now: Date, timezone: string | null | undefined): date is string {
  if (!isDateKey(date)) return false
  const ahead = daysBetween(todayOf(now, timezone), date)
  return ahead >= 0 && ahead <= PLAN_AHEAD_DAYS
}

/** The coming Saturday in the member's zone, as YYYY-MM-DD. On a Saturday, that day. */
export function saturdayOf(now: Date, timezone: string | null | undefined): string {
  const clock = localClock(now, timezone)
  return addDays(clock.date, (6 - clock.weekday + 7) % 7)
}

const at = (date: string) => new Date(`${date}T12:00:00Z`)

/** "Sat, Dec 26". Read at noon UTC so the day never shifts. */
export function dayLabel(date: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(at(date))
}

/** "Saturday, Dec 26". */
export function longLabel(date: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(at(date))
}

/** "Saturday, December 26": what a screen reader hears for a day in the month grid. */
export function fullLabel(date: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(at(date))
}

/** "Dec 26". */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(at(date))
}

/** What a date chip says: Today, Tomorrow, else "Sat, Dec 26". */
export function chipLabel(date: string, today: string): string {
  const ahead = daysBetween(today, date)
  if (ahead === 0) return 'Today'
  if (ahead === 1) return 'Tomorrow'
  return dayLabel(date)
}

/**
 * D1 A: up to 3 date chips. Today, Tomorrow, then the next weekend day
 * (Saturday or Sunday) not already shown. On a Saturday that's Sunday is
 * Tomorrow, so the third chip is next Saturday.
 */
export function dateChips(today: string): string[] {
  const chips = [today, addDays(today, 1)]
  for (let i = 2; i <= 8; i++) {
    const d = addDays(today, i)
    const w = weekdayOf(d)
    if (w === 6 || w === 0) {
      chips.push(d)
      break
    }
  }
  return chips
}

/** The date the reminder is for: the member's tomorrow, from 6 PM to 9 PM local. Null otherwise. */
export function reminderDate(now: Date, timezone: string | null | undefined): string | null {
  const clock = localClock(now, timezone)
  if (clock.hour < REMINDER_FROM || clock.hour >= REMINDER_UNTIL) return null
  return addDays(clock.date, 1)
}

/** The Monday that starts `date`'s week (Monday to Sunday), YYYY-MM-DD. */
export function weekStartOf(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7))
}

// ---- Hours ----------------------------------------------------------------

const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

/** The place's hours on `date`: the override for that date if it has one, else that weekday's weekly hours. Null when closed or not listed. */
export function dayHours(hours: WeeklyHours | null, date: string, override: HoursOverride | null): DayHours | null {
  const day = (override && overrideDayHours(override)) ?? hours?.[WEEKDAY_KEYS[weekdayOf(date)]!] ?? null
  return day && !day.closed ? day : null
}

/** The nth (1-based) weekday `w` of month `m` in year `y`, as YYYY-MM-DD. */
function nthWeekday(y: number, m: number, w: number, n: number): string {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const day = 1 + ((w - first + 7) % 7) + (n - 1) * 7
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** The last weekday `w` of month `m` in year `y`. */
function lastWeekday(y: number, m: number, w: number): string {
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const last = new Date(Date.UTC(y, m - 1, lastDay)).getUTCDay()
  const day = lastDay - ((last - w + 7) % 7)
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * True on a date when many places change their hours: Dec 24, 25 and 31,
 * Jan 1, and the US federal holidays on their calendar dates. Only ever used
 * for the "Hours May Differ" line; never shown as a holiday or named.
 */
export function hoursMayDiffer(date: string): boolean {
  if (!isDateKey(date)) return false
  const y = Number(date.slice(0, 4))
  const md = date.slice(5)
  if (['12-24', '12-25', '12-31', '01-01', '06-19', '07-04', '11-11'].includes(md)) return true
  return [
    nthWeekday(y, 1, 1, 3), // third Monday in January
    nthWeekday(y, 2, 1, 3), // third Monday in February
    lastWeekday(y, 5, 1), // last Monday in May
    nthWeekday(y, 9, 1, 1), // first Monday in September
    nthWeekday(y, 10, 1, 2), // second Monday in October
    nthWeekday(y, 11, 4, 4), // fourth Thursday in November
  ].includes(date)
}

/** "Hours May Differ Dec 25 · Check Before You Go". */
export function mayDifferLine(date: string): string {
  return `Hours May Differ ${shortDate(date)} · Check Before You Go`
}

/** "10 AM", "7:30 PM". */
function shortTime(t: string): string {
  return formatTime(t).replace(':00 ', ' ')
}

/** The line a place with no hours listed shows in place of its hours. */
export const CHECK_HOURS = 'Hours Not Listed · Check Before You Go'

/** "Open 10 AM to 4 PM"; the same open and close reads "Open All Day". */
export function hoursLabel(day: DayHours): string {
  return day.open === day.close ? 'Open All Day' : `Open ${shortTime(day.open)} to ${shortTime(day.close)}`
}

/** What the reminder line says. 'none' when alerts are off sitewide. */
export type ReminderState = 'on' | 'off' | 'none'

/**
 * The card's heading for a date chip: "Today, Dec 20", "Tomorrow, Dec 21",
 * "This Saturday, Dec 26" (or "Next Saturday, Jan 2" when it's past this
 * week's), else "Tuesday, Dec 29".
 */
export function chipHeading(date: string, today: string): string {
  const ahead = daysBetween(today, date)
  const short = shortDate(date)
  if (ahead === 0) return `Today, ${short}`
  if (ahead === 1) return `Tomorrow, ${short}`
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(at(date))
  if (ahead <= 6) return `This ${weekday}, ${short}`
  if (ahead <= 13) return `Next ${weekday}, ${short}`
  return longLabel(date)
}

/** The chip a new card starts on: the weekend chip (This Saturday) when there is one, else Today. */
export function startChip(chips: readonly string[]): string {
  return chips.find((d) => weekdayOf(d) === 6) ?? chips[2] ?? chips[0]!
}
