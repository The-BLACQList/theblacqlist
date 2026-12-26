'use server'

// Ticket 303: take down one published review, or one owner reply, without
// restricting the account (/guidelines section 4). The review row stays as
// evidence with status 'removed'; the reply text goes into the audit row before
// it comes off the review. The listing's counts update through the
// reviews_update_listing_stats trigger.

import { revalidatePath } from 'next/cache'
import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { isUuid } from '@/lib/messaging/rules'
import { updatesForReviews } from '@/lib/reviews/updates'
import { createServiceClient } from '@/lib/supabase/server'

export type RemoveReviewContentState = { success: true } | { error: string } | null

const NO_PERMISSION = 'You do not have permission to perform this action.'
const NOTE_MAX = 500

type ReviewRow = {
  id: string
  status: string
  owner_response: string | null
  owner_responded_at: string | null
  listings: { slug: string | null; entity_type: string; cities: { slug: string } | null } | null
}

function readInput(formData: FormData): { ok: true; reviewId: string; note: string; queueId: string | null } | { ok: false; error: string } {
  const reviewId = formData.get('review_id')?.toString().trim() ?? ''
  if (!isUuid(reviewId)) return { ok: false, error: 'Missing review.' }
  const note = (formData.get('note')?.toString() ?? '').trim()
  if (!note) return { ok: false, error: 'Add a note saying why.' }
  if (note.length > NOTE_MAX) return { ok: false, error: `Keep the note under ${NOTE_MAX} characters.` }
  const rawQueue = formData.get('queue_id')?.toString().trim() ?? ''
  return { ok: true, reviewId, note, queueId: isUuid(rawQueue) ? rawQueue : null }
}

function refresh(review: ReviewRow) {
  const l = review.listings
  if (l?.slug && l.cities?.slug) revalidatePath(buildEntityUrl(l.entity_type, l.cities.slug, l.slug))
  revalidatePath(`/admin/reviews/${review.id}`)
  revalidatePath('/admin/reviews/updates/[id]', 'page')
  revalidatePath('/account/reviews')
  revalidatePath('/admin/reports/reviews')
}

async function resolveQueue(service: ReturnType<typeof createServiceClient>, queueId: string | null) {
  if (!queueId) return
  await service
    .from('moderation_queue')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', queueId)
    .in('status', ['pending', 'assigned'])
}

async function loadReview(service: ReturnType<typeof createServiceClient>, id: string): Promise<ReviewRow | null> {
  const { data } = await service
    .from('reviews')
    .select('id, status, owner_response, owner_responded_at, listings(slug, entity_type, cities(slug))')
    .eq('id', id)
    .maybeSingle()
  return (data as unknown as ReviewRow | null) ?? null
}

export async function removeReviewAction(
  _prev: RemoveReviewContentState,
  formData: FormData
): Promise<RemoveReviewContentState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }
  const input = readInput(formData)
  if (!input.ok) return { error: input.error }

  const service = createServiceClient()
  const review = await loadReview(service, input.reviewId)
  if (!review) return { error: 'Review not found.' }
  if (review.status !== 'published') return { error: 'Only a live review can be removed here.' }

  const now = new Date().toISOString()
  const { data: updated, error } = await service
    .from('reviews')
    .update({ status: 'removed', reviewed_at: now, reviewed_by: admin.user.id, rejection_reason: input.note })
    .eq('id', review.id)
    .eq('status', 'published')
    .select('id')
  if (error) return { error: 'Nothing was changed. Please try again.' }
  if (!updated?.length) return { error: 'This review changed. Reload and check it.' }

  await resolveQueue(service, input.queueId)
  void writeAuditLog({
    adminUserId: admin.user.id,
    action: 'remove_review',
    targetTable: 'reviews',
    targetId: review.id,
    beforeState: { status: 'published' },
    afterState: { status: 'removed', note: input.note, queue_item_id: input.queueId },
  })

  refresh(review)
  return { success: true }
}

