/**
 * The How You Get It filter over the `location_type` CSV (ticket 322).
 *
 * The URL keeps the stored values (`?location_type=physical,hybrid`), so every
 * old link still works and the search needs no change. These helpers turn the
 * four shopper words into values and back. See HOW_YOU_GET_IT for the groups.
 *
 * `hybrid` is in two groups, which is the one subtle part: turning one of them
 * off must not take `hybrid` away from the other while it is still on.
 *
 * Pure and client-safe.
 */

import { HOW_YOU_GET_IT, type HowYouGetItId } from '@/lib/constants/listing'

type Group = (typeof HOW_YOU_GET_IT)[number]

function groupById(id: HowYouGetItId): Group | undefined {
  return HOW_YOU_GET_IT.find((g) => g.id === id)
}

/** The stored values behind some groups, in group order, without repeats. */
export function howYouGetItValues(ids: readonly HowYouGetItId[]): string[] {
  const out: string[] = []
  for (const g of HOW_YOU_GET_IT) {
    if (!ids.includes(g.id)) continue
    for (const v of g.values) if (!out.includes(v)) out.push(v)
  }
  return out
}

/** True when every value of the group is in the selection. */
export function isHowYouGetItOn(selected: readonly string[], id: HowYouGetItId): boolean {
  const g = groupById(id)
  return !!g && g.values.every((v) => selected.includes(v))
}

/** The groups that are fully on, in group order. */
export function activeHowYouGetIt(selected: readonly string[]): HowYouGetItId[] {
  return HOW_YOU_GET_IT.filter((g) => isHowYouGetItOn(selected, g.id)).map((g) => g.id)
}

/**
 * The selection after tapping a group. On: its values are added. Off: its
 * values go, except any another fully-on group still needs. Values from an old
 * link that belong to no full group are left alone.
 */
export function toggleHowYouGetIt(selected: readonly string[], id: HowYouGetItId): string[] {
  const g = groupById(id)
  if (!g) return [...selected]
  if (!isHowYouGetItOn(selected, id)) {
    const out = [...selected]
    for (const v of g.values) if (!out.includes(v)) out.push(v)
    return out
  }
  const keep = new Set(howYouGetItValues(activeHowYouGetIt(selected).filter((other) => other !== id)))
  return selected.filter((v) => keep.has(v) || !(g.values as readonly string[]).includes(v))
}

export interface HowYouGetItChip {
  label: string
  /** The stored values the chip's × takes away. */
  values: string[]
}

/**
 * One chip per fully-on group. A value left over from an old link (say
 * `?location_type=virtual` alone) gets a chip under the first group it
 * belongs to, so it can still be seen and removed. A value that is no group's
 * (a typo) keeps its raw spelling, matching the other chips.
 */
export function howYouGetItChips(selected: readonly string[]): HowYouGetItChip[] {
  const on = activeHowYouGetIt(selected)
  const chips: HowYouGetItChip[] = on.map((id) => {
    const g = groupById(id)!
    return { label: g.label, values: [...g.values] }
  })
  const covered = new Set(howYouGetItValues(on))
  for (const v of selected) {
    if (covered.has(v)) continue
    const g = HOW_YOU_GET_IT.find((group) => (group.values as readonly string[]).includes(v))
    chips.push({ label: g?.label ?? v, values: [v] })
  }
  return chips
}

/** The selection after a chip's ×: its values go unless another chip still holds them. */
export function removeHowYouGetItChip(selected: readonly string[], chip: HowYouGetItChip): string[] {
  const others = howYouGetItChips(selected).filter(
    (c) => c.label !== chip.label || c.values.join() !== chip.values.join()
  )
  const keep = new Set(others.flatMap((c) => c.values))
  return selected.filter((v) => keep.has(v) || !chip.values.includes(v))
}

/**
 * Products & Services (ticket 343): the home door's two groups, They Come to
 * You + Online & Shipped, as one button on the Discover bar. The door
 * (components/home/TheAvenues.tsx) and the button both read this, so they
 * cannot drift apart.
 */
export const PRODUCTS_SERVICES_GROUPS = [
  'come',
  'online',
] as const satisfies readonly HowYouGetItId[]

const PRODUCTS_SERVICES_VALUES = howYouGetItValues(PRODUCTS_SERVICES_GROUPS)

/**
 * True when the selection is exactly the door's: both groups on and nothing
 * else. With Visit Them on as well it is a different filter, so the button
 * reads off and How You Get It shows what is picked.
 */
export function isProductsServicesOn(selected: readonly string[]): boolean {
  return (
    selected.length === PRODUCTS_SERVICES_VALUES.length &&
    PRODUCTS_SERVICES_VALUES.every((v) => selected.includes(v))
  )
}

/** The selection after tapping Products & Services: the door's values, or nothing. */
export function toggleProductsServices(selected: readonly string[]): string[] {
  return isProductsServicesOn(selected) ? [] : [...PRODUCTS_SERVICES_VALUES]
}
