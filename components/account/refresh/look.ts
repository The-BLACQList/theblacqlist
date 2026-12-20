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
