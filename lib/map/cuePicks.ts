import type { CueReply } from '@/lib/ai/assistant-limits'
import type { MapListing } from '@/lib/map/types'
import { CUE_PICKS_MAX } from '@/lib/listings/cuePicksParam'

/**
 * The listing ids Cue's answer picks, in Cue's order: its matches, or the
 * ones it found by meaning (Related Businesses) when there are no matches.
 * None for a stopped or fallback reply. At most six, as Cue shows.
 */
export function cuePickIds(reply: CueReply): string[] {
  if (reply.kind !== 'reply' || reply.stopped || reply.cards.length === 0) return []
  const matched = reply.cards.filter((c) => !c.related)
  const cards = matched.length > 0 ? matched : reply.cards
  return [...new Set(cards.map((c) => c.id))].slice(0, CUE_PICKS_MAX)
}

/**
 * The businesses from Cue's answer that have a pin on the map (ticket 335),
 * in Cue's order. Cue's matches come first; the ones it found by meaning
 * (Related Businesses) are used only when there are no matches. A stopped or
 * fallback reply, or one without cards, gives none, and the map stays put.
 */
export function cueMapPicks(reply: CueReply, listings: readonly MapListing[]): MapListing[] {
  const byId = new Map(listings.map((l) => [l.id, l]))
  return cuePickIds(reply)
    .map((id) => byId.get(id))
    .filter((l): l is MapListing => !!l)
}
