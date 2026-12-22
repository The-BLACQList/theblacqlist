// =============================================================================
// Ticket 413 (My Account round 3, G1), cultural rule R1 (proposed DR-015): the
// quiet window. 26 Dec 00:00 to 1 Jan 23:59 in the member's own time, the
// days of Kwanzaa. Inside it, G1 shows no running total (R3) and nothing about
// it is sent or queued (R2).
//
// One shared helper, date-only: it compares the member's local calendar date,
// never an hour, so every zone gets the same seven days. The zone is
// notification_prefs.timezone through cleanTimezone, else FALLBACK_TIMEZONE
// (America/New_York), the same as every other account clock.
// =============================================================================

import { localClock } from '@/lib/notify/clock'

/** True for a local calendar date ("2026-12-26") inside the window. */
export function isQuietDate(date: string): boolean {
  const [, m, d] = date.split('-').map(Number) as [number, number, number]
  return (m === 12 && d >= 26) || (m === 1 && d === 1)
}

/** True when it is 26 Dec to 1 Jan where the member is. */
export function inQuietWindow(now: Date, timezone: string | null | undefined): boolean {
  return isQuietDate(localClock(now, timezone).date)
}
