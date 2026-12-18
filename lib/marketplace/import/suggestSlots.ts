// =============================================================================
// Which imported photos look like the real item (import auto-fill, 2026-12-18)
// =============================================================================
// Pure, so it is tested without a store or a database. The import stores
// every photo of a physical product as Styled and marks these; the owner
// ticks them in the editor before they become Main or Real (ticket 355).
//
//   * Main: the first photo, unless its alt text says it is a lifestyle,
//     model, size chart or graphic shot. Then the first one that isn't.
//   * Real: up to 2 more. Photos the store links to a variant first, then
//     photos on a plain background.
//   * A photo the AI check tags is never suggested.
// =============================================================================

export type SuggestedSlot = 'main' | 'real'

export type SlotCandidate = {
  alt: string | null
  /** The store links this photo to a variant. */
  linked: boolean
  /** isPlainBackground said yes. */
  plain: boolean
  /** The AI check tagged it (edited or generated). */
  ai: boolean
}

export const SUGGESTED_REAL_MAX = 2

const NOT_THE_ITEM =
  /\b(lifestyle|model|models|modeled|modelled|wearing|worn|styled|size chart|sizing|size guide|measurements?|infographic|diagram|chart|banner|graphic|collage|mood ?board|flat ?lay|scene|in use)\b/i

/** True when the alt text says the photo is about something other than the item itself. */
export function altSaysNotTheItem(alt: string | null): boolean {
  return alt ? NOT_THE_ITEM.test(alt) : false
}

export function suggestSlots(photos: readonly SlotCandidate[]): Array<SuggestedSlot | null> {
  const out: Array<SuggestedSlot | null> = photos.map(() => null)
  const usable = (p: SlotCandidate) => !p.ai && !altSaysNotTheItem(p.alt)
  const main = photos.findIndex(usable)
  if (main === -1) return out
  out[main] = 'main'
  let real = 0
  const pick = (want: (p: SlotCandidate) => boolean) => {
    for (let i = 0; i < photos.length && real < SUGGESTED_REAL_MAX; i++) {
      if (out[i] || !usable(photos[i]!) || !want(photos[i]!)) continue
      out[i] = 'real'
      real++
    }
  }
  pick((p) => p.linked)
  pick((p) => p.plain)
  return out
}
