import Link from 'next/link'
import type { Metadata } from 'next'

import { actionName } from '@/components/account/refresh/look'
import { requireAdmin } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { CELL, TAG } from '@/components/admin/adminClasses'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import {
  QueueRows,
  QueueTabs,
  queueCounts,
  queueEyebrow,
} from '@/components/admin/refresh/QueueShell'
import { MOVE_KEYS } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { QueueItemActions } from '@/components/admin/QueueItemActions'
import { RemoveReportedPhotoAction } from '@/components/admin/RemoveReportedPhotoAction'
import { ISSUE_LABELS, type CorrectionIssueType } from '@/lib/constants/corrections'
import { PHOTO_REPORT_QUEUE_TYPE, photoReportReasonLabel } from '@/lib/media/realPhotos'

export const metadata: Metadata = { title: 'Reports & Corrections' }

// The queue-type-specific payload written by submitCorrectionAction. Read
// defensively: rows created before 20260828000000_moderation_queue_details.sql
// have `details` NULL, and flagged_listing rows carry a different shape.
interface CorrectionDetails {
  issue_types?: unknown
  notes?: unknown
}

function readCorrectionDetails(raw: unknown): { issues: string[]; notes: string | null } {
  const d = (raw ?? {}) as CorrectionDetails
  const issues = Array.isArray(d.issue_types)
    ? d.issue_types
        .filter((t): t is string => typeof t === 'string')
        .map((t) => ISSUE_LABELS[t as CorrectionIssueType] ?? t)
    : []
  return { issues, notes: typeof d.notes === 'string' && d.notes ? d.notes : null }
}

// Ticket 300: a visitor's Report This Photo. details = { media_id, reason, note }.
function readPhotoReport(raw: unknown): { mediaId: string | null; reason: string; note: string | null } {
  const d = (raw ?? {}) as { media_id?: unknown; reason?: unknown; note?: unknown }
  return {
    mediaId: typeof d.media_id === 'string' ? d.media_id : null,
    reason: photoReportReasonLabel(d.reason),
    note: typeof d.note === 'string' && d.note ? d.note : null,
  }
}