export async function removeOwnerReplyAction(
  _prev: RemoveReviewContentState,
  formData: FormData
): Promise<RemoveReviewContentState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }
  const input = readInput(formData)
  if (!input.ok) return { error: input.error }

  const service = createServiceClient()
  const review = await loadReview(service, input.reviewId)
  if (!review) return { error: 'Review not found.' }
  if (!review.owner_response) return { error: 'This review has no reply.' }

  const { error } = await service
    .from('reviews')
    .update({ owner_response: null, owner_responded_at: null })
    .eq('id', review.id)
  if (error) return { error: 'Nothing was changed. Please try again.' }

  await resolveQueue(service, input.queueId)
  // The reply text is kept here, as evidence.
  void writeAuditLog({
    adminUserId: admin.user.id,
    action: 'remove_owner_reply',
    targetTable: 'reviews',
    targetId: review.id,
    beforeState: { owner_response: review.owner_response, owner_responded_at: review.owner_responded_at },
    afterState: { owner_response: null, note: input.note, queue_item_id: input.queueId },
  })

  refresh(review)
  return { success: true }
}

/**
 * Ticket 478: take down a live update. The first review stays. The note is for
 * admins only, so it goes in the audit row and not where the member reads why
 * an update wasn't published.
 */
export async function removeReviewUpdateAction(
  _prev: RemoveReviewContentState,
  formData: FormData
): Promise<RemoveReviewContentState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }
  const input = readInput(formData)
  if (!input.ok) return { error: input.error }

  const service = createServiceClient()
  const review = await loadReview(service, input.reviewId)
  const update = (await updatesForReviews([input.reviewId]))?.get(input.reviewId)
  if (!review || !update) return { error: 'Update not found.' }
  if (update.status !== 'published') return { error: 'Only a live update can be removed here.' }

  const { data: updated, error } = await service
    .from('review_updates')
    .update({ status: 'removed', reviewed_at: new Date().toISOString(), reviewed_by: admin.user.id })
    .eq('id', update.id)
    .eq('status', 'published')
    .select('id')
  if (error) return { error: 'Nothing was changed. Please try again.' }
  if (!updated?.length) return { error: 'This update changed. Reload and check it.' }

  await resolveQueue(service, input.queueId)
  void writeAuditLog({
    adminUserId: admin.user.id,
    action: 'remove_review_update',
    targetTable: 'review_updates',
    targetId: update.id,
    beforeState: { status: 'published' },
    afterState: { status: 'removed', note: input.note, queue_item_id: input.queueId },
  })

  refresh(review)
  return { success: true }
}

/** Ticket 478: take down the owner's reply to an update. */
export async function removeUpdateReplyAction(
  _prev: RemoveReviewContentState,
  formData: FormData
): Promise<RemoveReviewContentState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }
  const input = readInput(formData)
  if (!input.ok) return { error: input.error }

  const service = createServiceClient()
  const review = await loadReview(service, input.reviewId)
  const update = (await updatesForReviews([input.reviewId]))?.get(input.reviewId)
  if (!review || !update) return { error: 'Update not found.' }
  if (!update.owner_response) return { error: 'This update has no reply.' }

  const { error } = await service
    .from('review_updates')
    .update({ owner_response: null, owner_responded_at: null })
    .eq('id', update.id)
  if (error) return { error: 'Nothing was changed. Please try again.' }

  await resolveQueue(service, input.queueId)
  // The reply text is kept here, as evidence.
  void writeAuditLog({
    adminUserId: admin.user.id,
    action: 'remove_update_reply',
    targetTable: 'review_updates',
    targetId: update.id,
    beforeState: { owner_response: update.owner_response, owner_responded_at: update.owner_responded_at },
    afterState: { owner_response: null, note: input.note, queue_item_id: input.queueId },
  })

  refresh(review)
  return { success: true }
}
