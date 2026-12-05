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
 * Ticket 320, connection lines (founder, 2026-12-05): the shopper's button is
 * "Make the Connection" wherever a receipt joins the map, and an owner sees
 * their own business's line: dashed while a receipt waits for them, solid once
 * they approve it. Owners only ever see their own businesses marked.
 *
 * Pure, so every rule here is tested in tests/your-line-298.test.ts and
 * tests/connection-lines-320.test.ts.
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

/** The shopper's button wherever a receipt joins the map (ticket 320). */
export const CONNECTION_LABEL = 'Make the Connection'
/** The owner's button: they didn't make the line, a shopper did (ticket 320). */
export const OWNER_CONNECTION_LABEL = 'See the Connection'

/** The link the receipt pages use. */
export function yourLineHref(listingId: string | null | undefined): string {
  return listingId && UUID.test(listingId)
    ? `/flow-map?you=${listingId.toLowerCase()}`
    : '/flow-map?you=1'
}

/** A business the reader has a line at: as its shopper, or as its owner (ticket 320). */
function hasOwnLine(b: SiloBusiness): boolean {
  return b.isYou || b.youPending || (b.isOwned && (b.linked || b.ownedPending))
}

/**
 * The business a `?you` link opens on: the named one if the reader has a line
 * there, then one they shopped at (counted, then in review), then one they own
 * (with a line, then with a receipt waiting). Never someone else's business,
 * and never an owned business with no line to show.
 */
export function pickYourLine(
  businesses: readonly SiloBusiness[],
  listingId: string | null
): SiloBusiness | null {
  if (listingId) {
    const named = businesses.find((b) => b.id === listingId && hasOwnLine(b))
    if (named) return named
  }
  return (
    businesses.find((b) => b.isYou) ??
    businesses.find((b) => b.youPending) ??
    businesses.find((b) => b.isOwned && b.linked) ??
    businesses.find((b) => b.ownedPending) ??
    null
  )
}

/** True when the reader has any line of their own on the map, as a shopper or an owner. */
export function hasAnyOwnLine(businesses: readonly SiloBusiness[]): boolean {
  return businesses.some(hasOwnLine)
}

/**
 * A receipt's own line, for the shopper's "Make the Connection": a receipt at
 * a listed business that joins the map, waiting or counted. Null for one kept
 * out of the totals, one with no listing, or one that needs a fix.
 */
export function receiptLineHref(receipt: {
  listing_id: string | null
  aggregate_opt_out: boolean
  status: string
}): string | null {
  if (!receipt.listing_id || receipt.aggregate_opt_out) return null
  if (receipt.status !== 'pending_review' && receipt.status !== 'approved') return null
  return yourLineHref(receipt.listing_id)
}

export interface OwnerConnection {
  listingId: string
  listingName: string
  href: string
}

/**
 * The owner's "See the Connection" buttons on the review page (ticket 320): one
 * per page of theirs with a receipt waiting that will join the map, in the
 * order the receipts came in. Each opens their dashed line on The Collective.
 */
export function ownerConnections(
  receipts: readonly { listingId: string | null; listingName: string; joinsMap: boolean }[]
): OwnerConnection[] {
  const out: OwnerConnection[] = []
  for (const r of receipts) {
    if (!r.joinsMap || !r.listingId || out.some((c) => c.listingId === r.listingId)) continue
    out.push({ listingId: r.listingId, listingName: r.listingName, href: yourLineHref(r.listingId) })
  }
  return out
}

/** The `receipt` param on My Receipts' banners: a receipt id, or nothing. */
export function parseReceiptParam(value: unknown): string | null {
  const v = Array.isArray(value) ? value[0] : value
  return typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null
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
