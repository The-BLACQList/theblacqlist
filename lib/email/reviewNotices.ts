import type { createServiceClient } from '@/lib/supabase/server'
import { standingFor } from '@/lib/account/standing'
import { sendEmail } from '@/lib/email/resend'
import { NewReviewEmail } from '@/lib/email/templates/new-review'
import {
  newReviewSubject,
  reviewExcerpt,
  reviewerShortName,
  shouldEmailOwner,
} from '@/lib/email/newReviewCopy'
import { buildEntityUrl } from '@/lib/listings/url'
import { canAccess } from '@/lib/stripe/features'

// =============================================================================
// New Review email (ticket 377)
// =============================================================================
// Founder D3 2026-12-16: live now, always on for every owner, no switch.
// Called fire-and-forget (after()) from moderateReviewAction once a review is
// published, which is the moment it shows on the page. Never rejects: a failed
// send logs the review id (and nothing about the reviewer) and the publish
// stands. With no RESEND_API_KEY, sendEmail only logs.
// =============================================================================

type ServiceClient = ReturnType<typeof createServiceClient>

function siteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'
}

type ListingRow = {
  id: string
  name: string
  slug: string
  entity_type: string
  owner_user_id: string | null
  tier: string | null
  deleted_at: string | null
  cities: { slug: string } | null
}

/**
 * "New Review for Mama's Kitchen" to the page owner. Sends nothing when the
 * review isn't live, the page is unclaimed or deleted, the owner wrote the
 * review, or the owner is banned or restricted.
 */
export async function sendNewReviewEmail(
  serviceClient: ServiceClient,
  notice: { reviewId: string }
): Promise<void> {
  try {
    const { data: review } = await serviceClient
      .from('reviews')
      .select(
        'id, rating, title, body, status, reviewer_user_id, listings(id, name, slug, entity_type, owner_user_id, tier, deleted_at, cities!listings_city_id_fkey(slug))'
      )
      .eq('id', notice.reviewId)
      .maybeSingle()
    if (!review || review.status !== 'published') return

    const listing = review.listings as ListingRow | null
    if (!listing || listing.deleted_at) return
    if (!shouldEmailOwner(listing.owner_user_id, review.reviewer_user_id)) return

    // A banned or restricted owner can't sign in or reply. If standing can't
    // be read this throws, and the catch below skips the email.
    if (await standingFor(serviceClient, listing.owner_user_id)) return

    const { data: authUser } = await serviceClient.auth.admin.getUserById(listing.owner_user_id)
    const to = authUser?.user?.email
    if (!to) return

    let reviewerName: string | null = null
    if (review.reviewer_user_id) {
      const { data: profile } = await serviceClient
        .from('profiles')
        .select('display_name')
        .eq('id', review.reviewer_user_id)
        .maybeSingle()
      reviewerName = profile?.display_name ?? null
    }

    const base = siteUrl()
    const pageUrl = `${base}${buildEntityUrl(listing.entity_type, listing.cities?.slug, listing.slug)}`

    await sendEmail({
      to,
      subject: newReviewSubject(listing.name),
      react: NewReviewEmail({
        listingName: listing.name,
        reviewer: reviewerShortName(reviewerName),
        rating: review.rating,
        title: reviewExcerpt(review.title),
        excerpt: reviewExcerpt(review.body),
        reviewUrl: `${pageUrl}#reviews-heading`,
        canReply: canAccess(listing.tier, 'review_response'),
        upgradeUrl: `${base}/dashboard/upgrade?page=${listing.id}`,
        siteUrl: base,
      }),
    })
  } catch {
    console.error(`[review-email] new-review email failed for review ${notice.reviewId}`)
  }
}