const TYPE_LABELS: Record<string, string> = {
  correction: 'Correction',
  flagged_listing: 'Flagged listing',
  [PHOTO_REPORT_QUEUE_TYPE]: 'Photo report',
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

interface PageProps {
  searchParams: Promise<{ status?: string; type?: string; page?: string }>
}

/** The two links to the other report queues. */
const MORE =
  'font-subhead text-xs font-semibold text-brand-black underline underline-offset-2 hover:text-charcoal look-new:m-0 look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-sm look-new:text-amber look-new:no-underline look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline'

export default async function AdminReportsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status = 'pending', type = 'all', page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  const limit = 25
  const offset = (pageNum - 1) * limit

  const serviceClient = createServiceClient()

  let query = serviceClient
    .from('moderation_queue')
    .select(
      'id, queue_type, status, entity_id, entity_type, priority, created_at, details, submitted_by',
      { count: 'exact' }
    )
    .in('queue_type', ['correction', 'flagged_listing', PHOTO_REPORT_QUEUE_TYPE])
    .eq('status', status)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: true })
    .range(offset, offset + limit - 1)

  if (type !== 'all') {
    query = query.eq('queue_type', type)
  }

  const { data: items, count } = await query
  const totalPages = Math.ceil((count ?? 0) / limit)

  // Join listing names for each queue item
  const entityIds = (items ?? []).map((i) => i.entity_id)
  const listingMap: Record<string, { name: string; slug: string }> = {}
  if (entityIds.length > 0) {
    const { data: listings } = await serviceClient
      .from('listings')
      .select('id, name, slug')
      .in('id', entityIds)
    for (const l of listings ?? []) {
      listingMap[l.id] = { name: l.name, slug: l.slug }
    }
  }

  // The reported photos themselves (ticket 300). A photo already removed
  // simply has no row here and shows as "Photo already removed".
  const reportedMediaIds = (items ?? [])
    .filter((i) => i.queue_type === PHOTO_REPORT_QUEUE_TYPE)
    .map((i) => readPhotoReport(i.details).mediaId)
    .filter((id): id is string => id !== null)
  const photoMap: Record<string, string> = {}
  if (reportedMediaIds.length > 0) {
    const { data: photos } = await serviceClient
      .from('media_attachments')
      .select('id, file_path')
      .in('id', reportedMediaIds)
    const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/listing-media`
    for (const p of photos ?? []) photoMap[p.id] = `${base}/${p.file_path}`
  }

  const STATUS_TABS = [
    { value: 'pending', label: 'Pending' },
    { value: 'assigned', label: 'Assigned' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'dismissed', label: 'Dismissed' },
  ]

  const TYPE_TABS = [
    { value: 'all', label: 'All Types' },
    { value: 'correction', label: 'Corrections' },
    { value: 'flagged_listing', label: 'Flagged Listings' },
    { value: PHOTO_REPORT_QUEUE_TYPE, label: 'Photo Reports' },
  ]

  const counts = await queueCounts(
    STATUS_TABS.map((t) => t.value),
    (s) =>
      serviceClient
        .from('moderation_queue')
        .select('id', { count: 'exact', head: true })
        .in(
          'queue_type',
          type === 'all' ? ['correction', 'flagged_listing', PHOTO_REPORT_QUEUE_TYPE] : [type]
        )
        .eq('status', s)
  )

  const statusLabel = STATUS_TABS.find((t) => t.value === status)?.label ?? ''
  const rows = (items ?? []).map((item) => {
    const isPhoto = item.queue_type === PHOTO_REPORT_QUEUE_TYPE
    const photo = isPhoto ? readPhotoReport(item.details) : null
    const { issues, notes } = photo
      ? { issues: [photo.reason], notes: photo.note }
      : readCorrectionDetails(item.details)
    return {
      item,
      listing: listingMap[item.entity_id],
      isPhoto,
      photoSrc: photo?.mediaId ? (photoMap[photo.mediaId] ?? null) : null,
      issues,
      notes,
      hasReport: issues.length > 0 || notes !== null,
    }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={queueEyebrow()}
        title="Reports & Corrections"
        sub="Handle user-submitted correction requests, flagged listings and photo reports."
        plain={{ meta: 'block look-new:flex look-new:gap-6' }}
        meta={
          <>
            {isFeatureEnabled('messaging') && (
              <Link href="/admin/reports/messages" className={`inline-block mt-2 ${MORE}`}>
                Message Reports →
              </Link>
            )}
            <Link href="/admin/reports/reviews" className={`inline-block mt-2 ml-4 ${MORE}`}>
              Review Reports →
            </Link>
          </>
        }
      />

      <QueueTabs hints={MOVE_KEYS}>
        <AdminTabs
          label="Report Status"
          current={`/admin/reports?status=${status}&type=${type}`}
          tabs={STATUS_TABS.map(({ value, label }) => ({
            label,
            href: `/admin/reports?status=${value}&type=${type}`,
            count: counts[value],
          }))}
        />
      </QueueTabs>

      <AdminTabs
        label="Report Type"
        current={`/admin/reports?status=${status}&type=${type}`}
        tabs={TYPE_TABS.map(({ value, label }) => ({
          label,
          href: `/admin/reports?status=${status}&type=${value}`,
        }))}
        plain={{
          list: 'flex gap-2',
          tab: 'px-3 py-1 rounded-full border font-subhead text-xs font-semibold',
          on: 'bg-brand-black text-white border-brand-black',
          off: 'border-charcoal/15 text-charcoal-soft hover:border-charcoal/30 hover:text-brand-black',
        }}
      />

      <QueueRows>
        {!items || items.length === 0 ? (
          <AdminEmpty
            title={`No ${statusLabel} Reports`}
            plain={`No ${status} ${type !== 'all' ? type.replace('_', ' ') : ''} reports found.`}
          />
        ) : (
          <AdminTable
            caption={`${statusLabel} Reports`}
            rows={rows}
            rowKey={({ item }) => item.id}
            rowClass={({ hasReport }) => (hasReport ? 'border-b-0' : '')}
            columns={[
              {
                key: 'listing',
                head: 'Listing',
                rowHeader: true,
                cell: ({ item, listing }) => (
                  <>
                    <p className={CELL.name}>{listing?.name ?? 'Unknown listing'}</p>
                    <p className={CELL.id}>{item.entity_id.slice(0, 8)}…</p>
                  </>
                ),
              },
              {
                key: 'type',
                head: 'Type',
                hideBelow: 'md',
                cell: ({ item }) => (
                  <span className="font-subhead text-xs text-charcoal-soft look-new:text-sm look-new:text-charcoal">
                    {TYPE_LABELS[item.queue_type] ?? statusWord(item.queue_type)}
                  </span>
                ),
              },
              {
                key: 'status',
                head: 'Status',
                cell: ({ item }) => <AdminStatusBadge status={item.status} />,
              },
              {
                key: 'submitted',
                head: 'Submitted',
                hideBelow: 'md',
                cell: ({ item }) => (
                  <span className={CELL.text}>{formatDate(item.created_at)}</span>
                ),
              },
            ]}
            action={{
              head: 'Action',
              cell: ({ item, listing, isPhoto, photoSrc }) => (
                <div className="flex items-center justify-end gap-2 look-new:gap-4 look-new:max-md:flex-wrap look-new:max-md:justify-start">
                  {listing && (
                    <Link
                      href={`/admin/entities/${item.entity_id}`}
                      aria-label={actionName('View Listing', listing.name)}
                      className="font-subhead text-xs font-semibold text-charcoal-soft hover:text-brand-black look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-sm look-new:text-amber look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline"
                    >
                      View Listing
                    </Link>
                  )}
                  {(status === 'pending' || status === 'assigned') && isPhoto && photoSrc && (
                    <RemoveReportedPhotoAction
                      queueId={item.id}
                      name={listing?.name ?? 'Unknown listing'}
                    />
                  )}
                  {status === 'pending' || status === 'assigned' ? (
                    <QueueItemActions
                      queueId={item.id}
                      revalidatePath="/admin/reports"
                      name={`${listing?.name ?? 'Unknown listing'} Report`}
                    />
                  ) : null}
                </div>
              ),
            }}
            detail={({ item, isPhoto, photoSrc, issues, notes, hasReport }) =>
              // What the reporter actually selected and wrote. Its own row, not
              // the Listing cell, because notes run to 500 characters and would
              // crush the column. Absent for rows submitted before the details
              // column existed, and for flagged_listing rows.
              hasReport && (
                <div className="rounded-lg bg-[#f9f9fb] border border-charcoal/8 px-3 py-2.5 look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-[#F4F4F7] look-new:p-4">
                  {isPhoto && (
                    <div className="mb-2">
                      {photoSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail, any storage host
                        <img
                          src={photoSrc}
                          alt="The reported photo"
                          className="h-28 w-auto max-w-full rounded-md border border-charcoal/10 object-cover"
                        />
                      ) : (
                        <p className={CELL.text}>Photo already removed.</p>
                      )}
                    </div>
                  )}
                  {issues.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5 mb-2">
                      {issues.map((label) => (
                        <li key={label} className={TAG}>
                          {label}
                        </li>
                      ))}
                    </ul>
                  )}
                  {notes && (
                    <p className="font-body text-sm text-charcoal whitespace-pre-wrap look-new:break-words look-new:text-base look-new:text-ink">
                      {notes}
                    </p>
                  )}
                  {/* By ID, never by name or email — see data-privacy.md. */}
                  <p className={`mt-2 ${CELL.machine}`}>
                    {item.submitted_by
                      ? `Reported by ${item.submitted_by.slice(0, 8)}…`
                      : 'Reported anonymously'}
                  </p>
                </div>
              )
            }
            footer={
              <AdminPager
                page={pageNum}
                pages={totalPages}
                total={count}
                href={(page) => `/admin/reports?status=${status}&type=${type}&page=${page}`}
              />
            }
          />
        )}
      </QueueRows>
    </div>
  )
}
