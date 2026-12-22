// =============================================================================
// Real Photos Rule (ticket 300): the words and codes the upload route answers
// with, shared with the dashboard so both say the same thing.
// =============================================================================
// Founder rule (2026-12-01): flyers and ads may use AI; photos that show what a
// customer is buying must be real. See /guidelines#real-photos.

/** The album a flyer or ad is filed under. */
export const FLYERS_ALBUM = 'Flyers & Ads'

export const REAL_PHOTOS_GUIDELINE_HREF = '/guidelines#real-photos'

export const CONFIRM_REAL_LABEL = 'These are real photos of my business, products or work.'

/** An event's owner picks one of these instead (ticket 453). */
export const EVENT_REAL_LABEL = 'A real photo of the event, venue or people'
export const EVENT_FLYER_LABEL = 'A flyer or ad'

export const CONFIRM_REAL_CODE = 'CONFIRM_REAL_REQUIRED'
export const CONFIRM_REAL_ERROR =
  'Tick the box to confirm these are real photos of your business, products or work.'

export const AI_NEEDS_PURPOSE_CODE = 'AI_IMAGE_NEEDS_PURPOSE'
export const AI_NEEDS_PURPOSE_ERROR =
  'This looks AI-made. Gallery photos must be real. If it is a flyer or ad, you can add it to Flyers & Ads.'

export const AI_NOT_ALLOWED_CODE = 'AI_IMAGE_NOT_ALLOWED'
export const AI_TEAM_PHOTO_ERROR =
  'This looks AI-made. Team photos show real people, so please use a real photo.'

// ─── Report This Photo ──────────────────────────────────────────────────────

export const PHOTO_REPORT_QUEUE_TYPE = 'photo_report'

export const PHOTO_REPORT_REASONS = [
  { value: 'not_real', label: 'Not a Real Photo' },
  { value: 'not_what_is_sold', label: "Doesn't Match What's Sold" },
  { value: 'offensive', label: 'Offensive' },
] as const

export type PhotoReportReason = (typeof PHOTO_REPORT_REASONS)[number]['value']

export const PHOTO_REPORT_NOTE_MAX = 500

export function isPhotoReportReason(v: unknown): v is PhotoReportReason {
  return PHOTO_REPORT_REASONS.some((r) => r.value === v)
}

export function photoReportReasonLabel(v: unknown): string {
  return PHOTO_REPORT_REASONS.find((r) => r.value === v)?.label ?? 'Other'
}
