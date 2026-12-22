import type { PeriodChange } from '@/lib/analytics/advanced'
import type { DailyRow } from '@/lib/analytics/periods'

/**
 * Ticket 424 (Signed-In Refresh): the numbers behind the new Insights page.
 * Pure, so the weekday average and the delta words are unit tested
 * (tests/signed-in-insights-424.test.ts).
 */

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export type Weekday = (typeof WEEKDAYS)[number]

const DAY_MS = 24 * 60 * 60 * 1000

function utcDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

function key(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/**
 * One row per calendar day from `from` to `to`, inclusive. The nightly rollup
 * writes no row for a day with no events, so a missing day is a real zero and
 * the chart and the weekday average must both count it.
 */
export function padDaily(rows: readonly DailyRow[], from: string, to: string): DailyRow[] {
  const byDay = new Map(rows.map((r) => [r.snapshot_date, r]))
  const out: DailyRow[] = []
  for (let t = utcDay(from).getTime(); t <= utcDay(to).getTime(); t += DAY_MS) {
    const day = key(new Date(t))
    out.push(byDay.get(day) ?? { snapshot_date: day, page_views: 0, cta_clicks: 0, saves: 0, shares: 0 })
  }
  return out
}

/** The 30 finished days before today, as the busiest-day card reads them. */
export function lastThirtyDays(now: Date): { from: string; to: string } {
  const today = utcDay(key(now)).getTime()
  return { from: key(new Date(today - 30 * DAY_MS)), to: key(new Date(today - DAY_MS)) }
}

export interface BusiestDay {
  day: Weekday
  /** The day before, when a post should go up. */
  dayBefore: Weekday
  /** Average page views on that weekday, rounded. */
  avg: number
  /** Average page views on every other day, rounded. */
  rest: number
}

/** Too few views to name a day: under one a day on average over the 30. */
export const BUSIEST_MIN_VIEWS = 30

/**
 * The busiest-day card (DR-003, DR-008): which weekday averaged the most page
 * views over the 30 days, and what every other day averaged. Counts and a
 * period only. Null when there is too little to say, or when the busiest day
 * does not clearly lead (its rounded average is no higher than the rest), so
 * the card never names a day by chance.
 */
export function busiestWeekday(days: readonly DailyRow[]): BusiestDay | null {
  const total = days.reduce((n, d) => n + d.page_views, 0)
  if (total < BUSIEST_MIN_VIEWS) return null
  const sums = Array<number>(7).fill(0)
  const counts = Array<number>(7).fill(0)
  for (const d of days) {
    const w = utcDay(d.snapshot_date).getUTCDay()
    sums[w] = sums[w]! + d.page_views
    counts[w] = counts[w]! + 1
  }
  let best = -1
  let bestAvg = -1
  for (let w = 0; w < 7; w++) {
    if (!counts[w]) continue
    const avg = sums[w]! / counts[w]!
    if (avg > bestAvg) {
      best = w
      bestAvg = avg
    }
  }
  const restDays = days.length - counts[best]!
  if (best < 0 || restDays === 0) return null
  const avg = Math.round(bestAvg)
  const rest = Math.round((total - sums[best]!) / restDays)
  if (avg <= rest) return null
  return { day: WEEKDAYS[best]!, dayBefore: WEEKDAYS[(best + 6) % 7]!, avg, rest }
}

/**
 * A tile's change in ink with an arrow (rule 9), short (U20): "12% More",
 * "12% Fewer", "About the Same". The label is the full sentence for screen
 * readers.
 */
export function deltaWords(
  change: PeriodChange | null,
  days: number
): { dir: 'up' | 'down' | 'same'; text: string; label: string } | null {
  if (!change) return null
  const span = days === 365 ? '12 months' : `${days} days`
  if (change.direction === 'same') {
    return { dir: 'same', text: 'About the Same', label: `About the same as the ${span} before` }
  }
  const up = change.direction === 'up'
  return {
    dir: change.direction,
    text: `${change.percent}% ${up ? 'More' : 'Fewer'}`,
    label: `${change.percent}% ${up ? 'more' : 'fewer'} than the ${span} before`,
  }
}

/** "Saturday, Nov 21": the hidden table names the weekday (rule 22). */
export function dayTitle(date: string): string {
  return utcDay(date).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/** "Nov 21": an axis label. */
export function dayShort(date: string): string {
  return utcDay(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/** The first day Item Clicks were recorded. Earlier windows get a note. */
export const ITEM_CLICKS_SINCE = '2026-11-21'
