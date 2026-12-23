// =============================================================================
// Ticket 389 (My Account round 2): Pick Up Where You Left Off and Because You
// Looked at {X}, the pure part.
//
// Pick Up: the places they looked at in the last 14 days, newest first, not
// saved (saved ones are in Your Places) and not their own. Because: places in
// the same category as the newest of those, home city first, never one they
// looked at, saved, own or already have as a pick this week. Fewer than two,
// no row.
// =============================================================================

import type { ResolvedImage } from '@/types'

export const LOOKED_ROW = 6
export const BECAUSE_MIN = 2

export interface LookedPlace {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  /** The business's logo (claimed pages only), for a card with no photo (474). */
  logo?: ResolvedImage | null
  categoryId: string | null
  categoryName: string | null
  cityId: string | null
  cityName: string | null
  ownerUserId: string | null
}

export interface LookedAt {
  viewed: LookedPlace[]
  because: { anchor: string; places: LookedPlace[] } | null
}

/** `viewedIds` newest first, as read; `places` the listings for them, any order. */
export function composeViewed(
  viewedIds: readonly string[],
  places: readonly LookedPlace[],
  opts: { userId: string; savedIds: ReadonlySet<string> }
): LookedPlace[] {
  const byId = new Map(places.map((p) => [p.listingId, p]))
  const out: LookedPlace[] = []
  for (const id of new Set(viewedIds)) {
    const p = byId.get(id)
    if (!p || opts.savedIds.has(id) || p.ownerUserId === opts.userId) continue
    out.push(p)
    if (out.length === LOOKED_ROW) break
  }
  return out
}

/** `similar` best first (most saved); home city leads. */
export function composeBecause(
  anchor: LookedPlace | undefined,
  similar: readonly LookedPlace[],
  opts: { userId: string; homeCityId: string | null; exclude: ReadonlySet<string> }
): LookedAt['because'] {
  if (!anchor?.categoryId) return null
  const fit = similar.filter(
    (p) => p.listingId !== anchor.listingId && !opts.exclude.has(p.listingId) && p.ownerUserId !== opts.userId
  )
  const near = opts.homeCityId ? fit.filter((p) => p.cityId === opts.homeCityId) : []
  const rest = fit.filter((p) => !near.includes(p))
  const places = [...near, ...rest].slice(0, LOOKED_ROW)
  return places.length >= BECAUSE_MIN ? { anchor: anchor.name, places } : null
}
