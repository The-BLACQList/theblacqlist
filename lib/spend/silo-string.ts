import { CATEGORY_FAMILIES, GOLD, headingTo, type Point3, type SiloBusiness } from './silo-layout'
import {
  isChainLink,
  spotlightFor,
  stringCrowd,
  trailSpotlight,
  type Spotlight,
  type SpotlightLink,
} from './silo-spotlight'

/**
 * Ticket 497: one string, in floor order, and the way along it.
 *
 * A step only ever follows a line that exists, one business to the next, up or
 * down the floors and never sideways. Shoppers are one stop, as a group.
 */

/** The Shoppers stop. They are only ever a group, so they have one id. */
export const CROWD = 'shoppers'

export interface StringModel {
  kind: 'pick' | 'trail'
  /** The business the string was picked from. */
  pickId: string
  spot: Spotlight
  /** Businesses whose Shoppers line is on the string. */
  crowd: ReadonlySet<string>
  /** Each floor's businesses on the string, in order around the tower. */
  floors: ReadonlyMap<number, readonly string[]>
  /** What a business connects to on the floors above it. */
  ups: (id: string) => readonly string[]
  /** What a business connects to on the floors below it. */
  downs: (id: string) => readonly string[]
  color: string
  /** How many businesses are on it. */
  size: number
}

type StringBusiness = Pick<SiloBusiness, 'id' | 'floorIndex' | 'familyIndex' | 'linked'>

export function buildString(
  pickId: string,
  businesses: readonly StringBusiness[],
  supply: readonly SpotlightLink[],
  placed: ReadonlyMap<string, Point3>,
  trail: readonly string[] | null
): StringModel | null {
  const at = new Map(businesses.map((b) => [b.id, b]))
  const pick = at.get(pickId)
  if (!pick) return null
  const spot = trail ? trailSpotlight(trail) : spotlightFor(pickId, supply)
  if (!spot) return null

  const floorOf = (id: string) => at.get(id)?.floorIndex ?? 0
  const heading = (id: string) => {
    const p = placed.get(id)
    return p ? headingTo(p) : 0
  }
  const around = (a: string, b: string) => heading(a) - heading(b) || a.localeCompare(b)

  const floors = new Map<number, string[]>()
  for (const id of spot.ids) {
    if (!at.has(id) || !placed.has(id)) continue
    const on = floors.get(floorOf(id))
    if (on) on.push(id)
    else floors.set(floorOf(id), [id])
  }
  for (const ids of floors.values()) ids.sort(around)

  const above = new Map<string, string[]>()
  const below = new Map<string, string[]>()
  const push = (m: Map<string, string[]>, k: string, v: string) => {
    const list = m.get(k)
    if (!list) m.set(k, [v])
    else if (!list.includes(v)) list.push(v)
  }
  if (trail) {
    trail.forEach((id, i) => {
      if (i === 0) return
      push(above, id, trail[i - 1]!)
      push(below, trail[i - 1]!, id)
    })
  } else {
    for (const l of supply) {
      if (!isChainLink(l, spot) || floorOf(l.to) <= floorOf(l.from)) continue
      push(above, l.to, l.from)
      push(below, l.from, l.to)
    }
    for (const list of [...above.values(), ...below.values()]) list.sort(around)
  }

  const first = trail?.[0]
  const crowd: ReadonlySet<string> = trail
    ? new Set(first && at.get(first)?.linked ? [first] : [])
    : stringCrowd(spot, pickId, businesses)
  // Down from Shoppers goes to the top of the string, not past it to a pick further down.
  const tops = [...crowd].filter((id) => !above.has(id))
  below.set(CROWD, (tops.length > 0 ? tops : [...crowd]).sort(around))

  const none: readonly string[] = []
  const toCrowd: readonly string[] = [CROWD]
  return {
    kind: trail ? 'trail' : 'pick',
    pickId,
    spot,
    crowd,
    floors,
    ups: (id) => above.get(id) ?? (crowd.has(id) ? toCrowd : none),
    downs: (id) => below.get(id) ?? none,
    // A dollar's trail is drawn in gold, so its marks are gold too.
    color: trail ? GOLD : (CATEGORY_FAMILIES[pick.familyIndex]?.color ?? GOLD),
    size: [...floors.values()].reduce((n, ids) => n + ids.length, 0),
  }
}

/** The way the reader came, so going back up returns to the same business. */
export interface StringMemo {
  readonly up: ReadonlyMap<string, string>
  readonly down: ReadonlyMap<string, string>
}

export const newMemo = (): StringMemo => ({ up: new Map(), down: new Map() })

export type StepDir = 'up' | 'down' | 'side'

/** Remember one step. A side step keeps the stop above, when both share it. */
export function stepMemo(
  s: StringModel,
  m: StringMemo,
  from: string,
  id: string,
  dir: StepDir
): StringMemo {
  const up = new Map(m.up)
  const down = new Map(m.down)
  if (dir === 'down') {
    up.set(id, from)
    down.set(from, id)
  } else if (dir === 'up') {
    down.set(id, from)
    up.set(from, id)
  } else {
    const u = upFrom(s, m, from)
    if (u && s.ups(id).includes(u)) {
      up.set(id, u)
      down.set(u, id)
    }
  }
  return { up, down }
}

/** Remember a whole way through, so riding keeps to it. */
export function pathMemo(m: StringMemo, path: readonly string[]): StringMemo {
  const up = new Map(m.up)
  const down = new Map(m.down)
  path.forEach((id, i) => {
    if (i === 0) return
    up.set(id, path[i - 1]!)
    down.set(path[i - 1]!, id)
  })
  return { up, down }
}

export const upFrom = (s: StringModel, m: StringMemo, id: string): string | null =>
  id === CROWD ? null : (m.up.get(id) ?? s.ups(id)[0] ?? null)

export const downFrom = (s: StringModel, m: StringMemo, id: string): string | null =>
  m.down.get(id) ?? s.downs(id)[0] ?? null

/** One business per floor, top to bottom, through a stop. */
export function pathThrough(s: StringModel, m: StringMemo, id: string): string[] {
  const path = [id]
  for (let u = upFrom(s, m, id); u && !path.includes(u); u = upFrom(s, m, u)) path.unshift(u)
  for (let d = downFrom(s, m, id); d && !path.includes(d); d = downFrom(s, m, d)) path.push(d)
  return path
}
