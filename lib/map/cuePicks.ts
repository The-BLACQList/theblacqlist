import type { CueReply } from '@/lib/ai/assistant-limits'
import type { MapListing } from '@/lib/map/types'

/**
 * The businesses from Cue's answer that have a pin on the map (ticket 335),
 * in Cue's order. Cue's matches come first; the ones it found by meaning
 * (Related Businesses) are used only when there are no matches. A stopped or
 * fallback reply, or one without cards, gives none, and the map stays put.
 */
export function cueMapPicks(reply: CueReply, listings: readonly MapListing[]): MapListing[] {
  if (reply.kind !== 'reply' || reply.stopped || reply.cards.length === 0) return []
  const matched = reply.cards.filter((c) => !c.related)
  const cards = matched.length > 0 ? matched : reply.cards
  const byId = new Map(listings.map((l) => [l.id, l]))
  const picks: MapListing[] = []
  for (const card of cards) {
    const listing = byId.get(card.id)
    if (listing && !picks.includes(listing)) picks.push(listing)
  }
  return picks
}
