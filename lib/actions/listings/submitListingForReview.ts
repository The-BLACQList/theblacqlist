'use server'

import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/env'
import { transitionToPendingReview } from '@/lib/listings/submitForReview'
import type { JobPriceLine } from '@/lib/listings/jobPriceLine'
import { submitJobForReview } from '@/lib/services/listings/submitJobForReview'
import { eventCapMessage, eventQuotaFor, EVENTS_NEED_GROWTH_MESSAGE } from '@/lib/stripe/jobPostings'
import { assertCanPost } from '@/lib/account/standing'
import { groupHold, OWNER_GROUP_HOLD } from '@/lib/categories/leaf'

export type SubmitForReviewState =
  | { error: string }
  | { success: true }
  /** The listing is a job that has not been paid for. The client redirects here. */
  | { requiresPayment: true; checkoutUrl: string }
  /** The job costs money and the page hadn't said so. Show the price, then ask again. */
  | { confirmPrice: true; notice: string; priceLine: JobPriceLine }
  | null

export async function submitListingForReviewAction(
  _prev: SubmitForReviewState,
  formData: FormData
): Promise<SubmitForReviewState> {
  const listingId = formData.get('listing_id')?.toString().trim()

  if (!listingId || !/^[0-9a-f-]{36}$/.test(listingId)) {
    return { error: 'Invalid listing ID.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'You must be signed in.' }
  }

  const cantPost = await assertCanPost(user.id)
  if (cantPost) return { error: cantPost }

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, status, entity_type, owner_user_id, created_at, category_id')
    .eq('id', listingId)
    .maybeSingle()

  if (!listing) {
    return { error: 'Listing not found.' }
  }

  if (listing.owner_user_id !== user.id) {
    return { error: 'You do not have permission to submit this listing.' }
  }

  if (listing.status !== 'draft') {
    return { error: 'Only draft listings can be submitted for review.' }
  }

  // Jobs run the shared ladder (grandfather, already paid, allowance, checkout)
  // and the service-role transition. Same code the four step flow uses (ticket 152).
  if (listing.entity_type === 'job') {
    const result = await submitJobForReview(supabase, user, listing, {
      chargeShown: formData.get('charge_shown') === '1',
    })
    if ('error' in result) return { error: result.error }
    if ('requiresPayment' in result || 'confirmPrice' in result) return result
    return { success: true }
  }

  // Ticket 314: a page still on a group waits for its category request.
  const hold = await groupHold(supabase, listing)
  if (hold.held === 'error') return { error: hold.error }
  if (hold.held) return { error: OWNER_GROUP_HOLD }

  // ── E-2 monetization gates (events) ───────────────────────────────────────
  // Live here rather than at creation time on purpose: a draft is free to write
  // and free to abandon. What consumes an allowance is asking to be seen publicly.
  if (isFeatureEnabled('paidPostings')) {
    if (listing.entity_type === 'event') {
      const quotaRead = await eventQuotaFor(supabase, user.id)
      if (!quotaRead.ok) {
        return { error: 'Could not check your event allowance right now. Please try again.' }
      }
      const quota = quotaRead.value
      if (quota.atLimit) {
        return {
          error:
            quota.limit === 0 || quota.limit === null
              ? EVENTS_NEED_GROWTH_MESSAGE
              : eventCapMessage(quota.limit),
        }
      }
    }
  }

  return await transitionToPendingReview(supabase, listingId, user.id)
}
