import { notFound } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import type { Metadata } from 'next'
import { Star } from 'lucide-react'

import { isFeatureEnabled } from '@/lib/env'
import { requireAdmin } from '@/lib/admin/guard'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { ReviewModerationActions } from '@/components/admin/ReviewModerationActions'
import { RemoveReviewContentForm } from '@/components/admin/RemoveReviewContentForm'
import { buildEntityUrl } from '@/lib/listings/url'
import { ReviewDetailNew } from '@/components/admin/refresh/ReviewDetailNew'
import { AdminCount, AdminRow } from '@/components/admin/AdminKit'
import { CELL, DETAIL_TITLE, ID_LINE, LINE, NOTE, PANEL, QUIET_BOX, QUIET_TEXT } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

// Ticket 428: a decision email waits 30 seconds for an Undo, after the answer.
export const maxDuration = 60

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const serviceClient = createServiceClient()
  const { data } = await serviceClient
    .from('reviews')
    .select('listings(name)')
    .eq('id', id)
    .maybeSingle()
  const listing = data?.listings as { name: string } | null
  return { title: listing?.name ? `Review — ${listing.name}` : 'Review Detail' }
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`size-4 ${i < rating ? 'fill-amber-400 text-amber-400' : 'fill-none text-charcoal/20'}`}
          aria-hidden="true"
        />
      ))}
      <span className="ml-1.5 font-subhead text-sm font-semibold text-brand-black">
        {rating} / 5
      </span>
    </span>
  )
}

