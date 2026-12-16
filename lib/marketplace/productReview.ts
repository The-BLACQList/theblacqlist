// =============================================================================
// Who looks at a product before it goes live (tickets 222 and 223)
// =============================================================================
// Founder 2026-11-13: a new seller's products are each looked at by a person
// before they show. A trusted seller's go live at once, with 1 in 10 picked for
// a spot check afterwards. A trusted seller's first product in a restricted
// category (food, cosmetics, children's, supplements) is still looked at
// first. 223 builds the review screen; this decides what lands in its queue.
//
// Pure, so it is tested without a database. The caller writes the result with
// the service role: a seller's own writes can't set review_status (the guard
// trigger in 20261222000000).
// =============================================================================

export const SPOT_CHECK_RATE = 0.1

export type SellerTrust = 'new' | 'trusted'
export type ReviewStatus = 'pending' | 'approved' | 'rejected'

export interface ReviewInput {
  trust: SellerTrust
  /** The product's review_status before this save. */
  current: ReviewStatus
  /** The product is in a restricted category. */
  restricted: boolean
  /** This page already has an approved product in that same category. */
  restrictedApprovedBefore: boolean
  /** A product queued and still waiting doesn't get a second queue item. */
  alreadyQueued: boolean
  /**
   * Shop sweep H3. The department, product type or restricted category is
   * different from the last save. Optional: a first send has nothing to
   * compare with.
   */
  categoryChanged?: boolean
  /** The product moved into a restricted category it was not in before. */
  restrictedChanged?: boolean
  /** Flag words (restricted.ts) in the name or description that are new. */
  flags?: readonly string[]
  /**
   * Ticket 360: imported from a Shopify store link that isn't the website on
   * the owner's page. A person looks first, whatever the seller's trust.
   */
  storeMismatch?: boolean
  /** Injected so tests can pick the spot check. */
  random: () => number
}

export interface ReviewOutcome {
  reviewStatus: ReviewStatus
  /** Approve now, stamping approved_at. */
  approveNow: boolean
  /** What to put in the moderation queue, or null for nothing. */
  queue: { priority: number; details: { [key: string]: string | number | boolean | null } } | null
}

export function reviewOnSend(input: ReviewInput): ReviewOutcome {
  const { trust, current, restricted, restrictedApprovedBefore, alreadyQueued, random } = input
  const flags = input.flags ?? []
  const flagDetail: { [key: string]: string } = flags.length ? { flags: flags.join(',') } : {}

  // Already approved: it stays live and a person looks afterwards (shop sweep
  // H3, founder default: edits are not taken offline). A new seller's edit is
  // always looked at. A trusted seller's is when it changes what the product
  // is: a new department or type, a move into a restricted category, or new
  // flag words.
  if (current === 'approved') {
    if (alreadyQueued) return { reviewStatus: 'approved', approveNow: false, queue: null }
    const enteredRestricted = restricted && Boolean(input.restrictedChanged)
    const reason =
      enteredRestricted ? 'restricted_after_approval'
      : flags.length ? 'flagged_after_approval'
      : input.categoryChanged ? 'category_changed'
      : trust === 'new' ? 'edited_after_approval'
      : null
    if (!reason) return { reviewStatus: 'approved', approveNow: false, queue: null }
    return {
      reviewStatus: 'approved',
      approveNow: false,
      queue: { priority: enteredRestricted || flags.length ? 1 : 0, details: { reason, ...flagDetail } },
    }
  }

  const firstRestricted = restricted && !restrictedApprovedBefore
  const flagged = flags.length > 0
  const storeMismatch = Boolean(input.storeMismatch)
  if (trust === 'new' || firstRestricted || flagged || storeMismatch) {
    return {
      reviewStatus: 'pending',
      approveNow: false,
      queue: alreadyQueued
        ? null
        : {
            priority: firstRestricted || flagged || storeMismatch ? 1 : 0,
            details: {
              reason: storeMismatch
                ? 'store_link_mismatch'
                : trust === 'new'
                  ? 'new_seller'
                  : firstRestricted
                    ? 'first_restricted'
                    : 'flagged_words',
              resubmitted: current === 'rejected',
              ...flagDetail,
            },
          },
    }
  }

  return {
    reviewStatus: 'approved',
    approveNow: true,
    queue: random() < SPOT_CHECK_RATE ? { priority: 0, details: { reason: 'spot_check', spot_check: true } } : null,
  }
}

/** The seller's view of a product's state, from status and review_status. */
export type ProductStage = 'draft' | 'in_review' | 'live' | 'hidden' | 'not_approved' | 'archived'

/**
 * hiddenAt (ticket 223): an approved product hidden by 3 shopper reports or a
 * late Proof Photo reads as Hidden, not Live.
 */
export function productStage(
  status: string | null,
  reviewStatus: string | null,
  hiddenAt: string | null = null
): ProductStage {
  if (status === 'archived') return 'archived'
  if (status !== 'active') return 'draft'
  if (reviewStatus === 'approved') return hiddenAt ? 'hidden' : 'live'
  if (reviewStatus === 'rejected') return 'not_approved'
  return 'in_review'
}

export const STAGE_LABELS: Record<ProductStage, string> = {
  draft: 'Draft',
  in_review: 'In Review',
  live: 'Live',
  hidden: 'Hidden',
  not_approved: 'Not Approved',
  archived: 'Archived',
}
