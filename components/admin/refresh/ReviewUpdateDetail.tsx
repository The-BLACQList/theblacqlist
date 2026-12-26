import { notFound } from 'next/navigation'
import Link from 'next/link'

import { AdminRow } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { RemoveReviewContentForm } from '@/components/admin/RemoveReviewContentForm'
import { TEXT_LINK } from '@/components/admin/refresh/buttons'
import { shortDate } from '@/components/admin/refresh/ClaimsNew'
import { MoveBack, ReviewUpdateDecide } from '@/components/admin/refresh/Decide'
import { History, type HistoryItem } from '@/components/admin/refresh/History'
import { Card } from '@/components/signed-in/kit/Card'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { Tag } from '@/components/signed-in/kit/Tag'
import { nextWaitingId } from '@/lib/admin/reviewQueue'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { buildEntityUrl } from '@/lib/listings/url'
import { isUuid } from '@/lib/messaging/rules'
import { createServiceClient } from '@/lib/supabase/server'

const LONG = 'm-0 whitespace-pre-wrap break-words font-body text-base text-ink'
const NOTE = 'm-0 font-body text-base text-charcoal'

/** Ticket 478: one update, with the first review under it and the decision beside. */
export async function ReviewUpdateDetail({ id }: { id: string }) {
  if (!isUuid(id)) notFound()
  const db = createServiceClient()
  const { data: update } = await db
    .from('review_updates')
    .select(
      'id, status, body, rejection_reason, created_at, reviewed_at, reviewed_by, owner_response, owner_responded_at, reviews!inner(id, status, rating, title, body, created_at, published_at, reviewer_user_id, listings(id, name, slug, entity_type, owner_user_id, cities(slug)))'
    )
    .eq('id', id)
    .maybeSingle()
  if (!update) notFound()

  const review = update.reviews as unknown as {
    id: string
    status: string
    rating: number
    title: string | null
    body: string | null
    created_at: string
    published_at: string | null
    reviewer_user_id: string | null
    listings: {
      id: string
      name: string
      slug: string | null
      entity_type: string
      owner_user_id: string | null
      cities: { slug: string } | null
    } | null
  }
  const page = review.listings
  const waiting = update.status === 'intake' || update.status === 'pending_approval'
  const reviewLive = review.status === 'published'
  const [labels, nextId] = await Promise.all([
    resolveUserLabels(db, [review.reviewer_user_id, update.reviewed_by]),
    waiting ? nextWaitingId(db, id, update.created_at) : null,
  ])
  const place = page?.name ?? 'Unknown Place'
  const who = review.reviewer_user_id
    ? (labels[review.reviewer_user_id] ?? UNKNOWN_USER_LABEL)
    : 'Anonymous'
  const admin = (update.reviewed_by && labels[update.reviewed_by]) || 'An admin'
  const href = page?.slug
    ? buildEntityUrl(page.entity_type, page.cities?.slug, page.slug)
    : page && `/admin/entities/${page.id}`

  const history: HistoryItem[] = [{ text: `${who} sent the update.`, at: update.created_at }]
  if (update.owner_response && update.owner_responded_at) {
    history.push({ text: 'The owner replied to the update.', at: update.owner_responded_at })
  }
  if (!waiting && update.reviewed_at) {
    history.push({ text: `${admin} ${update.status} it.`, at: update.reviewed_at })
  }
  history.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''))

  return (
    <div className="space-y-6">
      <PageHeader
        title={place}
        back={{ href: '/admin/reviews', label: 'Reviews' }}
        sub={`Update by ${who}. Sent ${shortDate(update.created_at)}.`}
        actions={
          <AdminStatusBadge status={update.status === 'intake' ? 'pending' : update.status} />
        }
        backRow
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-6">
          <Card
            title="The Update"
            titleId="update-title"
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
            <p className={LONG}>{update.body}</p>
          </Card>

          <Card
            title="The First Review"
            titleId="review-title"
            action={
              <Link
                href={`/admin/reviews/${review.id}`}
                aria-label={`Open Review: ${place}`}
                className={TEXT_LINK}
              >
                Open Review
              </Link>
            }
          >
            <div className="grid gap-4">
              <div className="flex flex-wrap gap-2">
                <Tag>{review.rating} of 5 Stars</Tag>
                <Tag>
                  {reviewLive
                    ? `Published ${shortDate(review.published_at ?? review.created_at)}`
                    : 'Not Live'}
                </Tag>
              </div>
              {review.title && (
                <h3 className="m-0 break-words font-subhead text-base font-semibold text-ink">
                  {review.title}
                </h3>
              )}
              <p className={LONG}>{review.body || 'Stars only, with no words.'}</p>
            </div>
          </Card>

          {update.owner_response && (
            <Card title="Owner Reply to the Update" titleId="reply-title">
              <div className="grid gap-4">
                <p className={LONG}>{update.owner_response}</p>
                <Disclosure label="Remove This Reply">
                  <RemoveReviewContentForm reviewId={review.id} target="update_reply" />
                </Disclosure>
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
              {update.owner_response && page?.owner_user_id && (
                <li>
                  <Link href={`/admin/users/${page.owner_user_id}`} className={TEXT_LINK}>
                    Restrict or Ban the Owner
                  </Link>
                </li>
              )}
            </ul>
            <Disclosure label="Update and User IDs">
              <dl className="m-0">
                <AdminRow label="Update ID" value={update.id} />
                <AdminRow label="Review ID" value={review.id} />
                <AdminRow label="User ID" value={review.reviewer_user_id} />
              </dl>
            </Disclosure>
          </Card>
        </div>

        {waiting ? (
          <ReviewUpdateDecide
            updateId={update.id}
            place={place}
            reviewLive={reviewLive}
            nextId={nextId}
          />
        ) : (
          <Card title="Decision" titleId="decision-title">
            <div className="grid gap-4">
              {update.rejection_reason && <p className={LONG}>Reason: {update.rejection_reason}</p>}
              {update.status === 'published' || update.status === 'rejected' ? (
                <>
                  <p className={NOTE}>
                    {update.status === 'rejected'
                      ? 'Moving this back lets you decide again.'
                      : reviewLive
                        ? 'This update is live. Moving it back hides it until you decide again.'
                        : 'The first review isn’t live, so this update is hidden too.'}
                  </p>
                  <MoveBack kind="review_update" id={update.id} from={update.status} place={place} />
                </>
              ) : (
                <p className={NOTE}>This update was taken down, so it is not on the page.</p>
              )}
              {update.status === 'published' && (
                <div className="border-t border-[#E7E6EB] pt-2">
                  <Disclosure label="Remove This Update">
                    <RemoveReviewContentForm reviewId={review.id} target="update" />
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
