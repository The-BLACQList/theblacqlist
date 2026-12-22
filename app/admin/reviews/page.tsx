import Link from 'next/link'
import type { Metadata } from 'next'
import { Star } from 'lucide-react'

import { isFeatureEnabled } from '@/lib/env'
import { requireAdmin } from '@/lib/admin/guard'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { ReviewsNew } from '@/components/admin/refresh/ReviewsNew'
import { CELL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Reviews' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`size-3 ${i < rating ? 'fill-amber-400 text-amber-400' : 'fill-none text-charcoal/20'}`}
          aria-hidden="true"
        />
      ))}
      <span className="ml-1 font-mono text-xs text-charcoal-soft">{rating}</span>
    </span>
  )
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminReviewsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status = 'intake', page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  if (isFeatureEnabled('signedInRefresh')) return <ReviewsNew status={status} page={pageNum} />
  const limit = 25
  const offset = (pageNum - 1) * limit

  const serviceClient = createServiceClient()

  const { data: reviews, count } = await serviceClient
    .from('reviews')
    .select('id, status, rating, title, body, created_at, reviewer_user_id, listings(name)', {
      count: 'exact',
    })
    .eq('status', status)
    .order('created_at', { ascending: true })
    .range(offset, offset + limit - 1)

  const totalPages = Math.ceil((count ?? 0) / limit)

  // Reviewer labels for the visible page: display_name → auth email, batched.
  const reviewerLabels = await resolveUserLabels(
    serviceClient,
    (reviews ?? []).map((r) => r.reviewer_user_id)
  )

  const STATUS_TABS = [
    { value: 'intake', label: 'Pending' },
    { value: 'published', label: 'Published' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'removed', label: 'Removed' },
  ]

  const statusLabel = STATUS_TABS.find((t) => t.value === status)?.label ?? ''
  const reviewRows = (reviews ?? []).map((review) => {
    const listing = review.listings as { name: string } | null
    const reviewerName = review.reviewer_user_id
      ? (reviewerLabels[review.reviewer_user_id] ?? UNKNOWN_USER_LABEL)
      : 'Anonymous'
    const excerpt = review.title ?? review.body ?? ''
    return { review, listing, reviewerName, excerpt }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review Moderation"
        sub="Approve or reject user-submitted reviews before they appear on listing pages."
      />

      {/* Status tabs */}
      <AdminTabs
        label="Review Status"
        current={`/admin/reviews?status=${status}`}
        tabs={STATUS_TABS.map(({ value, label }) => ({
          label,
          href: `/admin/reviews?status=${value}`,
        }))}
      />

      {/* Table */}
      {!reviews || reviews.length === 0 ? (
        <AdminEmpty
          title={`No ${statusLabel} Reviews`}
          plain={`No ${status === 'intake' ? 'pending' : status} reviews found.`}
        />
      ) : (
        <AdminTable
          caption={`${statusLabel} Reviews`}
          rows={reviewRows}
          rowKey={({ review }) => review.id}
          columns={[
            {
              key: 'reviewer',
              head: 'Reviewer',
              rowHeader: true,
              cell: ({ review, reviewerName }) => (
                <>
                  <p className={CELL.name}>{reviewerName}</p>
                  {review.reviewer_user_id && (
                    <p className={CELL.id}>{review.reviewer_user_id.slice(0, 8)}…</p>
                  )}
                </>
              ),
            },
            {
              key: 'business',
              head: 'Business',
              hideBelow: 'md',
              cell: ({ listing }) => <p className={CELL.name}>{listing?.name ?? '—'}</p>,
            },
            {
              key: 'rating',
              head: 'Rating',
              hideBelow: 'lg',
              cell: ({ review }) => <StarRating rating={review.rating} />,
            },
            {
              key: 'excerpt',
              head: 'Excerpt',
              hideBelow: 'lg',
              cellClass: 'max-w-xs',
              cell: ({ excerpt }) => (
                <p className="font-body text-xs text-charcoal-soft truncate">
                  {excerpt.length > 80 ? `${excerpt.slice(0, 80)}…` : excerpt || '—'}
                </p>
              ),
            },
            {
              key: 'status',
              head: 'Status',
              cell: ({ review }) => <AdminStatusBadge status={review.status} />,
            },
            {
              key: 'submitted',
              head: 'Submitted',
              hideBelow: 'md',
              cell: ({ review }) => (
                <span className={CELL.text}>{formatDate(review.created_at)}</span>
              ),
            },
          ]}
          action={{
            head: 'Review',
            cell: ({ review, listing, reviewerName }) => (
              <Link
                href={`/admin/reviews/${review.id}`}
                className={CELL.link}
                aria-label={`Review submission by ${reviewerName}${listing?.name ? ` for ${listing.name}` : ''}`}
              >
                Review →
              </Link>
            ),
          }}
          footer={
            <AdminPager
              page={pageNum}
              pages={totalPages}
              total={count}
              href={(n) => `/admin/reviews?status=${status}&page=${n}`}
            />
          }
        />
      )}
    </div>
  )
}
