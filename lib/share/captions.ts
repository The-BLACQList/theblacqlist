// =============================================================================
// Share captions. Pure, so the privacy rules can be tested without a page.
// =============================================================================
// Two rules hold for every caption:
// - No amount, ever. A support post celebrates the visit, not the spend.
// - No name of the person sharing. They are the one posting it.
// =============================================================================

export const BLACQLIST_HANDLE = '@theblacqlist'

export interface ProfileCaptionInput {
  businessName: string
  categoryName?: string | null
  cityName?: string | null
}

/** "Look what I found on The BLACQList 👀 Mama's Kitchen, Restaurant in Atlanta." */
export function profileCaption({
  businessName,
  categoryName,
  cityName,
}: ProfileCaptionInput): string {
  const name = businessName.trim()
  const what = [categoryName?.trim(), cityName?.trim() ? `in ${cityName.trim()}` : null]
    .filter(Boolean)
    .join(' ')
  return `Look what I found on The BLACQList 👀 ${name}${what ? `, ${what}` : ''}.`
}

/**
 * The owner's own post (ticket 359): "Check out my business on The BLACQList 🖤
 * Mama's Kitchen, Restaurant in Atlanta. Come see us." The owner can edit it in
 * the sheet before sharing. No "verified" (ticket 288) and no "Black-owned"
 * (ticket 332; Ally pages exist, and the label is the owner's to claim).
 */
export function ownerCaption({ businessName, categoryName, cityName }: ProfileCaptionInput): string {
  const name = businessName.trim()
  const what = [categoryName?.trim(), cityName?.trim() ? `in ${cityName.trim()}` : null]
    .filter(Boolean)
    .join(' ')
  return `Check out my business on The BLACQList 🖤 ${name}${what ? `, ${what}` : ''}. Come see us.`
}

export type SupportStage = 'supported' | 'verified'

export interface SupportCaptionInput {
  businessName: string
  /**
   * The receipt joins The Collective's map. False for a receipt with no
   * matched business or one kept out of the totals, so the caption doesn't
   * claim something that isn't true. Defaults to true.
   */
  collective?: boolean
}

/**
 * "I supported Mama's Kitchen 🖤 Adding to #TheCollective on @theblacqlist."
 * The same words before and after the receipt is approved. There is no
 * "verified" stamp (ticket 288, founder 2026-11-27: "No stamp").
 */
export function supportCaption({ businessName, collective = true }: SupportCaptionInput): string {
  const tail = collective
    ? `Adding to #TheCollective on ${BLACQLIST_HANDLE}.`
    : `Found on ${BLACQLIST_HANDLE}.`
  return `I supported ${businessName.trim()} 🖤 ${tail}`
}
