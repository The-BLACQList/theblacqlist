import Image from 'next/image'
import Link from 'next/link'
import { Star, BadgeCheck, MessageSquare } from 'lucide-react'
import type { EntityPageData, ReviewItem } from '@/types'
import type { ItemHelp } from '@/lib/ai/itemHelp'
import { reviewReplyHelp } from '@/lib/ai/itemHelpServer'
import { ReviewFormDisclosure } from '@/components/entity-page/ReviewFormDisclosure'
import { OwnerRespondForm } from '@/components/entity-page/OwnerRespondForm'
import { ReplyToUpdate } from '@/components/entity-page/ReplyToUpdate'
import { BTN_PRIMARY, longDate } from '@/components/signed-in/member/look'
import { canAccess } from '@/lib/stripe/features'
import {
  ownReviewLine,
  updateHeading,
  writeUpdateHref,
  type OwnReview,
} from '@/lib/reviews/updateRules'
import { ReportReviewDialog } from '@/components/reviews/ReportReviewDialog'
import { buildEntityUrl } from '@/lib/listings/url'

interface Props {
  entity: EntityPageData
  userId: string | null
  isOwner: boolean
  hasReviewed: boolean
  /** Ticket 478: the viewer's own live review, while it can take an update. */
  ownReview?: OwnReview | null
}

function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const px = size === 'md' ? 'size-5' : 'size-4'
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`${px} ${
            i < rating ? 'fill-amber-gold text-amber' : 'fill-transparent text-charcoal/20'
          }`}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

function CriteriaChips({ criteria }: { criteria: ReviewItem['criteria'] }) {
  if (!criteria || criteria.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {criteria.map((c) => (
        <span
          key={c.name}
          className="inline-flex items-center gap-1 rounded-full bg-cream border border-charcoal/10 px-2.5 py-1 font-subhead text-[11px] font-semibold text-charcoal"
        >
          {c.name}
          <span className="inline-flex items-center gap-0.5 text-brand-black">
            <Star className="size-3 fill-amber-gold text-amber" aria-hidden="true" />
            {c.rating}
          </span>
        </span>
      ))}
    </div>
  )
}

