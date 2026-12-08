// Ticket 340: from one step to the next on the same page, the card stays, its
// words change, and the light travels to the next target while the page
// glides. No DOM here, so vitest can check every choice.

import type { Box } from '@/lib/site-tour/layout'
import { easeInOut } from '@/lib/site-tour/motion'
import type { SiteTourItem, SiteTourTarget } from '@/lib/site-tour/steps'

/** Cue's bar and answer place their own light; they never hand off. */
const OWN_LIGHT: ReadonlySet<string> = new Set(['cue', 'answer'])

/**
 * Whether a move from one item to the next can keep the card and the light up.
 * Both must be plain steps (or the end card) on the same page, both lit or both
 * not: the map and The Collective light themselves, and a chapter card
 * or another page always changes the whole screen.
 */
export function canHandOff(
  from: SiteTourItem | undefined,
  fromTarget: SiteTourTarget | null,
  to: SiteTourItem | undefined,
  toTarget: SiteTourTarget | null
): boolean {
  if (from?.kind !== 'step' || !to || to.kind === 'chapter') return false
  if (!fromTarget || !toTarget) return false
  if (OWN_LIGHT.has(from.step.key)) return false
  if (to.kind === 'step' && OWN_LIGHT.has(to.step.key)) return false
  if (fromTarget.fixed || toTarget.fixed) return false
  if (fromTarget.href !== toTarget.href) return false
  return fromTarget.selectors.length > 0 === toTarget.selectors.length > 0
}

/** `t` of the way from a to b. */
export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** A box `t` of the way from one to the other. */
export function mixBox(a: Box, b: Box, t: number): Box {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: mix(a.w, b.w, t), h: mix(a.h, b.h, t) }
}

/** The light on its way between two targets. `from` is in page coordinates. */
export interface LightTravel {
  from: Box
  r: number
  /**
   * The page's glide, when there is one: the light keeps step with the real
   * scroll, never a clock of its own, so it can't run ahead of the page.
   */
  scroll?: { from: number; to: number }
  /** With no glide: when the light set off; null while the words change. */
  start: number | null
  ms: number
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/** How far along the light is, eased, from 0 (last target) to 1 (this one). */
export function travelAt(travel: LightTravel, now: number, scrollY: number): number {
  if (travel.scroll && Math.abs(travel.scroll.to - travel.scroll.from) >= 2) {
    // The glide is already eased; the light rides it.
    return clamp01((scrollY - travel.scroll.from) / (travel.scroll.to - travel.scroll.from))
  }
  if (travel.start === null) return 0
  if (travel.ms <= 0) return 1
  return easeInOut(clamp01((now - travel.start) / travel.ms))
}
