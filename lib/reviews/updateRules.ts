/**
 * Ticket 478, Add an Update: the rules both the form and the server use.
 * One update per review, words only.
 */
export const UPDATE_MAX_LENGTH = 1000

export type UpdateStatus = 'intake' | 'pending_approval' | 'published' | 'rejected' | 'removed'

/** The words as they are stored: one kind of line break, no space at the ends. */
export function cleanUpdateBody(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').trim()
}

/** What is wrong with the words, or null. */
export function updateBodyError(body: string): string | null {
  if (!body) return 'Write what changed.'
  if (body.length > UPDATE_MAX_LENGTH) return 'Keep your update to 1,000 characters or fewer.'
  return null
}

/**
 * Whether the member can write one now: the first review is live, and either
 * there is no update yet or the one they sent wasn't published.
 */
export function canWriteUpdate(reviewStatus: string, update: { status: string } | null | undefined): boolean {
  return reviewStatus === 'published' && (!update || update.status === 'rejected')
}

/** "Update from Jasmine": the first name out of the short name we show, "Jasmine R." */
export function updateHeading(shortName: string | null | undefined): string {
  const first = shortName?.trim().replace(/\s+\S\.?$/, '')
  return first ? `Update from ${first}` : 'Update from the Reviewer'
}

/** What the page knows about the viewer's own review, for "You Reviewed This Place". */
export interface OwnReview {
  id: string
  rating: number
  createdAt: string
}

export const ownReviewLine = (rating: number) => `${rating} of 5 Stars`

export const writeUpdateHref = (reviewId: string) => `/account/reviews/${reviewId}/update`