function ReviewCard({
  review,
  isOwner,
  listingId,
  replyHelp,
  canReply,
}: {
  review: ReviewItem
  isOwner: boolean
  listingId: string
  replyHelp: ItemHelp
  /** The page's plan includes replying to reviews. */
  canReply: boolean
}) {
  const displayName = review.reviewer_display_name ?? 'Community Member'
  // Ticket 479: the date it was written, not when it was approved.
  const writtenAt = review.created_at ?? review.published_at

  return (
    <article className="border border-charcoal/10 rounded-xl p-5 flex flex-col gap-3 bg-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <StarRow rating={review.rating} />
          {review.title && (
            <p className="font-subhead font-semibold text-[15px] text-brand-black leading-snug">
              {review.title}
            </p>
          )}
        </div>
        {review.is_verified_purchase && (
          <span className="inline-flex items-center gap-1 font-subhead text-xs text-green-700 bg-green-50 border border-green-200 rounded-full px-2.5 py-1 flex-shrink-0">
            <BadgeCheck className="size-3.5" aria-hidden="true" />
            Verified
          </span>
        )}
      </div>

      {review.body && (
        <p className="font-body text-sm text-charcoal leading-relaxed">{review.body}</p>
      )}

      <CriteriaChips criteria={review.criteria} />

      {review.photos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {review.photos.map((photo) => (
            <li key={photo.id}>
              <a
                href={photo.src}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg overflow-hidden border border-charcoal/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/50"
              >
                <Image
                  src={photo.src}
                  alt={photo.alt || 'Review photo'}
                  width={80}
                  height={80}
                  className="size-20 object-cover hover:opacity-90 transition-opacity"
                />
              </a>
            </li>
          ))}
        </ul>
      )}

      {/* Ticket 480: no lettered disc beside the name. */}
      <div className="flex items-center gap-2 pt-1">
        <div>
          <p className="font-subhead text-sm font-medium text-brand-black leading-none">
            {displayName}
          </p>
          {writtenAt && (
            <p className="font-body text-xs text-charcoal-soft mt-0.5">{longDate(writtenAt)}</p>
          )}
        </div>
        <ReportReviewDialog reviewId={review.id} className="ml-auto" />
      </div>

      {/* Owner response — shown to everyone if it exists */}
      {review.owner_response && (
        <div className="mt-1 rounded-lg bg-pale-lavender/40 border border-charcoal/10 px-4 py-3">
          <div className="flex items-center gap-1.5 mb-1.5">
            <MessageSquare className="size-3.5 text-charcoal-soft" aria-hidden="true" />
            <p className="font-subhead text-xs font-semibold text-charcoal-soft">
              Response from the Owner
              {review.owner_responded_at && (
                <span className="font-normal ml-1">· {longDate(review.owner_responded_at)}</span>
              )}
            </p>
          </div>
          <p className="font-body text-sm text-charcoal leading-relaxed">{review.owner_response}</p>
          {!isOwner && <ReportReviewDialog reviewId={review.id} target="reply" className="mt-1.5" />}
        </div>
      )}

      {/* Respond button — shown only to the owner when no response yet */}
      {isOwner && !review.owner_response && (
        <OwnerRespondForm reviewId={review.id} listingId={listingId} aiHelp={replyHelp} />
      )}

      {/* Ticket 478: what the member added later, and the owner's reply to it. */}
      {review.update && (
        <div className="mt-1 flex flex-col gap-3 border-t border-charcoal/15 pt-4">
          <div className="flex flex-col gap-1.5">
            <p className="flex flex-wrap items-baseline gap-x-3 font-subhead text-sm text-charcoal-soft">
              <span>
                <span className="font-semibold text-brand-black">
                  {updateHeading(review.reviewer_display_name)}
                </span>{' '}
                · {longDate(review.update.created_at)}
              </span>
              <ReportReviewDialog reviewId={review.id} target="update" className="text-sm" />
            </p>
            <p className="whitespace-pre-line font-body text-sm leading-relaxed text-charcoal">
              {review.update.body}
            </p>
          </div>
          {review.update.owner_response && (
            <div className="rounded-lg border border-charcoal/10 bg-pale-lavender/40 px-4 py-3">
              <p className="mb-1.5 flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft">
                <MessageSquare className="size-3.5" aria-hidden="true" />
                <span>
                  Response from the Owner
                  {review.update.owner_responded_at && (
                    <span className="ml-1 font-normal">
                      · {longDate(review.update.owner_responded_at)}
                    </span>
                  )}
                </span>
              </p>
              <p className="whitespace-pre-line font-body text-sm leading-relaxed text-charcoal">
                {review.update.owner_response}
              </p>
              {!isOwner && (
                <ReportReviewDialog reviewId={review.id} target="update_reply" className="mt-1.5 text-sm" />
              )}
            </div>
          )}
          {isOwner && !review.update.owner_response && (
            <ReplyToUpdate
              reviewId={review.id}
              updateId={review.update.id}
              listingId={listingId}
              heading={updateHeading(review.reviewer_display_name)}
              date={longDate(review.update.created_at)}
              text={review.update.body}
              canReply={canReply}
            />
          )}
        </div>
      )}
    </article>
  )
}

