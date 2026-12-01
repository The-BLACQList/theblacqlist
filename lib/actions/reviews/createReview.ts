'use server'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { TURNSTILE_ERROR, verifyTurnstileFormData } from '@/lib/security/turnstile'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { overallFromCriteria } from '@/lib/reviews/overall'
import { assertCanPost } from '@/lib/account/standing'

const REVIEW_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const REVIEW_PHOTO_MAX_BYTES = 5 * 1024 * 1024
const REVIEW_PHOTO_MAX_COUNT = 3

export type CreateReviewState =
  // `listingName` is the name of the row the review was actually written
  // against, read back from the lookup below. The form renders THIS in its
  // success message, never its own `listingName` prop. A tester's review
  // once went to the listing visited before the one in the URL, and the
  // message agreed with the row rather than the address bar, so nothing on
  // screen said where the review actually went. A prop can be stale; the
  // validated row cannot.
  | { success: true; reviewId: string; listingName: string }
  | { error: string; field?: string }
  | null

// Turnstile proves a person solved one challenge. This caps what one account
// can do after that. Far above anyone reviewing places they actually visited.
// Windows stay at an hour or less: prune_rate_limit_counters() deletes any
// counter whose window started over an hour ago, so a longer window would
// quietly reset partway through.
const RATE_LIMIT = 10
const RATE_WINDOW_SECONDS = 60 * 60

