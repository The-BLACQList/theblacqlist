/**
 * The search's results that have no pin (ticket 349). Discover counts
 * every match; the map can draw only the ones with a point. Most of the rest
 * are storefronts without a point yet or service-area businesses, not only
 * online shops (staging, 10 Dec), so the line says "Not on the Map".
 */
export interface OffMapCount {
  /** Matches the map draws. */
  onMap: number
  /** Matches with no pin: Discover's total less the ones on the map. */
  off: number
}

/** Null when every match is on the map, so the line never shows a zero. */
export function offMapCount(total: number, onMap: number): OffMapCount | null {
  const off = Math.max(0, total - onMap)
  return off > 0 ? { onMap, off } : null
}