export default async function AdminReviewDetailPage({ params }: PageProps) {
  await requireAdmin()
  const { id } = await params
  if (isFeatureEnabled('signedInRefresh')) return <ReviewDetailNew id={id} />
  const serviceClient = createServiceClient()

  const { data: review } = await serviceClient
    .from('reviews')
    .select(
      'id, status, rating, title, body, visit_date, is_verified_purchase, rejection_reason, reviewed_at, created_at, reviewer_user_id, reviewed_by, listing_id, owner_response, owner_responded_at, listings(id, name, slug, entity_type, owner_user_id, cities(slug))'
    )
    .eq('id', id)
    .maybeSingle()

  if (!review) notFound()

  // Review photos (any approval state — the admin should see pending ones before deciding).
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  const { data: photoRows } = await serviceClient
    .from('media_attachments')
    .select('id, file_path, is_approved')
    .eq('entity_type', 'review')
    .eq('entity_id', id)
    .order('created_at', { ascending: true })
  const photos = (photoRows ?? []).map((p) => ({
    id: p.id,
    src: `${supabaseUrl}/storage/v1/object/public/listing-media/${p.file_path}`,
    isApproved: p.is_approved,
  }))

  const listing = review.listings as {
    id: string
    name: string
    slug: string
    entity_type: string
    owner_user_id: string | null
    cities: { slug: string } | null
  } | null

  // Reviewer + deciding-admin labels: display_name → auth email, resolved
  // together. This page originated the fallback ladder; it now shares it.
  const userLabels = await resolveUserLabels(serviceClient, [
    review.reviewer_user_id,
    review.reviewed_by,
  ])
  const reviewerLabel = review.reviewer_user_id
    ? (userLabels[review.reviewer_user_id] ?? null)
    : null
  const adminLabel = review.reviewed_by ? (userLabels[review.reviewed_by] ?? null) : null

  const entityHref =
    listing?.slug && listing?.entity_type
      ? buildEntityUrl(listing.entity_type, listing.cities?.slug, listing.slug)
      : null

  const isReviewable = review.status === 'intake' || review.status === 'pending_approval'

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Review — ${listing?.name ?? 'Unknown Business'}`}
        back={{ href: '/admin/reviews', label: 'Back to Reviews' }}
        meta={
          <>
            <AdminStatusBadge status={review.status} />
            <StarRating rating={review.rating} />
          </>
        }
        plain={{
          back: 'row',
          wrap: 'flex flex-col md:flex-row md:items-start gap-4',
          meta: 'flex items-center gap-3 mt-1.5',
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Review + reviewer details */}
        <div className="lg:col-span-2 space-y-4">
          {/* Review content */}
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Review Content</h2>
            {review.title && (
              <p className="font-subhead text-base font-semibold text-brand-black mb-2">
                {review.title}
              </p>
            )}
            {review.body ? (
              <p className="font-body text-sm text-charcoal leading-relaxed whitespace-pre-wrap">
                {review.body}
              </p>
            ) : (
              <p className="font-body text-sm text-charcoal-faint italic">
                No written review body.
              </p>
            )}

            <div className="mt-4 pt-4 border-t border-charcoal/8">
              <dl>
                <AdminRow label="Rating" value={<StarRating rating={review.rating} />} />
                {review.visit_date && (
                  <AdminRow
                    label="Visit Date"
                    value={new Date(review.visit_date).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  />
                )}
                <AdminRow
                  label="Verified Visit"
                  value={review.is_verified_purchase ? 'Yes' : 'No'}
                />
                <AdminRow label="Submitted" value={new Date(review.created_at).toLocaleString()} />
              </dl>
            </div>
          </div>

          {/* Review photos (pending until the review is published) */}
          {photos.length > 0 && (
            <div className={`${PANEL} p-5`}>
              <h2 className={`${DETAIL_TITLE} mb-1`}>
                Photos
                <AdminCount n={photos.length} />
              </h2>
              <p className={`${NOTE} mb-3`}>
                Publishing this review makes these photos public. Rejecting keeps them hidden.
              </p>
              <div className="flex flex-wrap gap-3">
                {photos.map((p) => (
                  <a
                    key={p.id}
                    href={p.src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative block"
                  >
                    <Image
                      src={p.src}
                      alt="Review photo"
                      width={112}
                      height={112}
                      className="size-28 rounded-lg object-cover border border-charcoal/10"
                    />
                    {!p.isApproved && (
                      <span className="absolute top-1 left-1 rounded bg-amber-100 text-amber-800 font-subhead text-[10px] font-semibold px-1.5 py-0.5 look-new:bg-[#F5EDDA] look-new:text-xs look-new:text-[#7A5700]">
                        Pending
                      </span>
                    )}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Reviewer info */}
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Reviewer</h2>
            <dl>
              <AdminRow label="Name" value={reviewerLabel ?? UNKNOWN_USER_LABEL} />
              <AdminRow
                label="User ID"
                value={
                  review.reviewer_user_id ? (
                    <span className={ID_LINE}>{review.reviewer_user_id}</span>
                  ) : null
                }
              />
            </dl>
          </div>

          {/* Listing info */}
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Business Reviewed</h2>
            {listing ? (
              <dl>
                <AdminRow label="Name" value={listing.name} />
                <AdminRow
                  label="View Listing"
                  value={
                    entityHref ? (
                      <Link
                        href={entityHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={CELL.link}
                      >
                        Open Listing Page →
                      </Link>
                    ) : (
                      <Link href={`/admin/entities/${listing.id}`} className={CELL.link}>
                        Open Entity Admin Page →
                      </Link>
                    )
                  }
                />
              </dl>
            ) : (
              <p className={LINE}>Associated listing not found.</p>
            )}
          </div>

          {/* Decision info (shown if already decided) */}
          {!isReviewable && (review.reviewed_at || review.rejection_reason) && (
            <div className={`${PANEL} p-5`}>
              <h2 className={`${DETAIL_TITLE} mb-3`}>Moderation Decision</h2>
              <dl>
                <AdminRow label="Decided By" value={adminLabel ?? '—'} />
                <AdminRow
                  label="Decided At"
                  value={review.reviewed_at ? new Date(review.reviewed_at).toLocaleString() : null}
                />
                {review.rejection_reason && (
                  <AdminRow
                    label="Rejection Reason"
                    value={
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {review.rejection_reason}
                      </p>
                    }
                  />
                )}
              </dl>
            </div>
          )}
        </div>

        {/* Action panel */}
        <div className="space-y-4">
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-4`}>Admin Actions</h2>
            {isReviewable ? (
              <ReviewModerationActions reviewId={review.id} />
            ) : review.status === 'published' ? (
              <div className="space-y-3">
                <p className={NOTE}>
                  Live on the page. Remove it if it breaks the Community Guidelines.
                </p>
                <RemoveReviewContentForm reviewId={review.id} target="review" />
              </div>
            ) : (
              <div className={QUIET_BOX}>
                <p className={QUIET_TEXT}>
                  This review is <strong>{review.status.replace(/_/g, ' ')}</strong>. No further
                  action needed.
                </p>
              </div>
            )}
          </div>

          {review.owner_response && (
            <div className={`${PANEL} p-5 space-y-3`}>
              <h2 className={DETAIL_TITLE}>Owner Reply</h2>
              <p className="font-body text-sm text-charcoal leading-relaxed whitespace-pre-wrap">
                {review.owner_response}
              </p>
              <RemoveReviewContentForm reviewId={review.id} target="reply" />
            </div>
          )}

          <div className={`${PANEL} p-5 space-y-2`}>
            <h2 className={DETAIL_TITLE}>Account Standing</h2>
            {review.reviewer_user_id && (
              <Link
                href={`/admin/users/${review.reviewer_user_id}`}
                className={`block ${CELL.danger}`}
              >
                Restrict or Ban the Reviewer →
              </Link>
            )}
            {review.owner_response && listing?.owner_user_id && (
              <Link
                href={`/admin/users/${listing.owner_user_id}`}
                className={`block ${CELL.danger}`}
              >
                Restrict or Ban the Owner →
              </Link>
            )}
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Review ID</h2>
            <p className={ID_LINE}>{review.id}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
