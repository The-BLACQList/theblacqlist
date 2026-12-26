import { notFound } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'

import { AdminRow } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { RemoveReviewContentForm } from '@/components/admin/RemoveReviewContentForm'
import { TEXT_LINK } from '@/components/admin/refresh/buttons'
import { shortDate } from '@/components/admin/refresh/ClaimsNew'
import { MoveBack, ReviewDecide } from '@/components/admin/refresh/Decide'
import { History, type HistoryItem } from '@/components/admin/refresh/History'
import { Card } from '@/components/signed-in/kit/Card'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { nextWaitingId, updateHref } from '@/lib/admin/reviewQueue'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { buildEntityUrl } from '@/lib/listings/url'
import { updatesForReviews } from '@/lib/reviews/updates'
import { createServiceClient } from '@/lib/supabase/server'

const LONG = 'm-0 whitespace-pre-wrap break-words font-body text-base text-ink'

/** Ticket 428: one review. The words first, the decision beside them. */
export async function ReviewDetailNew({ id }: { id: string }) {
  const db = createServiceClient()
  const [{ data: review }, { data: photoRows }] = await Promise.all([
    db
      .from('reviews')
      .select(
        'id, status, rating, title, body, visit_date, is_verified_purchase, rejection_reason, reviewed_at, created_at, reviewer_user_id, reviewed_by, owner_response, owner_responded_at, listings(id, name, slug, entity_type, owner_user_id, cities(slug))'
      )
      .eq('id', id)
      .maybeSingle(),
    db
      .from('media_attachments')
      .select('id, file_path')
      .eq('entity_type', 'review')
      .eq('entity_id', id)
      .order('created_at', { ascending: true }),
  ])
  if (!review) notFound()

  const page = review.listings as {
    id: string
    name: string
    slug: string | null
    entity_type: string
    owner_user_id: string | null
    cities: { slug: string } | null
  } | null
  const waiting = review.status === 'intake' || review.status === 'pending_approval'
  const [labels, nextId, updates] = await Promise.all([
    resolveUserLabels(db, [review.reviewer_user_id, review.reviewed_by]),
    waiting ? nextWaitingId(db, id, review.created_at) : null,
    updatesForReviews([id]),
  ])
  const update = updates?.get(id)
  const place = page?.name ?? 'Unknown Place'
  const who = review.reviewer_user_id
    ? (labels[review.reviewer_user_id] ?? UNKNOWN_USER_LABEL)
    : 'Anonymous'
  const admin = (review.reviewed_by && labels[review.reviewed_by]) || 'An admin'
  const photos = (photoRows ?? []).flatMap((p) => {
    const src = resolveMediaPath(p.file_path)
    return src ? [{ id: p.id, src }] : []
  })
  const href = page?.slug
    ? buildEntityUrl(page.entity_type, page.cities?.slug, page.slug)
    : page && `/admin/entities/${page.id}`

  const history: HistoryItem[] = [{ text: `${who} sent the review.`, at: review.created_at }]
  if (review.owner_response && review.owner_responded_at) {
    history.push({ text: 'The owner replied.', at: review.owner_responded_at })
  }
  if (!waiting && review.reviewed_at) {
    history.push({ text: `${admin} ${review.status} it.`, at: review.reviewed_at })
  }
  history.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''))

  return (
    <div className="space-y-6">
      <PageHeader
        title={place}
        back={{ href: '/admin/reviews', label: 'Reviews' }}
        sub={`Review by ${who}. Sent ${shortDate(review.created_at)}.`}
        actions={
          <AdminStatusBadge status={review.status === 'intake' ? 'pending' : review.status} />
        }
        backRow
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-6">
          <Card
            title="The Review"
            titleId="review-title"
            action={
              href && (
                <Link
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open Page: ${place}`}
                  className={TEXT_LINK}
                >
                  Open Page
                </Link>
              )
            }
          >
            <div className="grid gap-4">
              <div className="flex flex-wrap gap-2">
                <Tag>{review.rating} of 5 Stars</Tag>
                <Tag>{review.is_verified_purchase ? 'Verified Visit' : 'Visit Not Verified'}</Tag>
                {review.visit_date && (
                  // A plain date, so it is read as noon rather than the night before.
                  <Tag>Visited {shortDate(`${review.visit_date}T12:00:00`)}</Tag>
                )}
              </div>
              {review.title && (
                <h3 className="m-0 break-words font-subhead text-base font-semibold text-ink">
                  {review.title}
                </h3>
              )}
              <p className={LONG}>{review.body || 'Stars only, with no words.'}</p>
              {photos.length > 0 && (
                <ul className="m-0 flex list-none flex-wrap gap-3 p-0">
                  {photos.map((p, i) => (
                    <li key={p.id}>
                      <a
                        href={p.src}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground"
                      >
                        <Image
                          src={p.src}
                          alt={`Photo ${i + 1} from ${who}'s review of ${place}`}
                          width={112}
                          height={112}
                          className="size-28 rounded-xl border border-[#E7E6EB] object-cover"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          {review.owner_response && (
            <Card title="Owner Reply" titleId="reply-title">
              <div className="grid gap-4">
                <p className={LONG}>{review.owner_response}</p>
                <Disclosure label="Remove This Reply">
                  <RemoveReviewContentForm reviewId={review.id} target="reply" />
                </Disclosure>
              </div>
            </Card>
          )}

          {update && (
            <Card
              title="The Update"
              titleId="update-title"
              action={
                <Link
                  href={updateHref(update.id)}
                  aria-label={`Open Update: ${place}`}
                  className={TEXT_LINK}
                >
                  Open Update
                </Link>
              }
            >
              <div className="grid gap-4">
                <div className="flex flex-wrap gap-2">
                  <Tag>{update.status === 'intake' ? 'Pending' : statusWord(update.status)}</Tag>
                  <Tag>Sent {shortDate(update.created_at)}</Tag>
                </div>
                <p className={LONG}>{update.body}</p>
              </div>
            </Card>
          )}

          <History items={history} />

          <Card title="People" titleId="people-title">
            <ul className="m-0 grid list-none gap-1 p-0">
              {review.reviewer_user_id && (
                <li>
                  <Link href={`/admin/users/${review.reviewer_user_id}`} className={TEXT_LINK}>
                    Restrict or Ban the Reviewer
                  </Link>
                </li>
              )}
              {review.owner_response && page?.owner_user_id && (
                <li>
                  <Link href={`/admin/users/${page.owner_user_id}`} className={TEXT_LINK}>
                    Restrict or Ban the Owner
                  </Link>
                </li>
              )}
            </ul>
            <Disclosure label="Review and User IDs">
              <dl className="m-0">
                <AdminRow label="Review ID" value={review.id} />
                <AdminRow label="User ID" value={review.reviewer_user_id} />
              </dl>
            </Disclosure>
          </Card>
        </div>

        {waiting ? (
          <ReviewDecide
            reviewId={review.id}
            place={place}
            hasPhotos={photos.length > 0}
            nextId={nextId}
          />
        ) : (
          <Card title="Decision" titleId="decision-title">
            <div className="grid gap-4">
              {review.rejection_reason && <p className={LONG}>Reason: {review.rejection_reason}</p>}
              {review.status === 'published' || review.status === 'rejected' ? (
                <>
                  <p className="m-0 font-body text-base text-charcoal">
                    {review.status === 'published'
                      ? `This is live on the page. Moving it back hides it${update?.status === 'published' ? ' and its update' : ''} until you decide again.`
                      : 'Moving this back lets you decide again.'}
                  </p>
                  <MoveBack kind="review" id={review.id} from={review.status} place={place} />
                </>
              ) : (
                <p className="m-0 font-body text-base text-charcoal">
                  This review was taken down, so it is not on the page.
                </p>
              )}
              {review.status === 'published' && (
                <div className="border-t border-[#E7E6EB] pt-2">
                  <Disclosure label="Remove This Review">
                    <RemoveReviewContentForm reviewId={review.id} target="review" />
                  </Disclosure>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
