import { cleanTimezone, FALLBACK_TIMEZONE, offsetMs } from '@/lib/notify/timezone'

// Ticket 454: an event happens on the clock where it is held. Its times are
// stored as exact moments (timestamptz) next to the time zone they were typed
// in, and always shown on that zone's clock, never the server's or the
// reader's. Pure, so the forms and the server share it.

/** The zones an owner can pick, east to west. */
export const EVENT_ZONES: readonly { value: string; label: string }[] = [
  { value: 'America/Puerto_Rico', label: 'Atlantic Time (Puerto Rico)' },
  { value: 'America/New_York', label: 'Eastern Time' },
  { value: 'America/Chicago', label: 'Central Time' },
  { value: 'America/Denver', label: 'Mountain Time' },
  { value: 'America/Phoenix', label: 'Arizona Time' },
  { value: 'America/Los_Angeles', label: 'Pacific Time' },
  { value: 'America/Anchorage', label: 'Alaska Time' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time' },
]

/** Each state's main zone. Where a state has two, the one most people live in. */
const STATES_BY_ZONE: Record<string, string> = {
  'America/Puerto_Rico': 'PR VI',
  'America/New_York': 'CT DC DE FL GA IN KY MA MD ME MI NC NH NJ NY OH PA RI SC VA VT WV',
  'America/Chicago': 'AL AR IA IL KS LA MN MO MS ND NE OK SD TN TX WI',
  'America/Denver': 'CO ID MT NM UT WY',
  'America/Phoenix': 'AZ',
  'America/Los_Angeles': 'CA NV OR WA',
  'America/Anchorage': 'AK',
  'Pacific/Honolulu': 'HI',
}
const ZONE_BY_STATE = new Map(
  Object.entries(STATES_BY_ZONE).flatMap(([zone, states]) => states.split(' ').map((s) => [s, zone] as const))
)

/** The zone for a two-letter state code, or null. */
export function zoneForState(state: string | null | undefined): string | null {
  return ZONE_BY_STATE.get((state ?? '').trim().toUpperCase()) ?? null
}

/** An event's own zone. Eastern when none was saved, the same as messages use. */
export function eventZone(timezone: string | null | undefined): string {
  return cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
}

/** A browser's zone as one from the list (America/Detroit is Eastern Time), or null. */
export function listedZone(timezone: string | null | undefined): string | null {
  const tz = cleanTimezone(timezone)
  if (!tz) return null
  if (EVENT_ZONES.some((z) => z.value === tz)) return tz
  const dates = [new Date('2026-01-15T12:00:00Z'), new Date('2026-07-15T12:00:00Z')]
  return EVENT_ZONES.find((z) => dates.every((d) => offsetMs(d, z.value) === offsetMs(d, tz)))?.value ?? null
}

/**
 * What the Time Zone box says: the owner's own choice, else the zone of a State
 * they just typed, else what was saved, else this browser's.
 */
export function suggestedZone(input: {
  picked: string | null
  saved: string | null
  savedState: string | null
  state: string | null
  browser: string | null
}): string {
  if (input.picked) return input.picked
  const byState = zoneForState(input.state)
  const moved = byState !== null && byState !== zoneForState(input.savedState)
  if (input.saved && !moved) return input.saved
  return byState ?? listedZone(input.browser) ?? FALLBACK_TIMEZONE
}

/** The zone a submitted form means: its Time Zone box, else its state's, else Eastern. */
export function submittedZone(timezone: unknown, state: string | null): string {
  return cleanTimezone(timezone) ?? zoneForState(state) ?? FALLBACK_TIMEZONE
}

const WALL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/

/** A `datetime-local` value typed on a zone's clock, as the exact moment. Null when it isn't a real date and time. */
export function wallTimeToIso(value: string, timezone: string): string | null {
  const m = WALL.exec(value.trim())
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number) as [number, number, number, number, number]
  const wall = Date.UTC(y, mo - 1, d, h, mi)
  const check = new Date(wall)
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null
  // Across a clock change the offset at that time differs from the first guess's.
  const first = wall - offsetMs(new Date(wall), timezone)
  return new Date(wall - offsetMs(new Date(first), timezone)).toISOString()
}

/** A saved moment as a `datetime-local` value on a zone's clock. Empty with no usable time. */
export function isoToWallTime(iso: string | null | undefined, timezone: string): string {
  if (!iso) return ''
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  return new Date(at.getTime() + offsetMs(at, timezone)).toISOString().slice(0, 16)
}

/** YYYY-MM-DD on the event's own calendar. */
export function eventDateKey(iso: string, timezone: string | null | undefined): string {
  return isoToWallTime(iso, eventZone(timezone)).slice(0, 10)
}

/** An event's day, on its own clock. Empty with no usable time. */
export function formatEventDay(
  iso: string,
  timezone: string | null | undefined,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }
): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  return at.toLocaleDateString('en-US', { ...options, timeZone: eventZone(timezone) })
}

/** An event's time, on its own clock: "7:00 PM", or "7:00 PM EST" with the zone. */
export function formatEventTime(iso: string, timezone: string | null | undefined, withZone = false): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  return at.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: eventZone(timezone),
    ...(withZone ? { timeZoneName: 'short' as const } : {}),
  })
}
