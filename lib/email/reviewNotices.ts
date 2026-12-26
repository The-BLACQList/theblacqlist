import { longDate } from '@/components/signed-in/member/look'
import type { createServiceClient } from '@/lib/supabase/server'
import { standingFor } from '@/lib/account/standing'
import { sendEmail } from '@/lib/email/resend'
import { NewReviewEmail } from '@/lib/email/templates/new-review'
import { ReviewUpdateEmail } from '@/lib/email/templates/review-update'
import {
  newReviewSubject,
  reviewUpdateSubject,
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

const LISTING_COLUMNS =
  'listings(id, name, slug, entity_type, owner_user_id, tier, deleted_at, cities!listings_city_id_fkey(slug))'

/**
 * Who gets the email, and what it calls the reviewer. Null means nobody: the
 * page is unclaimed or deleted, the owner wrote the review, the owner is banned
 * or restricted, or the owner has no email.
 */
async function recipientFor(
  serviceClient: ServiceClient,
  listing: ListingRow | null,
  reviewerUserId: string | null
): Promise<{ to: string; listing: ListingRow; reviewer: string } | null> {
  if (!listing || listing.deleted_at) return null
  if (!shouldEmailOwner(listing.owner_user_id, reviewerUserId)) return null

  // A banned or restricted owner can't sign in or reply. If standing can't
  // be read this throws, and the caller's catch skips the email.
  if (await standingFor(serviceClient, listing.owner_user_id)) return null

  const { data: authUser } = await serviceClient.auth.admin.getUserById(listing.owner_user_id)
  const to = authUser?.user?.email
  if (!to) return null

  let reviewerName: string | null = null
  if (reviewerUserId) {
    const { data: profile } = await serviceClient
      .from('profiles')
      .select('display_name')
      .eq('id', reviewerUserId)
      .maybeSingle()
    reviewerName = profile?.display_name ?? null
  }
  return { to, listing, reviewer: reviewerShortName(reviewerName) }
}

/** The links and the plan line, the same in both emails. */
function pageFacts(listing: ListingRow) {
  const base = siteUrl()
  return {
    reviewsUrl: `${base}${buildEntityUrl(listing.entity_type, listing.cities?.slug, listing.slug)}#reviews-heading`,
    canReply: canAccess(listing.tier, 'review_response'),
    upgradeUrl: `${base}/dashboard/upgrade?page=${listing.id}`,
    siteUrl: base,
  }
}

/**
 * "New Review for Mama's Kitchen" to the page owner. Sends nothing when the
 * review isn't live, or there is nobody to send it to.
 */
export async function sendNewReviewEmail(
  serviceClient: ServiceClient,
  notice: { reviewId: string }
): Promise<void> {
  try {
    const { data: review } = await serviceClient
      .from('reviews')
      .select(`id, rating, title, body, status, reviewer_user_id, ${LISTING_COLUMNS}`)
      .eq('id', notice.reviewId)
      .maybeSingle()
    if (!review || review.status !== 'published') return

    const found = await recipientFor(
      serviceClient,
      review.listings as ListingRow | null,
      review.reviewer_user_id
    )
    if (!found) return
    const { reviewsUrl, ...facts } = pageFacts(found.listing)

    await sendEmail({
      to: found.to,
      subject: newReviewSubject(found.listing.name),
      react: NewReviewEmail({
        listingName: found.listing.name,
        reviewer: found.reviewer,
        rating: review.rating,
        title: reviewExcerpt(review.title),
        excerpt: reviewExcerpt(review.body),
        reviewUrl: reviewsUrl,
        ...facts,
      }),
    })
  } catch {
    console.error(`[review-email] new-review email failed for review ${notice.reviewId}`)
  }
}

/**
 * Ticket 478: "New Update on a Review of Mama's Kitchen", under the same rules.
 * The update and its first review must both still be live.
 */
export async function sendReviewUpdateEmail(
  serviceClient: ServiceClient,
  notice: { updateId: string }
): Promise<void> {
  try {
    const { data: update } = await serviceClient
      .from('review_updates')
      .select(
        `id, body, status, reviews!inner(status, rating, created_at, reviewer_user_id, ${LISTING_COLUMNS})`
      )
      .eq('id', notice.updateId)
      .maybeSingle()
    if (!update || update.status !== 'published') return
    const review = update.reviews as unknown as {
      status: string
      rating: number
      created_at: string
      reviewer_user_id: string | null
      listings: ListingRow | null
    }
    if (review.status !== 'published') return

    const found = await recipientFor(serviceClient, review.listings, review.reviewer_user_id)
    if (!found) return
    const { reviewsUrl, ...facts } = pageFacts(found.listing)

    await sendEmail({
      to: found.to,
      subject: reviewUpdateSubject(found.listing.name),
      react: ReviewUpdateEmail({
        listingName: found.listing.name,
        reviewer: found.reviewer,
        rating: review.rating,
        firstReviewDate: longDate(review.created_at),
        excerpt: reviewExcerpt(update.body),
        updateUrl: reviewsUrl,
        ...facts,
      }),
    })
  } catch {
    console.error(`[review-email] review-update email failed for update ${notice.updateId}`)
  }
}