export async function createReviewAction(
  _prev: CreateReviewState,
  formData: FormData
): Promise<CreateReviewState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'You must be signed in to submit a review.' }

  const cantPost = await assertCanPost(user.id)
  if (cantPost) return { error: cantPost }

  if (
    !(await checkRateLimit({
      bucket: 'review',
      identifier: user.id,
      limit: RATE_LIMIT,
      windowSeconds: RATE_WINDOW_SECONDS,
    }))
  ) {
    return { error: 'You have posted a lot of reviews in the last hour. Please try again later.' }
  }

  // Reviews had the weakest protection of the three surfaces — a per-user
  // per-listing duplicate guard and nothing else. Runs after auth so an
  // unauthenticated caller never burns a token.
  if (!(await verifyTurnstileFormData(formData))) {
    return { error: TURNSTILE_ERROR }
  }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  const ratingRaw = formData.get('rating')?.toString().trim() ?? ''
  const title = formData.get('title')?.toString().trim() || null
  const body = formData.get('body')?.toString().trim() || null
  const visitDate = formData.get('visit_date')?.toString().trim() || null

  if (!listingId) return { error: 'Missing listing ID.' }

  // Category ratings arrive as `criterion:<uuid>` form fields. Only ids that
  // are active criteria count, so a made-up id cannot move the overall.
  // Fail-soft: if this read fails the set is empty and the posted rating is
  // used, the same as a site with no categories.
  const { data: activeCriteria } = await (supabase as unknown as SupabaseClient)
    .from('review_criteria')
    .select('id')
    .eq('is_active', true)
  const activeCriterionIds = new Set(
    ((activeCriteria ?? []) as { id: string }[]).map((c) => c.id)
  )
  const criterionScores: { criterionId: string; rating: number }[] = []
  for (const [key, raw] of formData.entries()) {
    if (!key.startsWith('criterion:')) continue
    const criterionId = key.slice('criterion:'.length).trim()
    const value = parseInt(raw.toString().trim(), 10)
    if (!activeCriterionIds.has(criterionId) || isNaN(value) || value < 1 || value > 5) continue
    criterionScores.push({ criterionId, rating: value })
  }

  // With categories, the overall is their average and the posted `rating` is
  // ignored, so it always matches the category stars (lib/reviews/overall.ts).
  // Without categories, the reviewer picks the overall stars by hand.
  const fromCriteria = overallFromCriteria(criterionScores.map((c) => c.rating))
  let rating: number
  if (fromCriteria) {
    rating = fromCriteria.stars
  } else if (activeCriterionIds.size > 0) {
    return { error: 'Please rate at least one category.', field: 'rating' }
  } else {
    rating = parseInt(ratingRaw, 10)
    if (!ratingRaw || isNaN(rating) || rating < 1 || rating > 5) {
      return { error: 'Please select a star rating.', field: 'rating' }
    }
  }
  if (title && title.length > 150) {
    return { error: 'Title must be 150 characters or fewer.', field: 'title' }
  }
  if (body && body.length > 2000) {
    return { error: 'Review body must be 2000 characters or fewer.', field: 'body' }
  }
  if (visitDate) {
    const d = new Date(visitDate)
    if (isNaN(d.getTime()) || d > new Date()) {
      return { error: 'Visit date must be a valid past date.', field: 'visit_date' }
    }
  }

  // Validate optional photos up-front (before the review is saved) so the user can
  // fix and resubmit cleanly — once the review exists, the duplicate guard blocks retry.
  const photoFiles = formData
    .getAll('photos')
    .filter((f): f is File => f instanceof File && f.size > 0)
  if (photoFiles.length > REVIEW_PHOTO_MAX_COUNT) {
    return { error: `You can attach up to ${REVIEW_PHOTO_MAX_COUNT} photos.`, field: 'photos' }
  }
  for (const f of photoFiles) {
    if (!REVIEW_PHOTO_TYPES.includes(f.type)) {
      return { error: 'Photos must be JPEG, PNG, or WebP.', field: 'photos' }
    }
    if (f.size > REVIEW_PHOTO_MAX_BYTES) {
      return { error: 'Each photo must be under 5 MB.', field: 'photos' }
    }
  }

  // Verify listing is published and exists
  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, owner_user_id, trust_tier')
    .eq('id', listingId)
    .eq('status', 'published')
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) return { error: 'Listing not found or not available for reviews.' }

  // Owners cannot review their own listing
  if (listing.owner_user_id === user.id) {
    return { error: 'You cannot review your own business.' }
  }

  // Check for existing review
  const { data: existing } = await supabase
    .from('reviews')
    .select('id')
    .eq('reviewer_user_id', user.id)
    .eq('listing_id', listingId)
    .maybeSingle()

  if (existing) {
    return { error: 'You have already submitted a review for this business.' }
  }

  // Signed-in users have no INSERT policy on reviews
  // (20261002000000_drop_direct_claim_review_inserts.sql), so the Turnstile,
  // rate limit, owner and duplicate checks above are the only way in. One
  // service client serves this insert and the photo rows below.
  const service = createServiceClient()

  // Invariants the dropped RLS policy enforced: own user id, born 'intake'.
  const { data: review, error } = await service
    .from('reviews')
    .insert({
      listing_id: listingId,
      reviewer_user_id: user.id,
      rating,
      title,
      body,
      visit_date: visitDate,
      status: 'intake',
    })
    .select('id')
    .single()

  if (error || !review) return { error: 'Failed to submit your review. Please try again.' }

  // The category scores ride the review's moderation gate and are best-effort:
  // a failure here must not fail the saved review, whose overall already
  // reflects them.
  const criterionRows = criterionScores.map((c) => ({
    review_id: review.id,
    criterion_id: c.criterionId,
    rating: c.rating,
  }))
  if (criterionRows.length > 0) {
    try {
      await (supabase as unknown as SupabaseClient).from('review_ratings').insert(criterionRows)
    } catch {
      // best-effort enrichment only — the review itself is already saved
    }
  }

  // Upload any photos via the service client (mirrors the receipt-upload flow — a
  // reviewer is not the listing owner, so the owner-gated upload APIs won't work).
  // Photos land pending (is_approved=false) and only become public when an admin
  // publishes the review. Best-effort: a photo failure must not fail the saved review.
  if (photoFiles.length > 0) {
    try {
      const mediaRows: {
        entity_type: string
        entity_id: string
        file_path: string
        file_type: string
        file_size_bytes: number
        uploaded_by: string
        is_approved: boolean
      }[] = []
      for (const f of photoFiles) {
        const ext = f.name.split('.').pop()?.toLowerCase() || 'jpg'
        const path = `reviews/${review.id}/${crypto.randomUUID()}.${ext}`
        const { error: upErr } = await service.storage
          .from('listing-media')
          .upload(path, f, { contentType: f.type, upsert: false })
        if (upErr) continue
        mediaRows.push({
          entity_type: 'review',
          entity_id: review.id,
          file_path: path,
          file_type: f.type,
          file_size_bytes: f.size,
          uploaded_by: user.id,
          is_approved: false,
        })
      }
      if (mediaRows.length > 0) {
        await (service as unknown as SupabaseClient).from('media_attachments').insert(mediaRows)
      }
    } catch {
      // best-effort — the review is already saved
    }
  }

  return { success: true, reviewId: review.id, listingName: listing.name }
}
