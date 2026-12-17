// =============================================================================
// Ticket 388 (My Account round 2): Your Places, Updated, the pure part.
//
// The member's saved places as one row, each with its newest news since their
// last visit (Since You Last Came items: a post, a deal or an event from that
// place). Places with news lead, newest news first; the rest follow newest
// save first. "New Near You" items are for places not saved, so they are not
// part of this row (the picks carry New in {City}). It replaces the separate
// Since You Last Came block and Recently Saved for members on the For You page.
// =============================================================================

import { SINCE_KIND_LABEL, type SinceItem, type SinceKind } from '@/lib/account/sinceLastCame'

/** Cards in the row. */
export const PLACES_ROW = 10

export interface SavedPlace {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  categoryName: string | null
  cityName: string | null
}

export interface PlaceNews {
  kind: Exclude<SinceKind, 'new'>
  /** "New Post" */
  label: string
  /** The post's headline, the deal's title or the event's name. */
  title: string
  href: string
  at: number
}

export interface YourPlace extends SavedPlace {
  news: PlaceNews | null
}

export interface YourPlaces {
  places: YourPlace[]
  /** Places with news: the greeting's "n Updates From Your Places" (389). */
  updated: number
  /** "Since Mon, Dec 14", or null when the window could not be read. */
  label: string | null
}

/**
 * `saved` newest save first; it may also hold places with news that were
 * saved longer ago. `items` from Since You Last Came.
 */
export function composeYourPlaces(saved: readonly SavedPlace[], items: readonly SinceItem[], label: string | null): YourPlaces {
  const newest = new Map<string, PlaceNews>()
  for (const i of items) {
    if (i.kind === 'new') continue
    const had = newest.get(i.listingId)
    if (had && had.at >= i.at) continue
    newest.set(i.listingId, { kind: i.kind, label: SINCE_KIND_LABEL[i.kind], title: i.title, href: i.href, at: i.at })
  }
  const seen = new Set<string>()
  const all: YourPlace[] = []
  for (const p of saved) {
    if (seen.has(p.listingId)) continue
    seen.add(p.listingId)
    all.push({ ...p, news: newest.get(p.listingId) ?? null })
  }
  const withNews = all.filter((p) => p.news).sort((a, b) => b.news!.at - a.news!.at)
  const rest = all.filter((p) => !p.news)
  return { places: [...withNews, ...rest].slice(0, PLACES_ROW), updated: withNews.length, label }
}
