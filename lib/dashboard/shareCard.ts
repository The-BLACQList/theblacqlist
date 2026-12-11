// =============================================================================
// The "Your Page Is Ready" card on Business Home (ticket 359).
// =============================================================================
// Founder 2026-12-11: when an owner finishes their page, invite them to share
// it ("Check out my business on The BLACQList"). The card shows once the page
// is both complete and live, because the share image only exists for a live
// page. It stays until the owner shares from the dashboard or taps Not Now.
// =============================================================================

/** One cookie per page, so closing one page's card leaves the others. */
export const SHARE_CARD_COOKIE_PREFIX = 'bl_share_card_closed_'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function shareCardCookieName(listingId: string): string | null {
  return UUID_RE.test(listingId) ? `${SHARE_CARD_COOKIE_PREFIX}${listingId.toLowerCase()}` : null
}

/** Where the owner opened the share sheet from, in share events. */
export const OWNER_SHARE_SOURCE = 'owner_dashboard'

export interface ShareCardInput {
  /** All six Finish Your Page steps are done. */
  checklistDone: boolean
  status: string | null
  /** The owner has already shared this page from the dashboard. */
  shared: boolean
  /** The owner tapped Not Now. */
  closed: boolean
}

export function showShareCard({ checklistDone, status, shared, closed }: ShareCardInput): boolean {
  return checklistDone && status === 'published' && !shared && !closed
}

/** The share image URL for the owner's own post. */
export function ownerCardUrl(slug: string, format: 'story' | 'feed'): string {
  return `/api/share-card/listing/${encodeURIComponent(slug)}?format=${format}&voice=owner`
}