export function EntityReviewsSection({ entity, userId, isOwner, hasReviewed, ownReview = null }: Props) {
  const canReview = !!userId && !isOwner && !hasReviewed
  const hasReviews = entity.reviews && entity.reviews.length > 0
  const canReply = canAccess(entity.tier, 'review_response')
  const replyHelp = isOwner ? reviewReplyHelp(entity.tier) : null
  // Ticket 370: sign-in comes back with the review form open
  // (ReviewFormDisclosure opens on #write-review).
  const signInToReview = `/sign-in?next=${encodeURIComponent(
    `${buildEntityUrl(entity.entity_type, entity.city?.slug, entity.slug)}#write-review`
  )}`

  // [Decision — founder, 2026-10-15: a signed-out visitor on a listing with no
  // reviews used to see nothing. Give them a reason to sign in.] Signed-in
  // visitors who cannot review (owners, people who already reviewed) still get
  // nothing, as before.
  if (!hasReviews && !canReview && !ownReview) {
    if (userId) return null
    return (
      <section aria-labelledby="reviews-heading" className="bg-white py-12 md:py-16">
        <div className="max-w-7xl mx-auto w-full px-4 md:px-6 lg:px-8">
          <h2
            id="reviews-heading"
            className="font-headline text-[22px] md:text-[28px] text-brand-black mb-2"
          >
            No reviews yet. Been here?
          </h2>
          <Link
            href={signInToReview}
            className="inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-brand-black underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-black/40"
          >
            Sign In to Write the First One
          </Link>
        </div>
      </section>
    )
  }

  const avg =
    entity.avg_rating ??
    (hasReviews
      ? entity.reviews.reduce((sum, r) => sum + r.rating, 0) / entity.reviews.length
      : null)

  const roundedAvg = avg !== null ? Math.round(avg * 10) / 10 : null

  return (
    <section aria-labelledby="reviews-heading" className="bg-white py-12 md:py-16">
      <div className="max-w-7xl mx-auto w-full px-4 md:px-6 lg:px-8">
        {/* Header — only shown when reviews exist */}
        {hasReviews && roundedAvg !== null && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div className="flex flex-col gap-1.5">
              <h2
                id="reviews-heading"
                className="font-headline text-[22px] md:text-[28px] text-brand-black"
              >
                Reviews
              </h2>
              <div className="flex items-center gap-2">
                <StarRow rating={Math.round(avg!)} size="md" />
                <span className="font-subhead font-semibold text-brand-black text-base">
                  {roundedAvg.toFixed(1)}
                </span>
                <span className="font-body text-sm text-charcoal-soft">
                  ({entity.review_count} {entity.review_count === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            </div>
            {entity.reviewCriteriaAverages.length > 0 && (
              <dl className="flex flex-wrap gap-x-6 gap-y-2 sm:justify-end">
                {entity.reviewCriteriaAverages.map((c) => (
                  <div key={c.name} className="flex items-center gap-1.5">
                    <dt className="font-body text-sm text-charcoal-soft">{c.name}</dt>
                    <dd className="inline-flex items-center gap-0.5 font-subhead text-sm font-semibold text-brand-black">
                      <Star className="size-3.5 fill-amber-gold text-amber" aria-hidden="true" />
                      {c.average.toFixed(1)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {/* Section heading when there are no reviews yet */}
        {!hasReviews && canReview && (
          <h2
            id="reviews-heading"
            className="font-headline text-[22px] md:text-[28px] text-brand-black mb-8"
          >
            Write the First Review
          </h2>
        )}

        {/* Review cards */}
        {hasReviews && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
            {entity.reviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                isOwner={isOwner}
                listingId={entity.id}
                replyHelp={replyHelp}
                canReply={canReply}
              />
            ))}
          </div>
        )}

        {/* Review submission form */}
        {canReview && (
          <div className="max-w-xl">
            {hasReviews && (
              <h3 className="font-headline text-lg text-brand-black mb-4">Share Your Experience</h3>
            )}
            {/* Behind a trigger on purpose — the form carries a Turnstile
                widget, and mounting it here made a captcha run on every listing
                page a signed-in visitor opened. See ReviewFormDisclosure.
                Keyed by listing id: the disclosure and the form under it hold
                client state (opened, draft text, action result) that must never
                outlive the listing it was created for. */}
            <ReviewFormDisclosure
              key={entity.id}
              listingId={entity.id}
              listingName={entity.name}
              criteria={entity.reviewCriteria}
              hasReviews={hasReviews}
            />
          </div>
        )}

        {/* Ticket 478: this spot used to go blank once you had reviewed the
            place. It stays even when your review isn't among the latest shown. */}
        {ownReview && !isOwner && (
          <div className="flex max-w-xl flex-col items-start gap-2 rounded-xl border border-charcoal/10 bg-white p-5">
            <h3 className="font-subhead text-base font-semibold text-brand-black">
              You Reviewed This Place
            </h3>
            <p className="font-body text-sm text-charcoal-soft">
              {longDate(ownReview.createdAt)} · {ownReviewLine(ownReview.rating)}
            </p>
            <p className="font-body text-base text-charcoal">Been back? Tell people what changed.</p>
            <Link href={writeUpdateHref(ownReview.id)} className={`${BTN_PRIMARY} mt-1`}>
              Add an Update
            </Link>
          </div>
        )}

        {/* Ticket 370: signed-out visitors used to lose the way to review once
            a listing had reviews. */}
        {!userId && hasReviews && (
          <Link
            href={signInToReview}
            className="inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-brand-black underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-black/40"
          >
            Sign In to Write a Review
          </Link>
        )}
      </div>
    </section>
  )
}
