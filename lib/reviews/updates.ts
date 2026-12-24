import 'server-only'

import { canWriteUpdate, type OwnReview } from '@/lib/reviews/updateRules'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * Ticket 478: reads review updates with the service client. The table has no
 * member or owner read policy, so the caller must already have checked that the
 * reviews are this person's, or that the update is live.
 *
 * null means the read failed, which is also what happens where the table isn't
 * there yet. Callers hide Add an Update then, so the feature turns itself on
 * with its database change and needs no switch.
 */
export interface ReviewUpdateRow {
  id: string
  review_id: string
  body: string
  status: string
  rejection_reason: string | null
  owner_response: string | null
  owner_responded_at: string | null
  created_at: string
  published_at: string | null
}

const COLUMNS =
  'id, review_id, body, status, rejection_reason, owner_response, owner_responded_at, created_at, published_at'

/** Every update for these reviews, whatever its status, by review id. */
export async function updatesForReviews(
  reviewIds: string[],
  opts: { liveOnly?: boolean } = {}
): Promise<Map<string, ReviewUpdateRow> | null> {
  if (reviewIds.length === 0) return new Map()
  try {
    let query = createServiceClient().from('review_updates').select(COLUMNS).in('review_id', reviewIds)
    if (opts.liveOnly) query = query.eq('status', 'published')
    const { data, error } = await query
    if (error) return null
    return new Map((data ?? []).map((u) => [u.review_id, u]))
  } catch {
    return null
  }
}

/**
 * The viewer's own review of a place, when they can add an update to it now.
 * The caller read the review as the signed-in viewer, so it is theirs.
 */
export async function ownReviewForUpdate(
  review: { id: string; status: string; rating: number; created_at: string } | null | undefined
): Promise<OwnReview | null> {
  if (!review || review.status !== 'published') return null
  const updates = await updatesForReviews([review.id])
  if (!updates || !canWriteUpdate(review.status, updates.get(review.id))) return null
  return { id: review.id, rating: review.rating, createdAt: review.created_at }
}
