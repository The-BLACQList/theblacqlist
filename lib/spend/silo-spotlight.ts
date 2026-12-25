/**
 * The Collective's spotlight (ticket 329): pick a business and its whole
 * supply chain lights while everything else dims.
 *
 * The chain runs both ways from the pick and never sideways: every business
 * that buys from it, and who buys from them, all the way up the floors; every
 * business it buys from, and who they buy from, all the way down. A seller's
 * other buyers are not part of the pick's chain, so they stay dim.
 *
 * Live has no business-to-business lines yet, so a Live pick is just the
 * business and its own shopper line. Plain data, no three.js, so it is tested
 * on its own (tests/collective-spotlight-329.test.ts).
 */

/** A business buying from a business: `from` buys, `to` sells. */
export interface SpotlightLink {
  from: string
  to: string
}

export interface Spotlight {
  /** The pick and every business on its chain. */
  ids: ReadonlySet<string>
  /** The pick and everyone buying from it, all the way up. */
  up: ReadonlySet<string>
  /** The pick and everyone it buys from, all the way down. */
  down: ReadonlySet<string>
}

function walk(start: string, next: ReadonlyMap<string, readonly string[]>): Set<string> {
  const seen = new Set<string>([start])
  const stack = [start]
  while (stack.length > 0) {
    const id = stack.pop()!
    for (const n of next.get(id) ?? []) {
      if (seen.has(n)) continue
      seen.add(n)
      stack.push(n)
    }
  }
  return seen
}

function push(map: Map<string, string[]>, key: string, value: string) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

/** Null when nothing is picked: no spotlight, everything at its resting look. */
export function spotlightFor(
  selectedId: string | null,
  supply: readonly SpotlightLink[] = []
): Spotlight | null {
  if (selectedId === null) return null
  const buyers = new Map<string, string[]>()
  const sellers = new Map<string, string[]>()
  for (const l of supply) {
    push(buyers, l.to, l.from)
    push(sellers, l.from, l.to)
  }
  const up = walk(selectedId, buyers)
  const down = walk(selectedId, sellers)
  return { ids: new Set([...up, ...down]), up, down }
}

/** A supply line on the pick's chain: both ends above it, or both below it. */
export function isChainLink(link: SpotlightLink, spot: Spotlight): boolean {
  return (
    (spot.up.has(link.from) && spot.up.has(link.to)) ||
    (spot.down.has(link.from) && spot.down.has(link.to))
  )
}

/** Follow a Dollar's stops as a spotlight. The trail draws its own line, so no supply line lights. */
export function trailSpotlight(ids: readonly string[]): Spotlight {
  return { ids: new Set(ids), up: new Set(), down: new Set() }
}

/**
 * Whose Shoppers line is part of the string: the pick's own, and the shops at
 * the top of it. A grower's own shoppers are not on a string that reached the
 * grower through a shop.
 */
export function stringCrowd(
  spot: Spotlight,
  pickId: string | null,
  businesses: readonly { id: string; linked: boolean; floorIndex: number }[]
): ReadonlySet<string> {
  return new Set(
    businesses
      .filter((b) => b.linked && spot.ids.has(b.id) && (b.id === pickId || b.floorIndex === 1))
      .map((b) => b.id)
  )
}
