import { maskBuyerName, UNKNOWN_BUYER } from '@/lib/spend/owner-receipts'

// =============================================================================
// New Review email copy (ticket 377)
// =============================================================================
// Pure helpers so the rules can be tested without a database or a render.
// The email goes to the page owner when an admin publishes a review.
// =============================================================================

/** The excerpt never runs past this many characters (the ellipsis included). */
export const REVIEW_EXCERPT_MAX = 200

/** Same fallback the public page shows when a reviewer has no usable name. */
export const UNKNOWN_REVIEWER = 'A Customer'

export const REPLY_TO_REVIEWS_LINE =
  'Reply to Reviews: you can answer this review on your page. A short, kind reply shows people you are listening.'

export const REPLY_WITH_STARTER_LINE = 'Replying comes with Starter.'

export function newReviewSubject(listingName: string): string {
  return `New Review for ${listingName}`
}

/**
 * First name and last initial, the way the public page shows reviewers
 * ("Jasmine R."). Never an email address: anything that isn't a plain name
 * becomes "A Customer".
 */
export function reviewerShortName(displayName: string | null | undefined): string {
  const name = maskBuyerName(displayName)
  return name === UNKNOWN_BUYER ? UNKNOWN_REVIEWER : name
}

/**
 * The review text, whitespace folded, cut at a word near REVIEW_EXCERPT_MAX
 * with an ellipsis. Empty text gives null.
 */
export function reviewExcerpt(text: string | null | undefined): string | null {
  const clean = text?.trim().replace(/\s+/g, ' ') ?? ''
  if (!clean) return null
  const chars = Array.from(clean)
  if (chars.length <= REVIEW_EXCERPT_MAX) return clean
  const cut = chars.slice(0, REVIEW_EXCERPT_MAX - 1).join('')
  const lastSpace = cut.lastIndexOf(' ')
  const head = lastSpace > REVIEW_EXCERPT_MAX / 2 ? cut.slice(0, lastSpace) : cut
  return `${head.replace(/[\s.,;:!?-]+$/, '')}…`
}

// Ticket 478: the same email when a reviewer adds an update.

export const REPLY_TO_UPDATE_LINE =
  'You can reply to this update on your page, even if you replied to the first review.'

export function reviewUpdateSubject(listingName: string): string {
  return `New Update on a Review of ${listingName}`
}

/** `firstReviewDate` is already in words, e.g. "Sep 2, 2026". */
export function firstReviewLine(
  listingName: string,
  rating: number,
  firstReviewDate: string
): string {
  return `Their first review of ${listingName} was ${wholeStars(rating)} out of 5, on ${firstReviewDate}. The stars stay the same.`
}

const wholeStars = (rating: number) => Math.min(5, Math.max(1, Math.round(rating) || 1))

/** Whole stars 1–5, e.g. 4 → "★★★★☆". */
export function starLine(rating: number): string {
  const stars = wholeStars(rating)
  return '★'.repeat(stars) + '☆'.repeat(5 - stars)
}

export function ratingLine(reviewer: string, rating: number): string {
  return `${reviewer} rated it ${wholeStars(rating)} out of 5.`
}

/**
 * Who gets the email: a claimed page whose owner didn't write the review.
 * Unclaimed pages and owner-self reviews get nothing.
 */
export function shouldEmailOwner(
  ownerUserId: string | null | undefined,
  reviewerUserId: string | null | undefined
): ownerUserId is string {
  return !!ownerUserId && ownerUserId !== reviewerUserId
}

/**
 * The email goes once, when a review first goes live. A rejected or held
 * review, or one that was already published, sends nothing.
 */
export function publishSendsEmail(
  decision: 'published' | 'rejected',
  previousStatus: string | null | undefined
): boolean {
  return decision === 'published' && previousStatus !== 'published'
}
