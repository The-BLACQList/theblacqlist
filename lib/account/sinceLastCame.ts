// =============================================================================
// Ticket 382 (My Account H5): Since You Last Came, the pure part.
//
// What changed at the places a member saved since their last visit: new posts
// and deals, new events by organisers they saved, and at most two new
// businesses in their city that match their interests. Five rows at most, two
// per business, newest first. Hidden when nothing is new. There is no "more"
// link: it is a note, not a feed.
//
// The window (account_visits):
//   * no row: the last 7 days
//   * back within 30 minutes of the last visit: the same window, so a refresh
//     doesn't empty the block
//   * otherwise: since the last visit
//   * never more than 30 days
// The reads live in sinceLastCameData.ts.
// =============================================================================

export const SAME_VISIT_MS = 30 * 60 * 1000
export const FIRST_LOOK_DAYS = 7
export const MAX_LOOK_DAYS = 30
export const SINCE_MAX = 5
export const PER_BUSINESS = 2
export const NEW_PLACES_MAX = 2
const DAY_MS = 24 * 60 * 60 * 1000

export interface VisitRow {
  seen_at: string
  window_from: string
}

export interface VisitWindow {
  from: Date
  firstVisit: boolean
  /** What to write back for this visit. */
  next: VisitRow
}

export function visitWindow(row: VisitRow | null, now: Date): VisitWindow {
  const floor = now.getTime() - MAX_LOOK_DAYS * DAY_MS
  const seen = row ? Date.parse(row.seen_at) : NaN
  const kept = row ? Date.parse(row.window_from) : NaN
  let from: number
  if (!row || Number.isNaN(seen)) from = now.getTime() - FIRST_LOOK_DAYS * DAY_MS
  else if (now.getTime() - seen < SAME_VISIT_MS && !Number.isNaN(kept)) from = kept
  else from = seen
  from = Math.min(Math.max(from, floor), now.getTime())
  const fromDate = new Date(from)
  return {
    from: fromDate,
    firstVisit: !row,
    next: { seen_at: now.toISOString(), window_from: fromDate.toISOString() },
  }
}

export type SinceKind = 'post' | 'deal' | 'event' | 'new'

export const SINCE_KIND_LABEL: Record<SinceKind, string> = {
  post: 'New Post',
  deal: 'New Deal',
  event: 'New Event',
  new: 'New Near You',
}

export interface SinceItem {
  key: string
  kind: SinceKind
  title: string
  /** The business it is from. */
  byline: string
  href: string
  listingId: string
  /** When it appeared (ms): newest first. */
  at: number
}

export interface SinceLastCame {
  from: string
  firstVisit: boolean
  /** "Since Mon, Dec 14" or "This Past Week". */
  label: string
  items: SinceItem[]
}

/** Newest first; two per business; new places only to fill, two at most; five in all. */
export function composeSince(items: readonly SinceItem[]): SinceItem[] {
  const fromSaved = items.filter((i) => i.kind !== 'new').sort((a, b) => b.at - a.at)
  const fresh = items.filter((i) => i.kind === 'new').sort((a, b) => b.at - a.at)
  const perBusiness = new Map<string, number>()
  const seenKeys = new Set<string>()
  const out: SinceItem[] = []
  const take = (i: SinceItem) => {
    if (out.length >= SINCE_MAX || seenKeys.has(i.key)) return
    const n = perBusiness.get(i.listingId) ?? 0
    if (n >= PER_BUSINESS) return
    perBusiness.set(i.listingId, n + 1)
    seenKeys.add(i.key)
    out.push(i)
  }
  for (const i of fromSaved) take(i)
  let added = 0
  for (const i of fresh) {
    if (added >= NEW_PLACES_MAX) break
    const before = out.length
    take(i)
    if (out.length > before) added++
  }
  return out.sort((a, b) => b.at - a.at)
}

/** "Since Mon, Dec 14", or "This Past Week" on a first visit. */
export function sinceLabel(from: Date, firstVisit: boolean, timezone: string): string {
  if (firstVisit) return 'This Past Week'
  const day = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric' })
  return `Since ${day.format(from)}`
}
