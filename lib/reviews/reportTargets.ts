/** What a report on a review is about (tickets 303 and 478). */
export const REVIEW_REPORT_TARGETS = ['review', 'reply', 'update', 'update_reply'] as const

export type ReviewReportTarget = (typeof REVIEW_REPORT_TARGETS)[number]

/** An unknown or missing value is a report on the review itself, as before. */
export function reportTarget(raw: unknown): ReviewReportTarget {
  return REVIEW_REPORT_TARGETS.find((t) => t === raw) ?? 'review'
}

export const isReplyTarget = (t: ReviewReportTarget) => t === 'reply' || t === 'update_reply'
export const isUpdateTarget = (t: ReviewReportTarget) => t === 'update' || t === 'update_reply'
