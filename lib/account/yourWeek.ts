// =============================================================================
// Ticket 381 (My Account H4): This Week Near You, the pure part.
//
// One weekly builder for the account page now and the Thursday Weekly Edit
// later (H7), so the page and the email tell the same story. The reads live in
// yourWeekData.ts; everything here is pure, so the tests pin any week in any
// time zone.
//
// The ladder, first rung with something wins the lead card:
//   1. events in the member's city this week
//   2. live posts and deals in the city
//   3. businesses new in the city in the last 14 days
//   4. last week's Featured, nationwide
// Interests and saves change the order inside a rung; they never hide
// anything. One Business to Know is fixed per member for the week (seeded by
// member and ISO week) and is never one they already saved.
// =============================================================================

import { localClock } from '@/lib/notify/clock'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'

export const WEEK_CARDS = 3
export const NEW_BUSINESS_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

export type WeekCardKind = 'event' | 'post' | 'deal' | 'new' | 'featured' | 'pick'

export const WEEK_CARD_LABEL: Record<WeekCardKind, string> = {
  event: 'This Week',
  post: 'Happening Now',
  deal: 'Deal',
  new: 'New Here',
  featured: 'Featured Last Week',
  pick: 'One Business to Know',
}

export interface WeekCard {
  /** kind:id, unique on the page. */
  key: string
  kind: WeekCardKind
  title: string
  /** The business, or the event's day and time. */
  byline: string | null
  href: string
  imageSrc: string | null
  listingId: string
  listingName: string
  categoryId: string | null
  categoryName: string | null
  /** Sort time inside a rung: an event's start, a post's or deal's end, a business's first day. */
  sortAt: number
}

export interface WeekWindow {
  from: string
  /** The start of next Monday, local. */
  until: string
  /** "Thu, Dec 17 to Sun, Dec 20" */
  label: string
  /** "2026-W51": the seed for the weekly pick, and the Weekly Edit's ref. */
  isoWeek: string
}

export type WeekRung = 'city' | 'new' | 'featured' | 'empty'

export interface YourWeek {
  city: { id: string; name: string; slug: string } | null
  hasPlace: boolean
  window: WeekWindow
  hero: WeekCard | null
  more: WeekCard[]
  rung: WeekRung
}

export interface WeekInput {
  userId: string
  city: YourWeek['city']
  hasPlace: boolean
  window: WeekWindow
  events: WeekCard[]
  posts: WeekCard[]
  deals: WeekCard[]
  fresh: WeekCard[]
  /** Last week's Featured, nationwide. city decides whether it counts as local. */
  featured: (WeekCard & { cityId: string | null })[]
  savedIds: ReadonlySet<string>
  interestCategoryIds: ReadonlySet<string>
}

// ─── Time ────────────────────────────────────────────────────────────────────

/** Milliseconds the zone is ahead of UTC at this instant. */
function offsetMs(at: Date, tz: string): number {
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

/** The UTC instant of local midnight on a local calendar date (y, m 1-based, d may overflow). */
export function localMidnight(y: number, m: number, d: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d)
  const first = guess - offsetMs(new Date(guess), tz)
  // Across a DST change the offset at midnight differs from the guess's.
  return new Date(guess - offsetMs(new Date(first), tz))
}

/** ISO 8601 week of a calendar date: "2027-W01". */
export function isoWeekOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const t = new Date(Date.UTC(y, m - 1, d))
  const dow = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - dow)
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((t.getTime() - yearStart) / DAY_MS + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

/** From now to the start of next Monday, in the member's zone (Eastern when unknown). */
export function weekWindow(now: Date, timezone: string | null | undefined): WeekWindow {
  const tz = cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
  const clock = localClock(now, tz)
  const [y, m, d] = clock.date.split('-').map(Number) as [number, number, number]
  // weekday: Sunday 0 … Saturday 6. Days until next Monday: Mon 7, Sun 1.
  const toMonday = clock.weekday === 0 ? 1 : 8 - clock.weekday
  const until = localMidnight(y, m, d + toMonday, tz)
  const day = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' })
  const lastDay = new Date(until.getTime() - 12 * 60 * 60 * 1000)
  const label = toMonday === 1 ? day.format(now) : `${day.format(now)} to ${day.format(lastDay)}`
  return { from: now.toISOString(), until: until.toISOString(), label, isoWeek: isoWeekOf(clock.date) }
}

/** "Sat, Dec 19, 7:00 PM" in the member's zone. */
export function eventWhen(startsAt: string, timezone: string | null | undefined): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: cleanTimezone(timezone) ?? FALLBACK_TIMEZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(startsAt))
}

