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
