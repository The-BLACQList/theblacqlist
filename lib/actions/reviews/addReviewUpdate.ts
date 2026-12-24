'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { assertCanPost } from '@/lib/account/standing'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { canWriteUpdate, cleanUpdateBody, updateBodyError } from '@/lib/reviews/updateRules'

export type AddReviewUpdateState = { error: string; field?: 'body' } | null

const FAILED = 'We couldn’t send your update. Please try again.'
const RATE_LIMIT = 10
const RATE_WINDOW_SECONDS = 60 * 60

/**
 * Ticket 478: a member adds the one update their live review can have, or
 * sends it again after it wasn't published. It waits for the team like a new
 * review does. The first review and its stars are never touched.
 */
export async function addReviewUpdateAction(
  _prev: AddReviewUpdateState,
  formData: FormData
): Promise<AddReviewUpdateState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in to add an update.' }

  const cantPost = await assertCanPost(user.id)
  if (cantPost) return { error: cantPost }

  if (
    !(await checkRateLimit({
      bucket: 'review_update',
      identifier: user.id,
      limit: RATE_LIMIT,
      windowSeconds: RATE_WINDOW_SECONDS,
    }))
  ) {
    return { error: 'You have sent a lot of updates in the last hour. Please try again later.' }
  }

  const reviewId = formData.get('review_id')?.toString().trim() ?? ''
  const body = cleanUpdateBody(formData.get('body')?.toString() ?? '')
  const bodyError = updateBodyError(body)
  if (bodyError) return { error: bodyError, field: 'body' }
  if (!reviewId) return { error: FAILED }

  const service = createServiceClient()
  const { data: review } = await service
    .from('reviews')
    .select('id, status, listings!inner(owner_user_id, status, deleted_at)')
    .eq('id', reviewId)
    .eq('reviewer_user_id', user.id)
    .maybeSingle()
  if (!review) return { error: 'We couldn’t find that review.' }

  const listing = review.listings as unknown as {
    owner_user_id: string | null
    status: string
    deleted_at: string | null
  }
  if (listing.status !== 'published' || listing.deleted_at) {
    return { error: 'This place isn’t on The BLACQList right now.' }
  }
  // Same rule as a first review (createReview.ts).
  if (listing.owner_user_id === user.id) return { error: 'You can’t review your own business.' }
  if (review.status !== 'published') {
    return { error: 'You can add an update once your first review is live.' }
  }

  const { data: existing, error: readError } = await service
    .from('review_updates')
    .select('id, status')
    .eq('review_id', reviewId)
    .maybeSingle()
  if (readError) return { error: FAILED }
  if (!canWriteUpdate(review.status, existing)) {
    return { error: 'You already added an update to this review.' }
  }

  if (existing) {
    // Sent again after "Not Published". The status is checked again in the
    // write, so two tabs can't both send.
    const { data: saved, error } = await service
      .from('review_updates')
      .update({
        body,
        status: 'intake',
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .eq('status', 'rejected')
      .select('id')
    if (error) return { error: FAILED }
    if (!saved?.length) return { error: 'You already added an update to this review.' }
  } else {
    const { error } = await service.from('review_updates').insert({ review_id: reviewId, body, status: 'intake' })
    if (error) {
      return { error: error.code === '23505' ? 'You already added an update to this review.' : FAILED }
    }
  }

  revalidatePath('/account/reviews')
  redirect('/account/reviews?sent=update')
}
