import Link from 'next/link'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { QueueItemActions } from '@/components/admin/QueueItemActions'
import { RemoveReviewContentForm } from '@/components/admin/RemoveReviewContentForm'
import { REPORT_REASON_LABELS, type ReportReason } from '@/lib/messaging/constants'
import { formatMessageTime } from '@/lib/messaging/format'
import { isUuid } from '@/lib/messaging/rules'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Review Reports' }

const PATH = '/admin/reports/reviews'
const PAGE_SIZE = 25

const STATUS_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
] as const

interface ReportDetails {
  reviewId: string | null
  listingId: string | null
  target: 'review' | 'reply'
  reportedUserId: string | null
  reason: string | null
  note: string | null
}

function readDetails(raw: unknown): ReportDetails {
  const d = (raw ?? {}) as Record<string, unknown>
  const id = (v: unknown) => (isUuid(v) ? v : null)
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
  return {
    reviewId: id(d.review_id),
    listingId: id(d.listing_id),
    target: d.target === 'reply' ? 'reply' : 'review',
    reportedUserId: id(d.reported_user_id),
    reason: str(d.reason),
    note: str(d.note),
  }
}

/** By ID, never by name or email (data-privacy.md). */
function shortId(id: string | null) {
  return id ? `${id.slice(0, 8)}…` : 'unknown'
}

