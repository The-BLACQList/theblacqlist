'use server'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { REPORT_RATE_LIMIT } from '@/lib/messaging/constants'
import { isUuid, parseReportInput, reportPriority } from '@/lib/messaging/rules'

export type ReportReviewState = { success: true } | { error: string } | null

/**
 * Ticket 303. A signed-in person reports a published review, or the owner's
 * reply to it. The report lands in the admin queue as 'review_report'
 * (/admin/reports/reviews). It never changes the review or the account: a
 * person on our team decides. Same reasons as message reports, with
 * "Racist or discriminatory" first.
 *
 * Form fields: review_id, target ('review' | 'reply'), reason, note (optional).
 */
export async function reportReviewAction(_prev: ReportReviewState, formData: FormData): Promise<ReportReviewState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in to send a report.' }

  const allowed = await checkRateLimit({
    bucket: 'review_report',
    identifier: `user:${user.id}`,
    ...REPORT_RATE_LIMIT,
  })
  if (!allowed) return { error: "You've sent a lot of reports today. Try again tomorrow." }

  const reviewId = formData.get('review_id')?.toString().trim() ?? ''
  const target = formData.get('target')?.toString() === 'reply' ? 'reply' : 'review'
  if (!isUuid(reviewId)) return { error: 'Review not found.' }

  const parsed = parseReportInput(formData.get('reason'), formData.get('note'))
  if (!parsed.ok) return { error: parsed.error }

  const service = createServiceClient()
  const { data: review } = await service
    .from('reviews')
    .select('id, status, listing_id, reviewer_user_id, owner_response, listings(owner_user_id)')
    .eq('id', reviewId)
    .maybeSingle()
  if (!review || review.status !== 'published') return { error: 'Review not found.' }
  if (target === 'reply' && !review.owner_response) return { error: 'Reply not found.' }

  const ownerId = (review.listings as { owner_user_id: string | null } | null)?.owner_user_id ?? null
  const reportedUserId = target === 'reply' ? ownerId : review.reviewer_user_id
  if (reportedUserId && reportedUserId === user.id) return { error: "You can't report your own post." }

  const { error } = await service.from('moderation_queue').insert({
    queue_type: 'review_report',
    entity_id: reviewId,
    entity_type: 'review',
    status: 'pending',
    priority: reportPriority(parsed.value.reason),
    submitted_by: user.id,
    details: {
      review_id: reviewId,
      listing_id: review.listing_id,
      target,
      reported_user_id: reportedUserId,
      reason: parsed.value.reason,
      note: parsed.value.note,
    },
  })
  if (error) {
    console.error(`[reviews] report insert failed for review ${reviewId}`)
    return { error: "We couldn't send your report. Please try again." }
  }

  return { success: true }
}
