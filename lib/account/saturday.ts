// =============================================================================
// Ticket 414 (My Account round 3, G0): Plan Your Saturday, the date and hours
// helpers. The planner itself (Build My Day, times, travel) is
// saturdayPlanner.ts; the reads are saturdayData.ts.
//
// Saturday hours come from the weekly hours, with a holiday or one-off
// override for that date winning. Few owners list hours yet (founder 12-20),
// so a place with none says "Hours Not Listed · Check Before You Go".
//
// The Friday reminder (6 PM local, once) is opt-in and capped.
// =============================================================================

import { formatTime } from '@/lib/listings/openStatus'
import { overrideDayHours } from '@/lib/listings/hoursOverrides'
import { localClock } from '@/lib/notify/clock'
import type { DayHours, HoursOverride, WeeklyHours } from '@/types'

/** The Friday reminder goes from 6 PM local; two more hourly runs cover a missed one. The ref holds it to once. */
export const REMINDER_FROM = 18
export const REMINDER_UNTIL = 21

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

/** What the reminder line on the card says. 'none' when alerts are off sitewide, or it's Saturday already. */
export type ReminderState = 'on' | 'off' | 'none'
