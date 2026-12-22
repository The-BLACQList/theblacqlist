import Link from 'next/link'
import type { Metadata } from 'next'

import { actionName } from '@/components/account/refresh/look'
import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminEmpty, AdminPager, AdminReviewCard, AdminTabs } from '@/components/admin/AdminKit'
import { CELL, CHIP_ALERT, CHIP_NOTE, EVIDENCE, TAG } from '@/components/admin/adminClasses'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import {
  QueueRows,
  QueueTabs,
  queueCounts,
  queueEyebrow,
} from '@/components/admin/refresh/QueueShell'
import { MOVE_KEYS } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { QueueItemActions } from '@/components/admin/QueueItemActions'
import { RemoveReviewContentForm } from '@/components/admin/RemoveReviewContentForm'
import { REPORT_REASON_LABELS, type ReportReason } from '@/lib/messaging/constants'
import { formatMessageTime } from '@/lib/messaging/format'
import { isUuid } from '@/lib/messaging/rules'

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
  const {
    data: items,
    count,
    error,
  } = await service
    .from('moderation_queue')
    .select('id, status, priority, created_at, details, submitted_by', { count: 'exact' })
    .eq('queue_type', 'review_report')
    .eq('status', status)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: true })
    .range(offset, offset + PAGE_SIZE - 1)
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE)

  const counts = await queueCounts(
    STATUS_TABS.map((t) => t.value),
    (s) =>
      service
        .from('moderation_queue')
        .select('id', { count: 'exact', head: true })
        .eq('queue_type', 'review_report')
        .eq('status', s)
  )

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
      <PageHeader
        back={{ href: '/admin/reports', label: 'Reports & Corrections' }}
        eyebrow={queueEyebrow()}
        title="Review Reports"
        sub="Reports about published reviews and owner replies."
        plain={{ back: 'tight', title: 'font-headline text-2xl text-brand-black mt-1' }}
      />

      <QueueTabs hints={MOVE_KEYS}>
        <AdminTabs
          label="Review Report Status"
          current={`${PATH}?status=${status}`}
          tabs={STATUS_TABS.map(({ value, label }) => ({
            label,
            href: `${PATH}?status=${value}`,
            count: counts[value],
          }))}
        />
      </QueueTabs>

      <QueueRows>
        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-charcoal/10 bg-white px-6 py-4 font-body text-sm text-red-700 look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:text-base look-new:text-[#9E2A2A]"
          >
            Couldn&apos;t load reports. Refresh to try again.
          </p>
        ) : reports.length === 0 ? (
          <AdminEmpty
            title={`No ${STATUS_TABS.find((t) => t.value === status)?.label ?? ''} Reports`}
            plain={`No ${status} review reports.`}
          />
        ) : (
          <ul className="space-y-4 look-new:m-0 look-new:list-none look-new:p-0">
            {reports.map((r) => {
              const { d } = r
              const review = d.reviewId ? reviews.get(d.reviewId) : undefined
              const open = r.status === 'pending' || r.status === 'assigned'
              const isReply = d.target === 'reply'
              const place = review?.listings?.name ?? 'unknown business'
              const stillUp = isReply
                ? Boolean(review?.owner_response)
                : review?.status === 'published'
              return (
                <AdminReviewCard
                  key={r.id}
                  plain={{
                    card: 'rounded-xl border border-charcoal/10 bg-white p-4 space-y-3',
                    row: 'flex flex-wrap items-start justify-between gap-3',
                    lead: 'space-y-1',
                  }}
                  pills={
                    <>
                      <span className={TAG}>
                        {d.reason
                          ? (REPORT_REASON_LABELS[d.reason as ReportReason] ?? d.reason)
                          : 'No reason'}
                      </span>
                      {r.priority >= 2 && (
                        <StatusPill status="high_priority" kind="no" plain={CHIP_ALERT} />
                      )}
                      <AdminStatusBadge status={r.status} />
                      {!stillUp && <StatusPill status="already_down" plain={CHIP_NOTE} />}
                    </>
                  }
                  meta={
                    <>
                      <p className={CELL.text}>
                        {isReply ? 'Owner reply' : 'Review'} on {place} ·
                        {formatMessageTime(r.created_at)}
                      </p>
                      <p className={CELL.machine}>
                        Reporter {shortId(r.submitted_by)}{' '}
                        <span className="look-new:hidden">→ reported</span>
                        <span className="hidden look-new:inline">· Reported</span>{' '}
                        {shortId(d.reportedUserId)}
                      </p>
                    </>
                  }
                  actions={
                    <div className="flex items-center gap-3 look-new:flex-wrap">
                      {open && (
                        <QueueItemActions
                          queueId={r.id}
                          revalidatePath={PATH}
                          name={`Report About ${place}`}
                        />
                      )}
                      {d.reviewId && (
                        <Link
                          href={`/admin/reviews/${d.reviewId}`}
                          aria-label={actionName('Open Review', place)}
                          className={CELL.link}
                        >
                          Open Review
                        </Link>
                      )}
                      {d.reportedUserId && (
                        <Link
                          href={`/admin/users/${d.reportedUserId}${open ? `?queue=${r.id}` : ''}`}
                          aria-label={actionName('Restrict or Ban', shortId(d.reportedUserId))}
                          className={CELL.danger}
                        >
                          Restrict or Ban
                        </Link>
                      )}
                    </div>
                  }
                >
                  {d.note && <p className={EVIDENCE}>{d.note}</p>}

                  {review && (
                    <div className="rounded-lg border border-charcoal/8 px-3 py-2.5 look-new:rounded-xl look-new:border-[#E7E6EB] look-new:p-4 space-y-1">
                      {isReply ? (
                        <p className="font-body text-sm text-brand-black whitespace-pre-wrap break-words look-new:text-base look-new:text-ink">
                          {review.owner_response ?? (
                            <span className="italic text-charcoal-faint look-new:text-charcoal">
                              Reply already removed.
                            </span>
                          )}
                        </p>
                      ) : (
                        <>
                          {review.title && (
                            <p className="font-subhead text-sm font-semibold text-brand-black">
                              {review.title}
                            </p>
                          )}
                          <p className="font-body text-sm text-brand-black whitespace-pre-wrap break-words look-new:text-base look-new:text-ink">
                            {review.body ?? (
                              <span className="italic text-charcoal-faint look-new:text-charcoal">
                                No written text.
                              </span>
                            )}
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  {open && stillUp && d.reviewId && (
                    <RemoveReviewContentForm
                      reviewId={d.reviewId}
                      target={d.target}
                      queueId={r.id}
                    />
                  )}
                </AdminReviewCard>
              )
            })}
          </ul>
        )}
      </QueueRows>

      <AdminPager
        page={pageNum}
        pages={totalPages}
        total={count}
        href={(page) => `${PATH}?status=${status}&page=${page}`}
        plain="quiet"
      />
    </div>
  )
}
