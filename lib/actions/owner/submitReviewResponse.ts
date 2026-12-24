'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { canAccess } from '@/lib/stripe/features'
import { isUuid } from '@/lib/messaging/rules'
import { assertCanPost } from '@/lib/account/standing'

export type ReviewResponseState = {
  error?: string
  success?: boolean
}

function listingPath(listing: { entity_type: string; slug: string; cities: unknown }): string {
  const citySlug = (listing.cities as { slug: string } | null)?.slug ?? null
  return buildEntityUrl(listing.entity_type, citySlug, listing.slug)
}

export async function submitReviewResponse(
  _prev: ReviewResponseState,
  formData: FormData
): Promise<ReviewResponseState> {
  const session = await getOwnerSession()
  if (!session) return { error: 'You must be signed in to respond to reviews.' }

  const cantPost = await assertCanPost(session.user.id)
  if (cantPost) return { error: cantPost }

  const reviewId = (formData.get('review_id') as string | null) ?? ''
  const updateId = (formData.get('update_id') as string | null) ?? ''
  const listingId = (formData.get('listing_id') as string | null) ?? ''
  const response = ((formData.get('response') as string | null) ?? '').trim()

  if (!reviewId || !listingId) return { error: 'Invalid request.' }
  if (updateId && !isUuid(updateId)) return { error: 'Invalid request.' }
  if (!response) return { error: 'Response cannot be empty.' }
  if (response.length > 2000) return { error: 'Response must be 2000 characters or fewer.' }

  const supabase = await createClient()

  // Confirm ownership — listing must belong to this user
  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, entity_type, tier, cities!listings_city_id_fkey(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', session.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) return { error: "Listing not found or you don't own it." }

  // Responding to reviews is a Starter+ feature.
  if (!canAccess(listing.tier, 'review_response')) {
    return { error: 'Responding to reviews is available on the Starter, Growth, and Premium plans.' }
  }

  // Confirm review exists and belongs to this listing
  const { data: review } = await supabase
    .from('reviews')
    .select('id')
    .eq('id', reviewId)
    .eq('listing_id', listingId)
    .eq('status', 'published')
    .maybeSingle()

  if (!review) return { error: 'Review not found.' }

  // Ticket 478: a reply to the update. One reply, kept once it is up. The table
  // has no owner write, so this goes through the service client, after the same
  // checks as above.
  if (updateId) {
    const { data: saved, error } = await createServiceClient()
      .from('review_updates')
      .update({ owner_response: response, owner_responded_at: new Date().toISOString() })
      .eq('id', updateId)
      .eq('review_id', reviewId)
      .eq('status', 'published')
      .is('owner_response', null)
      .select('id')
    if (error) {
      console.error('[submitReviewResponse] update reply', error.code)
      return { error: 'Failed to save response. Please try again.' }
    }
    if (!saved?.length) return { error: 'You can’t reply to this update now. Refresh the page.' }
    revalidatePath(listingPath(listing))
    return { success: true }
  }

  const { error } = await supabase
    .from('reviews')
    .update({
      owner_response: response,
      owner_responded_at: new Date().toISOString(),
    })
    .eq('id', reviewId)

  if (error) {
    console.error('[submitReviewResponse]', error)
    return { error: 'Failed to save response. Please try again.' }
  }

  revalidatePath(listingPath(listing))

  return { success: true }
}
