import type { AdminReceiptTab } from '@/lib/admin/receiptReviewResult'
import { UNLISTED_WAIT_DAYS, unlistedWait } from '@/lib/spend/unlisted'

/** Ticket 428: one receipt as the review page shows it. Never an email. */
export interface ReceiptItem {
  id: string
  place: string
  amount: string
  /** The date on the receipt, "Dec 15". */
  bought: string
  sent: string
  /** The member's own display name, or "a member". */
  member: string
  tags: string[]
  file: 'photo' | 'pdf' | null
  status: string
  /** On The BLACQList, so it can be approved. */
  listed: boolean
  addHref: string | null
  note: string | null
  reason: string | null
  /** The member's earliest receipt at this place. */
  first: boolean
}

/** Facts about a receipt, as tags (rule 36). */
export function receiptTags(
  r: {
    listing_id: string | null
    status: string
    created_at: string
    verified_by_role: string | null
  },
  listing: { owner_user_id: string | null } | null,
  now: Date
): string[] {
  const tags: string[] = []
  if (!listing) {
    tags.push(
      unlistedWait(r, now) === 'stopped'
        ? `Stopped Waiting After ${UNLISTED_WAIT_DAYS} Days`
        : 'Not on The BLACQList'
    )
  } else if (!listing.owner_user_id) {
    tags.push('No Owner Yet')
  }
  if (r.verified_by_role === 'owner') tags.push('Reviewed by the Business')
  return tags
}

/** The id of each member's earliest receipt at each place. */
export function firstReceipts(
  rows: { id: string; user_id: string; listing_id: string | null; created_at: string }[]
): Set<string> {
  const first = new Map<string, { id: string; at: string }>()
  for (const r of rows) {
    if (!r.listing_id) continue
    const key = `${r.user_id}:${r.listing_id}`
    const seen = first.get(key)
    if (!seen || r.created_at < seen.at) first.set(key, { id: r.id, at: r.created_at })
  }
  return new Set([...first.values()].map((f) => f.id))
}

/** What to show after this one leaves the list: the next row, else the one before. */
export function afterThis(ids: string[], id: string): string | null {
  const at = ids.indexOf(id)
  return at < 0 ? (ids[0] ?? null) : (ids[at + 1] ?? ids[at - 1] ?? null)
}

export const RECEIPT_TAB_WORDS: Record<AdminReceiptTab, string> = {
  needs_admin: 'Needs an Admin',
  waiting: 'Waiting for the Business',
  pending_review: 'All Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  all: 'All',
}

export const receiptTabHref = (tab: AdminReceiptTab) =>
  `/admin/receipts${tab === 'needs_admin' ? '' : `?status=${tab}`}`
