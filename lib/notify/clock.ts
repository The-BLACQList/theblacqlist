// Ticket 365: a member's local clock for the hourly notify cron. Pure, so the
// tests can pin any hour in any zone.

import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'

export interface LocalClock {
  /** 0 = Sunday, as shopping_lists.repeat_day. */
  weekday: number
  hour: number
  /** YYYY-MM-DD in the member's zone: the day part of a send ref. */
  date: string
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

export function localClock(now: Date, timezone: string | null | undefined): LocalClock {
  const zone = cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  )
  return {
    weekday: WEEKDAYS[parts.weekday ?? ''] ?? 0,
    hour: Number(parts.hour) % 24,
    date: `${parts.year}-${parts.month}-${parts.day}`,
  }
}

/** Alerts wait for the morning: 8:00 to 20:59 local. */
export const WAKING_FROM = 8
export const WAKING_UNTIL = 21
export const isWaking = (c: LocalClock) => c.hour >= WAKING_FROM && c.hour < WAKING_UNTIL

/**
 * The reorder reminder goes "that morning": from 7:00, with two more hourly
 * tries if a run is missed. The ref holds it to once a day.
 */
export const REORDER_FROM = 7
export const REORDER_UNTIL = 10
export const isReorderHour = (c: LocalClock) => c.hour >= REORDER_FROM && c.hour < REORDER_UNTIL
