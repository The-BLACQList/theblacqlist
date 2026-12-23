// =============================================================================
// Ticket 385 (My Account round 2): Picked for You This Week, the pure part.
//
// Five places a week for a member: one cover (Your Pick This Week) and four
// more. Each one carries the reason it was picked, strongest first:
//   1. Because You Saved {X}      same category as a place they saved
//   2. Because You Looked at {X}  same category as a place they looked at
//   3. You Like {Interest}        an interest they picked
//   4. New in {City}              new in their home city in the last 14 days
//   5. Popular in {City}          most saved in their home city
//   6. Featured This Week         last week's Featured, nationwide
// The home city comes first (473): all five come from it, across every reason,
// and another city is used only when the home city has run out of places.
// Personal reasons lead, but at most three of the five are personal so the
// founder's "New in Atlanta" / "Popular" picks always show when there are
// any. A new member with nothing saved still gets five from the generic
// reasons. Never a place they saved, never one place twice. The picks are
// fixed for the member for a pick week, Thursday to Wednesday in their own
// time zone (386): "New Picks Every Thursday" on the page, the same morning
// the Weekly Edit goes out.
// The reads are picksData.ts; everything here is pure.
// =============================================================================

import { seededIndex, weekWindow } from '@/lib/account/yourWeek'
import type { ResolvedImage } from '@/types'

export const PICKS = 5
/** At most this many of the five carry a personal reason. */
export const PERSONAL_MAX = 3
/** At most this many from any one reason, before the top-up. */
export const PER_REASON = 2
/** Saved and viewed places that anchor a "Because You…" reason. */
export const ANCHORS = 3
/** Tune Your Picks shows until a member has this many interests (387; founder, 16 Dec workshop). */
export const TUNE_UNTIL = 3

export type PickReasonKind = 'saved' | 'viewed' | 'interest' | 'new' | 'popular' | 'featured'

const PERSONAL: ReadonlySet<PickReasonKind> = new Set(['saved', 'viewed', 'interest'])

export interface PickPlace {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  /** The business's logo (claimed pages only), for a card with no photo (474). */
  logo?: ResolvedImage | null
  categoryId: string | null
  categoryName: string | null
  /** The city's name, for the card's second line. */
  cityName: string | null
  cityId: string | null
  /** "DC", so a place out of town can say which Washington it is in (473). */
  stateCode?: string | null
}

export interface Pick extends PickPlace {
  reasonKind: PickReasonKind
  /** "Because You Saved Shea Studio", "New in Atlanta". */
  reason: string
  /** In another city than the member's home city (473). */
  away?: boolean
}

export interface PicksResult {
  cover: Pick | null
  more: Pick[]
}

/** A place that anchors a reason: one they saved or looked at. */
export interface PickAnchor {
  listingId: string
  name: string
  categoryId: string | null
}

export interface PickInterest {
  label: string
  categoryIds: ReadonlySet<string>
}

export interface PicksInput {
  userId: string
  /** The pick week, from pickWeekOf: "2026-W51". */
  isoWeek: string
  city: { id: string; name: string } | null
  savedIds: ReadonlySet<string>
  /** Newest first. Only the first ANCHORS count. */
  saved: PickAnchor[]
  /** Newest first, not saved. Only the first ANCHORS count. */
  viewed: PickAnchor[]
  interests: PickInterest[]
  /** Places in the anchors' and interests' categories, most saved first, any city. */
  byCategory: PickPlace[]
  /** New in the home city. */
  fresh: PickPlace[]
  /** Most saved, any city. */
  popular: PickPlace[]
  /** Last week's Featured. */
  featured: PickPlace[]
}

