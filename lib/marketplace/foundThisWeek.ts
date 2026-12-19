// Ticket 404 (round 8b "B, Mapped", founder 2026-12-18): Found This Week, the
// owner carousel under the list card on the Shop home.
//
// Which shops: selling shops with a banner, or with at least 3 reviewed
// product photos, so every card has a big real photo. The order turns over
// every Thursday on the US Eastern calendar: a stable shuffle keyed on the
// week, so the page shows the same shops all week and different ones the next.
// Up to 6; with fewer than 2 the carousel hides. No table of its own.
//
// Pure, so it is unit-tested; the reads are in shopHome.ts.

import { shortDate, zonedToday } from './shipsBy'

export const FOUND_MAX = 6
export const FOUND_MIN = 2
export const FOUND_MIN_PHOTOS = 3
export const FOUND_LINE_MAX = 110

const WEEK_MS = 7 * 86_400_000

export interface FoundShop {
  id: string
  slug: string
  name: string
  city: string | null
  /** The banner, else the shop's newest product photo. */
  photoUrl: string
  /** One line from About This Shop, else the page's tagline. */
  line: string | null
}

/**
 * The Shop week, counted in whole weeks since 1 Jan 1970. That day was a
 * Thursday, so each week starts on a Thursday, US Eastern.
 */
export function foundWeek(now: Date): number {
  return Math.floor(zonedToday(now).getTime() / WEEK_MS)
}

/** "Thu, Dec 17": the Thursday the week started. */
export function foundWeekStart(now: Date): string {
  return shortDate(new Date(foundWeek(now) * WEEK_MS))
}

/** FNV-1a, so the weekly order is the same on every server. */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

/** This week's shops: a stable order for the week, up to `max`. */
export function rotateShops<T extends { id: string }>(shops: readonly T[], week: number, max = FOUND_MAX): T[] {
  return [...shops]
    .sort((a, b) => hash(`${week}:${a.id}`) - hash(`${week}:${b.id}`) || a.id.localeCompare(b.id))
    .slice(0, max)
}

/** A shop can lead the Shop when it has a banner or enough real product photos. */
export function canBeFound(shop: { banner: boolean; photos: number }): boolean {
  return shop.banner || shop.photos >= FOUND_MIN_PHOTOS
}

/**
 * The card's line: the first sentence of About This Shop, else the tagline,
 * cut at a word under FOUND_LINE_MAX characters.
 */
export function foundLine(about: string | null | undefined, tagline: string | null | undefined): string | null {
  const text = (about ?? '').trim() || (tagline ?? '').trim()
  if (!text) return null
  const flat = text.replace(/\s+/g, ' ')
  const first = flat.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? flat
  if (first.length <= FOUND_LINE_MAX) return first
  const cut = first.slice(0, FOUND_LINE_MAX - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > 40 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`
}