type ReviewRow = {
  id: string
  status: string
  title: string | null
  body: string | null
  rating: number
  owner_response: string | null
  listings: { name: string } | null
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

/**
 * Ticket 303. Reports on published reviews and owner replies. From here an
 * admin removes the one post, or opens the author's account to Restrict or
 * Ban. A report never changes anything on its own.
 */
export default async function AdminReviewReportsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const params = await searchParams
  const status = STATUS_TABS.some((t) => t.value === params.status) ? params.status! : 'pending'
  const pageNum = Math.max(1, parseInt(params.page ?? '1') || 1)
  const offset = (pageNum - 1) * PAGE_SIZE

  const service = createServiceClient()
  const { data: items, count, error } = await service
    .from('moderation_queue')
    .select('id, status, priority, created_at, details, submitted_by', { count: 'exact' })
    .eq('queue_type', 'review_report')
    .eq('status', status)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: true })
    .range(offset, offset + PAGE_SIZE - 1)
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE)

  const reports = (items ?? []).map((item) => ({ ...item, d: readDetails(item.details) }))
  const reviewIds = [...new Set(reports.map((r) => r.d.reviewId).filter((v): v is string => !!v))]
  const { data: reviewRows } = reviewIds.length
    ? await service
        .from('reviews')
        .select('id, status, title, body, rating, owner_response, listings(name)')
        .in('id', reviewIds)
    : { data: [] }
  const reviews = new Map(((reviewRows ?? []) as unknown as ReviewRow[]).map((r) => [r.id, r]))

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/reports" className="font-subhead text-xs font-semibold text-charcoal-soft hover:text-brand-black">
          ← Reports &amp; Corrections
        </Link>
        <h1 className="font-headline text-2xl text-brand-black mt-1">Review Reports</h1>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          Reports about published reviews and owner replies.
        </p>
      </div>

      <div className="flex gap-1 border-b border-charcoal/10">
        {STATUS_TABS.map(({ value, label }) => (
          <Link
            key={value}
            href={`${PATH}?status=${value}`}
            className={cn(
              'px-4 py-2 font-subhead text-sm font-semibold border-b-2 -mb-px transition-colors',
              status === value
                ? 'border-amber-gold text-amber'
                : 'border-transparent text-charcoal-soft hover:text-brand-black'
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-charcoal/10 bg-white px-6 py-4 font-body text-sm text-red-700">
          Couldn&apos;t load reports. Refresh to try again.
        </p>
      ) : reports.length === 0 ? (
        <div className="rounded-xl border border-charcoal/10 bg-white px-6 py-12 text-center">
          <p className="font-subhead text-sm text-charcoal-soft">No {status} review reports.</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {reports.map((r) => {
            const { d } = r
            const review = d.reviewId ? reviews.get(d.reviewId) : undefined
            const open = r.status === 'pending' || r.status === 'assigned'
            const isReply = d.target === 'reply'
            const stillUp = isReply ? Boolean(review?.owner_response) : review?.status === 'published'
            return (
              <li key={r.id} className="rounded-xl border border-charcoal/10 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-charcoal/15 px-2 py-0.5 font-subhead text-[11px] font-semibold text-charcoal">
                        {d.reason ? (REPORT_REASON_LABELS[d.reason as ReportReason] ?? d.reason) : 'No reason'}
                      </span>
                      {r.priority >= 2 && (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 font-subhead text-[11px] font-semibold text-red-700">
                          High Priority
                        </span>
                      )}
                      <AdminStatusBadge status={r.status} />
                      {!stillUp && (
                        <span className="rounded-full bg-charcoal/8 px-2 py-0.5 font-subhead text-[11px] font-semibold text-charcoal">
                          Already Down
                        </span>
                      )}
                    </div>
                    <p className="font-body text-xs text-charcoal-soft">
                      {isReply ? 'Owner reply' : 'Review'} on {review?.listings?.name ?? 'unknown business'} ·{' '}
                      {formatMessageTime(r.created_at)}
                    </p>
                    <p className="font-mono text-[11px] text-charcoal-faint">
                      Reporter {shortId(r.submitted_by)} → reported {shortId(d.reportedUserId)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {open && <QueueItemActions queueId={r.id} revalidatePath={PATH} />}
                    {d.reviewId && (
                      <Link
                        href={`/admin/reviews/${d.reviewId}`}
                        className="font-subhead text-xs font-semibold text-amber hover:text-light-gold"
                      >
                        Open Review
                      </Link>
                    )}
                    {d.reportedUserId && (
                      <Link
                        href={`/admin/users/${d.reportedUserId}${open ? `?queue=${r.id}` : ''}`}
                        className="font-subhead text-xs font-semibold text-red-700 hover:text-red-900"
                      >
                        Restrict or Ban
                      </Link>
                    )}
                  </div>
                </div>

                {d.note && (
                  <p className="rounded-lg bg-[#f9f9fb] border border-charcoal/8 px-3 py-2 font-body text-sm text-charcoal whitespace-pre-wrap">
                    {d.note}
                  </p>
                )}

                {review && (
                  <div className="rounded-lg border border-charcoal/8 px-3 py-2.5 space-y-1">
                    {isReply ? (
                      <p className="font-body text-sm text-brand-black whitespace-pre-wrap break-words">
                        {review.owner_response ?? <span className="italic text-charcoal-faint">Reply already removed.</span>}
                      </p>
                    ) : (
                      <>
                        {review.title && (
                          <p className="font-subhead text-sm font-semibold text-brand-black">{review.title}</p>
                        )}
                        <p className="font-body text-sm text-brand-black whitespace-pre-wrap break-words">
                          {review.body ?? <span className="italic text-charcoal-faint">No written text.</span>}
                        </p>
                      </>
                    )}
                  </div>
                )}

                {open && stillUp && d.reviewId && (
                  <RemoveReviewContentForm reviewId={d.reviewId} target={d.target} queueId={r.id} />
                )}
              </li>
            )
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="font-subhead text-xs text-charcoal-soft">
            Page {pageNum} of {totalPages}
          </p>
          <div className="flex gap-2">
            {pageNum > 1 && (
              <Link
                href={`${PATH}?status=${status}&page=${pageNum - 1}`}
                className="px-3 py-1.5 rounded-lg border border-charcoal/15 font-subhead text-xs font-semibold text-charcoal-soft hover:text-brand-black"
              >
                Previous
              </Link>
            )}
            {pageNum < totalPages && (
              <Link
                href={`${PATH}?status=${status}&page=${pageNum + 1}`}
                className="px-3 py-1.5 rounded-lg border border-charcoal/15 font-subhead text-xs font-semibold text-charcoal-soft hover:text-brand-black"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
