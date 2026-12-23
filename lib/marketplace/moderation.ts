// =============================================================================
// Product review, shopper reports, strikes and Proof Photos (ticket 223 + 355)
// =============================================================================
// Founder 2026-11-13 (pick 4): a person looks at each new seller's first 3
// products, then spot checks about 1 in 10 (lib/marketplace/productReview.ts
// decides what lands in the queue). Shoppers can report a product; 3 open
// reports hide it until someone looks. Shop sweep M7: only reports from
// accounts at least 7 days old count towards the hide, so three throwaway
// IPs can't take a rival off sale. Every report still lands in the queue. A reject with a strike, or an upheld
// report, adds a strike, and 3 strikes in 6 months suspend the seller (486).
//
// Founder 2026-12-10 (355): on a report or a spot check the admin can ask for
// a private Proof Photo, the item next to a handwritten note with the shop
// name and that day's date. 7 days to send it, a reminder on day 5, hidden
// (no strike) after that until one is approved. Deleted 90 days after the
// case closes. Asking is not a strike. One appeal by reply within 14 days.
//
// Pure: constants and small rules, tested without a database. The writes are
// in lib/marketplace/reviewDecisions.ts.
// =============================================================================

export const LISTING_REPORT_QUEUE_TYPE = 'listing_report' as const
export const PRODUCT_REVIEW_QUEUE_TYPE = 'product_review' as const

export const REPORTS_TO_HIDE = 3
export const REPORTER_MIN_ACCOUNT_DAYS = 7
export const STRIKES_TO_SUSPEND = 3
export const PROOF_DAYS = 7
export const PROOF_REMINDER_DAY = 5
export const PROOF_PURGE_DAYS = 90
export const APPEAL_DAYS = 14
export const REPORT_NOTE_MAX = 500
export const REVIEW_NOTE_MAX = 1000

export const PROOF_BUCKET = 'product-proofs'
export const PROOF_MAX_BYTES = 10 * 1024 * 1024

const DAY_MS = 24 * 60 * 60 * 1000

// ─── Shopper reports ─────────────────────────────────────────────────────────

export const LISTING_REPORT_REASONS = [
  { value: 'doesnt_match', label: 'Doesn’t Match the Item' },
  { value: 'not_allowed', label: 'Not Allowed in the Shop' },
  { value: 'counterfeit', label: 'Looks Counterfeit or Copied' },
  { value: 'misleading', label: 'Misleading Price or Details' },
  // Ticket 217 (amended 2026-11-13): two more a shopper can pick on the page.
  { value: 'ai_photo', label: 'Photo Looks AI-Made' },
  { value: 'suspicious_seller', label: 'Suspicious Seller' },
  { value: 'other', label: 'Something Else' },
] as const

export type ListingReportReason = (typeof LISTING_REPORT_REASONS)[number]['value']

export function isListingReportReason(value: unknown): value is ListingReportReason {
  return LISTING_REPORT_REASONS.some((r) => r.value === value)
}

export function listingReportReasonLabel(value: unknown): string {
  return LISTING_REPORT_REASONS.find((r) => r.value === value)?.label ?? 'Something Else'
}

/** True when this many open reports, from different people, hide a product. */
export function reportsHide(openReporters: number): boolean {
  return openReporters >= REPORTS_TO_HIDE
}

/**
 * Shop sweep M7. Does this reporter's report count towards hiding? Only a
 * signed-in account at least REPORTER_MIN_ACCOUNT_DAYS old. A missing or
 * unreadable account date does not count.
 */
export function reportCountsToHide(accountCreatedAt: string | null | undefined, now: Date): boolean {
  if (!accountCreatedAt) return false
  const created = new Date(accountCreatedAt).getTime()
  if (!Number.isFinite(created)) return false
  return now.getTime() - created >= REPORTER_MIN_ACCOUNT_DAYS * DAY_MS
}

/**
 * The distinct reporter keys on open reports whose report counts. Rows from
 * before M7 have no `counts`: a signed-in one counts, as it did then.
 */
export function countingReporterKeys(details: unknown[]): Set<string> {
  const keys = new Set<string>()
  for (const d of details) {
    const row = d as { reporter_key?: unknown; counts?: unknown; signed_in?: unknown } | null
    if (typeof row?.reporter_key !== 'string' || !row.reporter_key) continue
    const counts = typeof row.counts === 'boolean' ? row.counts : row.signed_in === true
    if (counts) keys.add(row.reporter_key)
  }
  return keys
}

// ─── Rejecting ───────────────────────────────────────────────────────────────

/** label: the admin's list. plain: the sentence the seller reads. */
export const REJECT_REASONS = [
  {
    value: 'photos_not_real',
    label: 'Photos Don’t Show the Real Item',
    plain: 'the photos in the Main and Real slots don’t show the item itself, as it is',
  },
  {
    value: 'not_allowed',
    label: 'Item Not Allowed in the Shop',
    plain: 'this kind of item can’t be sold in the Shop',
  },
  {
    value: 'details_unclear',
    label: 'Details Missing or Unclear',
    plain: 'the name, description or options don’t say clearly what a shopper gets',
  },
  {
    value: 'price_misleading',
    label: 'Price or Options Misleading',
    plain: 'the price or options could mislead a shopper',
  },
  {
    value: 'restricted_info',
    label: 'Restricted Item Needs More Info',
    plain: 'this item is in a restricted category and we need more detail before it can be sold',
  },
  {
    value: 'report_upheld',
    label: 'Shopper Report Upheld',
    plain: 'a shopper reported it and, after looking, we agree with the report',
  },
  {
    value: 'other',
    label: 'Something Else',
    plain: 'it doesn’t meet the Shop guidelines',
  },
] as const

