// Track 3c (B "Ships by Fri" line, founder pick "mix of b and c", 2026-12-15):
// the latest day a seller item leaves the shop, from the shipping profile's
// processing days. We don't know carrier transit times, so the page promises
// when it ships, never when it arrives. Business days skip Saturday and
// Sunday, counted on the US Eastern calendar so every shopper sees the same
// date. Pure, so it is unit-tested.

export const SHIP_TIME_ZONE = 'America/New_York'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/** Today's calendar date in the given zone, as a UTC-midnight Date. */
export function zonedToday(now: Date, timeZone = SHIP_TIME_ZONE): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return new Date(Date.UTC(n('year'), n('month') - 1, n('day')))
}

const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6

/**
 * The ship-by date: `businessDays` working days after today. Zero means today,
 * or the next working day when today is a weekend.
 */
export function shipsByDate(now: Date, businessDays: number, timeZone = SHIP_TIME_ZONE): Date {
  const d = zonedToday(now, timeZone)
  while (isWeekend(d)) d.setUTCDate(d.getUTCDate() + 1)
  let left = Math.max(0, Math.floor(businessDays))
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1)
    if (!isWeekend(d)) left -= 1
  }
  return d
}

/** "Fri, Dec 18" */
export function shortDate(d: Date): string {
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** "Ships by Fri, Dec 18", from the longest processing time. */
export function shipsByLine(now: Date, processingDaysMax: number): string {
  return `Ships by ${shortDate(shipsByDate(now, processingDaysMax))}`
}
