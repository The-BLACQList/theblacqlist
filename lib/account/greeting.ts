// =============================================================================
// Ticket 389 (My Account round 2): the light greeting, the pure part.
//
// "Good Morning, Ana." in the member's own zone, the date under it, and up to
// three chips that jump to what is new for them. An active member (one with
// saves) sees what changed: updates from their places, the week's new picks,
// an event at a place they saved. A new member sees how to start: the picks,
// Tell Us What You Like, Save Your First Place.
// =============================================================================

import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'

export const GREETING_CHIPS = 3

const zone = (tz: string | null | undefined) => cleanTimezone(tz) ?? FALLBACK_TIMEZONE

/** The hour, 0–23, in the member's zone. */
function localHour(now: Date, tz: string | null | undefined): number {
  const h = new Intl.DateTimeFormat('en-US', { timeZone: zone(tz), hour: 'numeric', hourCycle: 'h23' }).format(now)
  return Number(h) % 24
}

/** Morning until noon, Afternoon until 5 PM, then Evening. */
export function partOfDay(now: Date, tz: string | null | undefined): 'Morning' | 'Afternoon' | 'Evening' {
  const h = localHour(now, tz)
  return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'
}

/** "Good Morning, Ana." or "Good Morning." */
export function greetingLine(name: string | null, now: Date, tz: string | null | undefined): string {
  const hello = `Good ${partOfDay(now, tz)}`
  return name ? `${hello}, ${name}.` : `${hello}.`
}

/** "Thursday, December 17" in the member's zone. */
export function greetingDate(now: Date, tz: string | null | undefined): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: zone(tz), weekday: 'long', month: 'long', day: 'numeric' }).format(now)
}

/** "Sat" for an event's start, in the member's zone. */
export function weekdayOf(at: number, tz: string | null | undefined): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: zone(tz), weekday: 'short' }).format(new Date(at))
}

/** "Sat, Dec 19" for an event's start, in the member's zone: the week row's date chip. */
export function dayOf(at: number, tz: string | null | undefined): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: zone(tz), weekday: 'short', month: 'short', day: 'numeric' }).format(
    new Date(at)
  )
}

export interface GreetingChip {
  key: 'updates' | 'picks' | 'event' | 'tune' | 'first-save'
  label: string
  href: string
}

export interface GreetingChipInput {
  /** Saved places with news since the last visit (388). */
  updated: number
  /** Picks this week: the cover and the cards (385). */
  picks: number
  /** How many places they saved. */
  saved: number
  /** How many interests they picked. */
  interests: number
  /** How many interests Tune asks for before it steps away. */
  tuneUntil: number
  /** The next event this week at a place they saved. */
  event: { title: string; weekday: string; href: string } | null
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Up to three chips, the strongest first. */
export function composeGreetingChips(input: GreetingChipInput): GreetingChip[] {
  const active = input.saved > 0
  const chips: GreetingChip[] = []
  if (input.updated > 0) {
    chips.push({ key: 'updates', label: `${plural(input.updated, 'Update', 'Updates')} From Your Places`, href: '#your-places' })
  }
  if (input.picks > 0) {
    chips.push({
      key: 'picks',
      label: active
        ? `${plural(input.picks, 'New Pick', 'New Picks')} This Week`
        : `${plural(input.picks, 'Pick', 'Picks')} for You This Week`,
      href: '#picks',
    })
  }
  if (input.event) {
    chips.push({ key: 'event', label: `${input.event.weekday}: ${input.event.title}`, href: input.event.href })
  }
  if (input.interests < input.tuneUntil) {
    chips.push({ key: 'tune', label: 'Tell Us What You Like', href: '#tune-picks' })
  }
  if (!active) {
    chips.push({ key: 'first-save', label: 'Save Your First Place', href: '#your-places' })
  }
  return chips.slice(0, GREETING_CHIPS)
}