// ─── The pick ────────────────────────────────────────────────────────────────

/** FNV-1a: a stable index for a seed, the same on every server. */
export function seededIndex(seed: string, n: number): number {
  if (n <= 0) return -1
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0) % n
}

/**
 * One Business to Know: local Featured or a new local business, else Featured
 * from anywhere. Never one they saved. Fixed for the member for the week.
 */
export function pickBusiness(input: WeekInput): WeekCard | null {
  const unsaved = (c: WeekCard) => !input.savedIds.has(c.listingId)
  const byId = new Map<string, WeekCard>()
  const local = input.city
    ? [...input.featured.filter((f) => f.cityId === input.city!.id), ...input.fresh].filter(unsaved)
    : []
  for (const c of local) if (!byId.has(c.listingId)) byId.set(c.listingId, c)
  if (byId.size === 0) for (const c of input.featured.filter(unsaved)) if (!byId.has(c.listingId)) byId.set(c.listingId, c)
  // Sorted by id so the pick does not move when the read order does.
  const pool = [...byId.values()].sort((a, b) => a.listingId.localeCompare(b.listingId))
  const chosen = pool[seededIndex(`${input.userId}:${input.window.isoWeek}`, pool.length)]
  return chosen ? { ...chosen, key: `pick:${chosen.listingId}`, kind: 'pick' } : null
}

// ─── Compose ─────────────────────────────────────────────────────────────────

/** Interests first, then saved places, then time. Nothing is dropped. */
export function rankRung(cards: readonly WeekCard[], input: Pick<WeekInput, 'savedIds' | 'interestCategoryIds'>): WeekCard[] {
  const boost = (c: WeekCard) =>
    (c.categoryId && input.interestCategoryIds.has(c.categoryId) ? 2 : 0) + (input.savedIds.has(c.listingId) ? 1 : 0)
  return [...cards].sort((a, b) => boost(b) - boost(a) || a.sortAt - b.sortAt)
}

export function composeWeek(input: WeekInput): YourWeek {
  const pick = pickBusiness(input)
  const rung = (cards: WeekCard[]) => rankRung(cards, input)
  const cityCards = input.city
    ? [...rung(input.events), ...rung([...input.posts, ...input.deals]), ...rung(input.fresh)]
    : []
  const ladder = cityCards.length > 0 ? cityCards : rung(input.featured)

  // One card per business, the pick's business kept for the pick.
  const seen = new Set<string>(pick ? [pick.listingId] : [])
  const cards: WeekCard[] = []
  for (const c of ladder) {
    if (seen.has(c.listingId)) continue
    seen.add(c.listingId)
    cards.push(c)
  }
  const room = WEEK_CARDS - (pick ? 1 : 0)
  const lead = cards.slice(0, room)
  const all = pick ? [...lead, pick] : lead

  const kinds = new Set(cityCards.map((c) => c.kind))
  const which: WeekRung =
    input.events.length + input.posts.length + input.deals.length > 0 && input.city
      ? 'city'
      : kinds.has('new')
        ? 'new'
        : all.length > 0
          ? 'featured'
          : 'empty'

  return {
    city: input.city,
    hasPlace: input.hasPlace,
    window: input.window,
    hero: all[0] ?? null,
    more: all.slice(1, WEEK_CARDS),
    rung: which,
  }
}

/** Cutoff for "new in the city". */
export function freshSince(now: Date): string {
  return new Date(now.getTime() - NEW_BUSINESS_DAYS * DAY_MS).toISOString()
}