export type RejectReason = (typeof REJECT_REASONS)[number]['value']

export function isRejectReason(value: unknown): value is RejectReason {
  return REJECT_REASONS.some((r) => r.value === value)
}

export function rejectReasonPlain(value: RejectReason): string {
  return REJECT_REASONS.find((r) => r.value === value)!.plain
}

export function rejectReasonLabel(value: unknown): string {
  return REJECT_REASONS.find((r) => r.value === value)?.label ?? 'Something Else'
}

// ─── What a queue item is ────────────────────────────────────────────────────

export type ReviewItemKind =
  | 'new_seller'
  | 'first_restricted'
  | 'edited_after_approval'
  | 'category_changed'
  | 'restricted_after_approval'
  | 'flagged_after_approval'
  | 'flagged_words'
  | 'new_photo'
  | 'spot_check'
  | 'held_photo'
  | 'proof_uploaded'
  | 'store_link_mismatch'
  | 'listing_report'

/** Reads the kind from a queue row. Unknown product_review details read as new_seller. */
export function reviewItemKind(queueType: string, details: unknown): ReviewItemKind {
  if (queueType === LISTING_REPORT_QUEUE_TYPE) return 'listing_report'
  const reason = (details as { reason?: unknown } | null)?.reason
  switch (reason) {
    case 'first_restricted':
    case 'edited_after_approval':
    case 'category_changed':
    case 'restricted_after_approval':
    case 'flagged_after_approval':
    case 'flagged_words':
    case 'new_photo':
    case 'spot_check':
    case 'held_photo':
    case 'proof_uploaded':
    case 'store_link_mismatch':
      return reason
    default:
      return 'new_seller'
  }
}

export const REVIEW_KIND_LABELS: Record<ReviewItemKind, string> = {
  new_seller: 'New Seller',
  first_restricted: 'First Restricted Item',
  edited_after_approval: 'Edited After Approval',
  category_changed: 'Category Changed',
  restricted_after_approval: 'Moved Into a Restricted Category',
  flagged_after_approval: 'Flag Words After Approval',
  flagged_words: 'Flag Words',
  new_photo: 'New Photo on a Live Item',
  spot_check: 'Spot Check',
  held_photo: 'Held Photo',
  proof_uploaded: 'Proof Photo',
  store_link_mismatch: 'Shopify Store Not on Their Page',
  listing_report: 'Shopper Report',
}

/** Kinds where the product stays live while it waits. */
export function staysLiveWhileWaiting(kind: ReviewItemKind): boolean {
  return (
    kind === 'spot_check' ||
    kind === 'edited_after_approval' ||
    kind === 'category_changed' ||
    kind === 'restricted_after_approval' ||
    kind === 'flagged_after_approval' ||
    kind === 'new_photo' ||
    kind === 'listing_report'
  )
}

/** Kinds where the admin may ask for a Proof Photo (355: a report or a spot check). */
export function canRequestProof(kind: ReviewItemKind): boolean {
  return kind === 'spot_check' || kind === 'listing_report'
}

// ─── Proof Photo timing ──────────────────────────────────────────────────────

export function proofDueAt(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + PROOF_DAYS * DAY_MS)
}

export function appealBy(from: Date): Date {
  return new Date(from.getTime() + APPEAL_DAYS * DAY_MS)
}

export interface ProofRow {
  id: string
  status: string
  requested_at: string
  due_at: string
  reminded_at: string | null
  overdue_at: string | null
  closed_at: string | null
}

export interface ProofSweepPlan {
  /** Day 5 and nothing sent yet: send the reminder. */
  remind: string[]
  /** Past due with no upload: hide the product and send the hidden notice. */
  overdue: string[]
  /** Closed 90 days ago or more: delete the row and its photo. */
  purge: string[]
}

/**
 * What the daily sweep does with each request. A request is reminded once,
 * made overdue once, and the cron runs daily, so the hidden notice lands on
 * day 8 at the latest.
 */
export function planProofSweep(rows: ProofRow[], now: Date): ProofSweepPlan {
  const plan: ProofSweepPlan = { remind: [], overdue: [], purge: [] }
  const t = now.getTime()
  for (const r of rows) {
    if (r.closed_at) {
      if (t - new Date(r.closed_at).getTime() >= PROOF_PURGE_DAYS * DAY_MS) plan.purge.push(r.id)
      continue
    }
    if (r.status !== 'requested') continue
    const due = new Date(r.due_at).getTime()
    if (t >= due) {
      if (!r.overdue_at) plan.overdue.push(r.id)
      continue
    }
    const age = t - new Date(r.requested_at).getTime()
    if (!r.reminded_at && age >= PROOF_REMINDER_DAY * DAY_MS) plan.remind.push(r.id)
  }
  return plan
}

/** "December 15, 2026", for appeal and due dates in emails. */
export function formatNoticeDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })
}