/** The reason words. Title Case; the place and city names come as written. */
export function reasonText(kind: PickReasonKind, subject: string | null): string {
  switch (kind) {
    case 'saved':
      return `Because You Saved ${subject}`
    case 'viewed':
      return `Because You Looked at ${subject}`
    case 'interest':
      return `You Like ${subject}`
    case 'new':
      return subject ? `New in ${subject}` : 'New on The BLACQList'
    case 'popular':
      return subject ? `Popular in ${subject}` : 'Popular on The BLACQList'
    case 'featured':
      return 'Featured This Week'
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * The pick week's key (386): the ISO week of three days ago, local, so it turns
 * over at midnight between Wednesday and Thursday in the member's zone.
 */
export function pickWeekOf(now: Date, timezone: string | null | undefined): string {
  return weekWindow(new Date(now.getTime() - 3 * DAY_MS), timezone).isoWeek
}

/** A stable order for the week: sorted by id, then a seeded shuffle. */
export function weekOrder<T extends { listingId: string }>(items: readonly T[], seed: string): T[] {
  const out = [...items].sort((a, b) => a.listingId.localeCompare(b.listingId))
  for (let i = out.length - 1; i > 0; i--) {
    const j = seededIndex(`${seed}:${i}`, i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

function unique<T extends { listingId: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>()
  return items.filter((i) => (seen.has(i.listingId) ? false : (seen.add(i.listingId), true)))
}

interface Tier {
  kind: PickReasonKind
  /** Candidates, each with its own reason (an anchor's name differs per row). */
  rows: Pick[]
}

function tiers(input: PicksInput): Tier[] {
  const city = input.city?.name ?? null
  const seed = `${input.userId}:${input.isoWeek}`
  const isAway = (p: PickPlace) => input.city !== null && p.cityId !== input.city.id
  const as = (p: PickPlace, kind: PickReasonKind, subject: string | null): Pick => ({
    ...p,
    reasonKind: kind,
    reason: reasonText(kind, subject),
    away: isAway(p),
  })
  const anchored = (kind: 'saved' | 'viewed', anchors: PickAnchor[]): Pick[] => {
    // One round per anchor, newest first, so each anchor gets its turn.
    const lists = anchors
      .filter((a) => a.categoryId)
      .slice(0, ANCHORS)
      .map((a) =>
        weekOrder(
          input.byCategory.filter((p) => p.categoryId === a.categoryId && p.listingId !== a.listingId),
          `${seed}:${kind}:${a.listingId}`
        ).map((p) => as(p, kind, a.name))
      )
    const out: Pick[] = []
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i]!)
    return out
  }
  const interestRows = (): Pick[] => {
    const lists = input.interests.map((t) =>
      weekOrder(
        input.byCategory.filter((p) => p.categoryId && t.categoryIds.has(p.categoryId)),
        `${seed}:interest:${t.label}`
      ).map((p) => as(p, 'interest', t.label))
    )
    const out: Pick[] = []
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i]!)
    return out
  }
  return [
    { kind: 'saved', rows: anchored('saved', input.saved) },
    { kind: 'viewed', rows: anchored('viewed', input.viewed) },
    { kind: 'interest', rows: interestRows() },
    { kind: 'new', rows: weekOrder(input.fresh, `${seed}:new`).map((p) => as(p, 'new', city)) },
    // Popular keeps the most-saved few, then turns them weekly.
    { kind: 'popular', rows: weekOrder(unique(input.popular).slice(0, 12), `${seed}:popular`).map((p) => as(p, 'popular', isAway(p) ? null : city)) },
    { kind: 'featured', rows: weekOrder(input.featured, `${seed}:featured`).map((p) => as(p, 'featured', null)) },
  ]
}

/** The same input with only the places `keep` lets through. */
function scoped(input: PicksInput, keep: (p: PickPlace) => boolean): PicksInput {
  return {
    ...input,
    byCategory: input.byCategory.filter(keep),
    fresh: input.fresh.filter(keep),
    popular: input.popular.filter(keep),
    featured: input.featured.filter(keep),
  }
}

/** Picked for You This Week. Pure; the same input gives the same picks. */
export function composePicks(input: PicksInput): PicksResult {
  const used = new Set<string>(input.savedIds)
  const chosen: Pick[] = []
  const take = (p: Pick) => {
    used.add(p.listingId)
    chosen.push(p)
  }

  let personal = 0
  const fill = (all: Tier[]) => {
    // First pass: the strongest reasons first, a few from each.
    for (const t of all) {
      let fromTier = 0
      for (const p of t.rows) {
        if (chosen.length >= PICKS || fromTier >= PER_REASON) break
        if (PERSONAL.has(t.kind) && personal >= PERSONAL_MAX) break
        if (used.has(p.listingId)) continue
        take(p)
        fromTier++
        if (PERSONAL.has(t.kind)) personal++
      }
    }
    // Top-up: anything left, strongest reason first, so five whenever there are five.
    for (const t of all) {
      for (const p of t.rows) {
        if (chosen.length >= PICKS) break
        if (!used.has(p.listingId)) take(p)
      }
    }
  }

  // 473: the home city fills all five if it can. Only what it leaves open goes
  // to other cities. Split before the weekly shuffle, which keeps no order.
  const home = input.city?.id
  if (home) {
    fill(tiers(scoped(input, (p) => p.cityId === home)))
    if (chosen.length < PICKS) fill(tiers(scoped(input, (p) => p.cityId !== home)))
  } else {
    fill(tiers(input))
  }

  const [cover = null, ...more] = chosen
  return { cover, more }
}
