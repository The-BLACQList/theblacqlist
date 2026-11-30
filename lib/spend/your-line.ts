/**
 * See Your Line (ticket 298).
 *
 * After a shopper sends a receipt, or it's approved, the receipt pages link to
 * `/flow-map?you=<listing id>`. The Collective opens on Live, on that business,
 * and the shopper's own line draws in once: a bright head runs from the
 * Shoppers floor to the business, then settles into the resting line (dashed
 * while in review, solid gold once counted).
 *
 * Privacy is unchanged. Only the reader's own page knows which businesses are
 * theirs (`isYou`, `youPending`), so the draw-in only ever plays for them, and
 * the listing id in the link is a public listing. Shoppers stay one group: no
 * shopper is ever a dot (founder, 2026-11-30: "leave it out").
 *
 * Pure, so every rule here is tested in tests/your-line-298.test.ts.
 */

import type { SiloBusiness } from './silo-layout'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface YouParam {
  /** Open on the reader's own business. */
  focus: boolean
  /** Which business, when the link names one. */
  listingId: string | null
}

/** `?you=1` (any of the reader's businesses) or `?you=<listing id>` (that one). */
export function parseYouParam(value: unknown): YouParam {
  const v = Array.isArray(value) ? value[0] : value
  if (v === '1') return { focus: true, listingId: null }
  if (typeof v === 'string' && UUID.test(v)) return { focus: true, listingId: v.toLowerCase() }
  return { focus: false, listingId: null }
}

/** The link the receipt pages use. */
export function yourLineHref(listingId: string | null | undefined): string {
  return listingId && UUID.test(listingId)
    ? `/flow-map?you=${listingId.toLowerCase()}`
    : '/flow-map?you=1'
}

/**
 * The business a `?you` link opens on: the named one if it's the reader's,
 * then a counted one, then one in review. Never someone else's business.
 */
export function pickYourLine(
  businesses: readonly SiloBusiness[],
  listingId: string | null
): SiloBusiness | null {
  const mine = (b: SiloBusiness) => b.isYou || b.youPending
  if (listingId) {
    const named = businesses.find((b) => b.id === listingId && mine(b))
    if (named) return named
  }
  return businesses.find((b) => b.isYou) ?? businesses.find((b) => b.youPending) ?? null
}

/** The draw-in, in milliseconds from when the map is ready. */
export const YOUR_LINE_DRAW = {
  /** A beat for the camera to settle on the business. */
  delayMs: 900,
  growMs: 2400,
  holdMs: 1600,
  fadeMs: 1200,
} as const

export interface DrawFrame {
  /** 0 to 1: how much of the line is drawn. */
  grow: number
  /** 1 to 0: the bright overlay fading back into the resting line. */
  glow: number
}

/** Where the draw-in is at `elapsedMs`; null before it starts and once it's over. */
export function yourLineDrawAt(elapsedMs: number): DrawFrame | null {
  const { delayMs, growMs, holdMs, fadeMs } = YOUR_LINE_DRAW
  const t = elapsedMs - delayMs
  if (t < 0 || t >= growMs + holdMs + fadeMs) return null
  if (t < growMs) {
    const x = t / growMs
    // Ease out, so the head slows as it reaches the business.
    return { grow: 1 - (1 - x) ** 3, glow: 1 }
  }
  if (t < growMs + holdMs) return { grow: 1, glow: 1 }
  return { grow: 1, glow: 1 - (t - growMs - holdMs) / fadeMs }
}
