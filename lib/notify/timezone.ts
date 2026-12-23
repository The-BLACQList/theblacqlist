// Ticket 361: a member's time zone, taken from the browser on save. Only a
// real IANA zone in the shape notification_prefs accepts is kept.

const SHAPE = /^[A-Za-z]+(\/[A-Za-z0-9_+-]+){0,2}$/

/** Where nothing better is known (no browser zone, no home city). */
export const FALLBACK_TIMEZONE = 'America/New_York'

export function cleanTimezone(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const tz = value.trim()
  if (!tz || tz.length > 64 || !SHAPE.test(tz)) return null
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return null
  }
}

/** Milliseconds the zone is ahead of UTC at this instant. */
export function offsetMs(at: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'))
  return asUtc - Math.floor(at.getTime() / 1000) * 1000
}
