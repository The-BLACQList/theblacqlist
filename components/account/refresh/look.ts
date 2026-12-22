/**
 * Ticket 408 (My Account round 3, account-refresh plan 2026-12-19): the shared
 * look for every round 3 account block. Behind FEATURE_ACCOUNT_REFRESH; nothing
 * here changes a page until 409 on uses it.
 *
 * One radius family, matching the Shop's cards (ShopItemCard, ShopTileCard):
 * 16px for large cards and heroes, 12px for small cards, thumbnails and inner
 * panels, full for pills. The mixed 6px / 3px of rounds 1 and 2 retire here.
 */
export const CARD_RADIUS = 'rounded-2xl'
export const TILE_RADIUS = 'rounded-xl'
export const PILL_RADIUS = 'rounded-full'

/**
 * Creative A1: a two-tone focus ring that holds on #F4F4F7, white, #08080A and
 * the gold button. A 2px white ring fills the offset gap, and a 2px #08080A
 * outline sits outside it, so one of the two always contrasts.
 */
export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground focus-visible:ring-2 focus-visible:ring-white'

/** Creative A2: every target at least 44 by 44px, text links included. */
export const TARGET = 'inline-flex min-h-11 min-w-11 items-center'

/**
 * Y01: the scrim under words on a photo. #08080A at .92 at the foot, .88 at
 * 56% height, clear by 80%, so white words read at 15:1 or better.
 */
export const SCRIM =
  'bg-[linear-gradient(0deg,rgba(8,8,10,0.92)_0%,rgba(8,8,10,0.88)_56%,rgba(8,8,10,0)_80%)]'

/**
 * Creative A5: when an action repeats on a page ("Mark Shipped" twice,
 * "Continue" twice), its accessible name carries the item. The visible words
 * come first, so the name still contains what is on screen (WCAG 2.5.3).
 */
export function actionName(action: string, item: string): string {
  const what = item.trim()
  return what ? `${action}, ${what}` : action
}

/**
 * Creative A3 (Y09): the photo alt-text rule for round 3.
 *   1. A photo inside a link or card that already names the place is
 *      decoration: alt="" (the name would be read twice).
 *   2. Otherwise, the owner's own caption, when there is one.
 *   3. Otherwise, "Photo From {Place}". Never a file name, never "image of",
 *      and never words the owner didn't write about what is in it.
 */
export function photoAlt({
  placeName,
  caption,
  namedNearby,
}: {
  placeName: string
  caption?: string | null
  namedNearby: boolean
}): string {
  if (namedNearby) return ''
  const own = caption?.trim()
  if (own) return own
  return `Photo From ${placeName.trim()}`
}

/* ---------------------------------------------------------------------------
 * Ticket 417 (Signed-In Refresh, plan 2026-12-20): the canon tokens, so the
 * signed-in kit (components/signed-in/kit) and the pages after it stop
 * writing hex values and sizes inline. These are the NEW look. Kit parts that
 * also have today's look carry these values behind look-new: (app/globals.css).
 * ------------------------------------------------------------------------- */

/**
 * Build rules 6, 7 and 9. Gold is for dark grounds only (rule 7, "No Gold on
 * Light"): on light, links and actions are Amber. Danger is the N3 outline for
 * destructive actions and field errors, never a fill. Status hues live only in
 * the four StatusPill kinds.
 */
export const COLOR = {
  ground: '#F4F4F7',
  line: '#E7E6EB',
  /** Field, chip and secondary-button borders: 3:1 or better on white and on the ground. */
  edge: '#85838A',
  inset: '#ECEBEF',
  ink: '#1D1C1D',
  charcoal: '#595758',
  /** Links and actions on light. */
  amber: '#8F6600',
  nearBlack: '#08080A',
  /** On dark only. */
  gold: '#C4A065',
  /** Outline only (N3). */
  danger: '#9E2A2A',
  /** Progress track, with a 1px Edge outline (rule 23). */
  track: '#DDDCE2',
} as const

/**
 * Build rules 1 to 5: the type scale. No 15px step (N2), 12px only for table
 * heads, pills and badges, weights stop at 600, and every sentence that
 * explains something is body size.
 */
export const TYPE = {
  eyebrow: 'font-subhead text-[13px] font-semibold uppercase leading-[1.3] tracking-[0.08em] text-charcoal',
  h1: 'font-headline text-[32px] font-medium leading-[1.1] tracking-[0.02em] text-ink md:text-[40px]',
  h2: 'font-headline text-[24px] font-medium leading-[1.15] tracking-[0.02em] text-ink md:text-[28px]',
  /** A section title inside a card (U07): normal tracking. */
  cardTitle: 'font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink',
  /** Row and card titles, and controls, labels and rail items (N2). */
  rowTitle: 'font-subhead text-base font-semibold text-ink',
  body: 'font-body text-base leading-normal text-ink',
  meta: 'font-subhead text-sm text-charcoal',
  caption: 'font-subhead text-[13px] text-charcoal',
  /** Table heads, pills and badges only. */
  floor: 'font-subhead text-xs font-semibold',
} as const

/**
 * The one named exception to the scale: the dark rail's group heads and title
 * are Jost 500 in tracked caps, gold dot for "you are here", no bracket.
 */
export const RAIL_TYPE = 'font-headline font-medium uppercase tracking-[0.16em]'

/** Put on a page or section root to show the new look inside it. */
export const LOOK_NEW = { 'data-look': 'new' } as const
