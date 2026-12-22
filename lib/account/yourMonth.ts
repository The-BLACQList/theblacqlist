// =============================================================================
// Ticket 413 (My Account round 3, G1): Your {Month}, the pure part.
//
// A private record of the month's weekly picks. Each week's pick (Your Pick
// This Week, 385) is one row with its pick date, the Thursday its week began.
// A pick they went to carries a flat Been There stamp with the day they
// tapped it; one they haven't shows "Been There?". Under the rows, one plain
// count ("1 pick tried this month."), never a bar, a percentage or an "of".
//
// The month closes quietly at 00:00 local on the 1st, and untried picks drop
// out. December closes at 00:00 on 2 Jan instead (R4), so 1 Jan still shows
// December and January's record opens on the 2nd. A close sends nothing.
//
// Cultural rules (proposed DR-015): no count line inside the quiet window
// (R3, quietWindow.ts); at most 5 rows a month, one stamp per row (R5).
// Nothing here sends or queues anything (R2); the reads are yourMonthData.ts.
// =============================================================================

import { pickWeekOf } from '@/lib/account/picks'
import { inQuietWindow } from '@/lib/account/quietWindow'
import { localMidnight } from '@/lib/account/yourWeek'
import { localClock } from '@/lib/notify/clock'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'

/** R5: never more rows than this in a month. */
export const MONTH_ROWS = 5

const DAY_MS = 24 * 60 * 60 * 1000
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

export interface RecordMonth {
  year: number
  /** 1 to 12. */
  month: number
  /** "December". */
  name: string
}

/** One stored pick (pick_visits), with its place. */
export interface PickVisit {
  listingId: string
  name: string
  href: string
  /** "2026-W51". */
  pickWeek: string
  pickedAt: string
  tappedAt: string | null
}

export interface MonthRow {
  key: string
  listingId: string
  name: string
  href: string
  pickWeek: string
  /** "Your Pick, Dec 3". */
  pickLine: string
  /** "Dec 12", the day they tapped Been There; null when untried. */
  stamp: string | null
}

export interface YourMonth {
  /** "Your December". */
  title: string
  rows: MonthRow[]
  /** "1 pick tried this month."; null with none tried and in the quiet window (R3). */
  countLine: string | null
}

const zoneOf = (tz: string | null | undefined) => cleanTimezone(tz) ?? FALLBACK_TIMEZONE
const ymd = (date: string) => date.split('-').map(Number) as [number, number, number]

/** The record a local calendar date belongs to. 1 Jan is still December's (R4). */
export function recordMonthOfDate(date: string): RecordMonth {
  const [y, m, d] = ymd(date)
  if (m === 1 && d === 1) return { year: y - 1, month: 12, name: MONTHS[11] }
  return { year: y, month: m, name: MONTHS[m - 1]! }
}

/** The record showing now, in the member's zone. */
export function recordMonthOf(now: Date, timezone: string | null | undefined): RecordMonth {
  return recordMonthOfDate(localClock(now, timezone).date)
}

/** When a month's record opens: 00:00 local on the 1st; January's on the 2nd (R4). */
export function recordOpensAt(year: number, month: number, timezone: string | null | undefined): Date {
  return localMidnight(year, month, month === 1 ? 2 : 1, zoneOf(timezone))
}

/** When a month's record closes: the next one opening. December's is 00:00 on 2 Jan. */
export function recordClosesAt(r: RecordMonth, timezone: string | null | undefined): Date {
  return r.month === 12 ? recordOpensAt(r.year + 1, 1, timezone) : recordOpensAt(r.year, r.month + 1, timezone)
}

/** A pick week's pick date, the Thursday it began: "2026-W51" is "2026-12-17". */
export function pickDateOf(pickWeek: string): string {
  const [y, w] = pickWeek.split('-W').map(Number) as [number, number]
  const jan4 = Date.UTC(y, 0, 4)
  const monday1 = jan4 - ((new Date(jan4).getUTCDay() || 7) - 1) * DAY_MS
  return new Date(monday1 + ((w - 1) * 7 + 3) * DAY_MS).toISOString().slice(0, 10)
}

/** "Dec 3": month first, no year, no weekday. */
export function monthDay(date: string): string {
  const [, m, d] = ymd(date)
  return `${MONTHS[m - 1]!.slice(0, 3)} ${d}`
}

/** A stamp's date: the local day the member tapped Been There. */
export function stampDate(tappedAt: string, timezone: string | null | undefined): string {
  return monthDay(localClock(new Date(tappedAt), timezone).date)
}

/**
 * G1 starts after the member's first Thursday: they joined before the current
 * pick week began, so they have had at least one week's pick.
 */
export function hasStarted(createdAt: string | null, now: Date, timezone: string | null | undefined): boolean {
  if (!createdAt) return false
  const [y, m, d] = ymd(pickDateOf(pickWeekOf(now, timezone)))
  return new Date(createdAt).getTime() < localMidnight(y, m, d, zoneOf(timezone)).getTime()
}

/** The plain count. No bar, no percentage, no "of". */
export function countLine(tried: number): string | null {
  if (tried <= 0) return null
  return `${tried} ${tried === 1 ? 'pick' : 'picks'} tried this month.`
}

const tried = (v: PickVisit) => v.tappedAt !== null

/** One row a week: a tried pick first (the latest tap), then this week's pick as shown, then the first shown. */
function oneAWeek(visits: PickVisit[], current: PickVisit | null): PickVisit[] {
  const isCurrent = (v: PickVisit) => !!current && v.pickWeek === current.pickWeek && v.listingId === current.listingId
  const better = (a: PickVisit, b: PickVisit) => {
    if (tried(a) !== tried(b)) return tried(a)
    if (tried(a)) return a.tappedAt! > b.tappedAt!
    if (isCurrent(a) !== isCurrent(b)) return isCurrent(a)
    return a.pickedAt < b.pickedAt
  }
  const byWeek = new Map<string, PickVisit>()
  for (const v of visits) {
    const had = byWeek.get(v.pickWeek)
    if (!had || better(v, had)) byWeek.set(v.pickWeek, v)
  }
  return [...byWeek.values()]
}

/**
 * Your {Month}. A tried pick sits in the month it was tapped; an untried one
 * in the month of its pick date, so at the close untried picks drop out.
 * `current` is this week's pick as the page shows it, kept or not yet.
 * Null when there is nothing to show.
 */
export function composeYourMonth({
  now,
  timezone,
  visits,
  current,
}: {
  now: Date
  timezone: string | null | undefined
  visits: PickVisit[]
  current: PickVisit | null
}): YourMonth | null {
  const month = recordMonthOf(now, timezone)
  const isThisMonth = (date: string) => {
    const r = recordMonthOfDate(date)
    return r.year === month.year && r.month === month.month
  }
  const all =
    current && !visits.some((v) => v.pickWeek === current.pickWeek && v.listingId === current.listingId)
      ? [...visits, current]
      : visits
  const inMonth = oneAWeek(all, current)
    .filter((v) => isThisMonth(v.tappedAt ? localClock(new Date(v.tappedAt), timezone).date : pickDateOf(v.pickWeek)))
    .sort((a, b) => a.pickWeek.localeCompare(b.pickWeek))
  if (inMonth.length === 0) return null

  // R5: at most five. An untried pick gives way first, the oldest first.
  const shown = [...inMonth]
  while (shown.length > MONTH_ROWS) {
    const i = shown.findIndex((v) => !tried(v))
    shown.splice(i === -1 ? 0 : i, 1)
  }

  return {
    title: `Your ${month.name}`,
    rows: shown.map((v) => ({
      key: `${v.pickWeek}:${v.listingId}`,
      listingId: v.listingId,
      name: v.name,
      href: v.href,
      pickWeek: v.pickWeek,
      pickLine: `Your Pick, ${monthDay(pickDateOf(v.pickWeek))}`,
      stamp: v.tappedAt ? stampDate(v.tappedAt, timezone) : null,
    })),
    countLine: inQuietWindow(now, timezone) ? null : countLine(inMonth.filter(tried).length),
  }
}
