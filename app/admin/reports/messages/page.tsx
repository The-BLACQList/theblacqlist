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
import { MessagingSuspensionActions } from '@/components/admin/MessagingSuspensionActions'
import { REPORT_REASON_LABELS, type ReportReason } from '@/lib/messaging/constants'
import { formatMessageTime } from '@/lib/messaging/format'
import { isUuid } from '@/lib/messaging/rules'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Message Reports' }

const PATH = '/admin/reports/messages'
const PAGE_SIZE = 25
/** Messages shown before and after the reported one. */
const CONTEXT_BEFORE = 3
const CONTEXT_AFTER = 2

const STATUS_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
] as const

interface ReportDetails {
  conversationId: string | null
  messageId: string | null
  listingId: string | null
  reportedUserId: string | null
  reporterRole: string | null
  reason: string | null
  note: string | null
}

function readDetails(raw: unknown): ReportDetails {
  const d = (raw ?? {}) as Record<string, unknown>
  const id = (v: unknown) => (isUuid(v) ? v : null)
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
  return {
    conversationId: id(d.conversation_id),
    messageId: id(d.message_id),
    listingId: id(d.listing_id),
    reportedUserId: id(d.reported_user_id),
    reporterRole: str(d.reporter_role),
    reason: str(d.reason),
    note: str(d.note),
  }
}

type ContextMessage = { id: string; sender_user_id: string | null; body: string; created_at: string }

/**
 * The reported message with a few either side, or the latest few when the
 * report is about the person. Admin-only, via the service client.
 */
async function loadContext(
  service: ReturnType<typeof createServiceClient>,
  conversationId: string,
  messageId: string | null
): Promise<ContextMessage[]> {
  const cols = 'id, sender_user_id, body, created_at'
  if (messageId) {
    const { data: target } = await service
      .from('messages')
      .select(cols)
      .eq('id', messageId)
      .eq('conversation_id', conversationId)
      .maybeSingle()
    if (target) {
      const [before, after] = await Promise.all([
        service
          .from('messages')
          .select(cols)
          .eq('conversation_id', conversationId)
          .lt('created_at', target.created_at)
          .order('created_at', { ascending: false })
          .limit(CONTEXT_BEFORE),
        service
          .from('messages')
          .select(cols)
          .eq('conversation_id', conversationId)
          .gt('created_at', target.created_at)
          .order('created_at', { ascending: true })
          .limit(CONTEXT_AFTER),
      ])
      return [...(before.data ?? []).reverse(), target, ...(after.data ?? [])]
    }
  }
  const { data } = await service
    .from('messages')
    .select(cols)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(CONTEXT_BEFORE + CONTEXT_AFTER + 1)
  return (data ?? []).reverse()
}

/** By ID, never by name or email (data-privacy.md). */
function shortId(id: string | null) {
  return id ? `${id.slice(0, 8)}…` : 'unknown'
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminMessageReportsPage({ searchParams }: PageProps) {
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
    .eq('queue_type', 'message_report')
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
        .eq('queue_type', 'message_report')
        .eq('status', s)
  )

  const reports = (items ?? []).map((item) => ({ ...item, d: readDetails(item.details) }))
  const listingIds = [...new Set(reports.map((r) => r.d.listingId).filter((v): v is string => !!v))]
  const reportedIds = [
    ...new Set(reports.map((r) => r.d.reportedUserId).filter((v): v is string => !!v)),
  ]

  const [listingsRes, suspensionsRes, contexts] = await Promise.all([
    listingIds.length
      ? service.from('listings').select('id, name').in('id', listingIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    reportedIds.length
      ? service.from('messaging_suspensions').select('user_id').in('user_id', reportedIds)
      : Promise.resolve({ data: [] as { user_id: string }[] }),
    Promise.all(
      reports.map((r) =>
        r.d.conversationId ? loadContext(service, r.d.conversationId, r.d.messageId) : []
      )
    ),
  ])
  const listingNames = new Map((listingsRes.data ?? []).map((l) => [l.id, l.name]))
  const suspended = new Set((suspensionsRes.data ?? []).map((s) => s.user_id))

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: '/admin/reports', label: 'Reports & Corrections' }}
        eyebrow={queueEyebrow()}
        title="Message Reports"
        sub="Reports from customers and business owners about in-app messages."
        plain={{ back: 'tight', title: 'font-headline text-2xl text-brand-black mt-1' }}
      />

      <QueueTabs hints={MOVE_KEYS}>
        <AdminTabs
          label="Message Report Status"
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
            plain={`No ${status} message reports.`}
          />
        ) : (
          <ul className="space-y-4 look-new:m-0 look-new:list-none look-new:p-0">
            {reports.map((r, i) => {
              const { d } = r
              const isSuspended = d.reportedUserId ? suspended.has(d.reportedUserId) : false
              const open = r.status === 'pending' || r.status === 'assigned'
              const context = contexts[i] ?? []
              const place = (d.listingId && listingNames.get(d.listingId)) ?? 'unknown business'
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
                      {isSuspended && <StatusPill status="messaging_suspended" plain={CHIP_NOTE} />}
                    </>
                  }
                  meta={
                    <>
                      <p className={CELL.text}>
                        {d.messageId ? 'One message' : 'The person'} · about {place} ·
                        {formatMessageTime(r.created_at)}
                      </p>
                      <p className={CELL.machine}>
                        Reporter {shortId(r.submitted_by)}{' '}
                        <span className="look-new:hidden">
                          ({d.reporterRole ?? 'unknown'}) → reported
                        </span>
                        <span className="hidden look-new:inline">
                          · {d.reporterRole ?? 'unknown'} · Reported
                        </span>{' '}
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
                      {(open || isSuspended) && (
                        <MessagingSuspensionActions
                          queueId={r.id}
                          reportedUserId={d.reportedUserId}
                          suspended={isSuspended}
                          name={shortId(d.reportedUserId)}
                        />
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

                  {context.length > 0 && (
                    <ol
                      className="space-y-1.5 rounded-lg border border-charcoal/8 px-3 py-2.5 look-new:rounded-xl look-new:border-[#E7E6EB] look-new:p-4"
                      aria-label="Conversation context"
                    >
                      {context.map((m) => {
                        const fromReported = m.sender_user_id === d.reportedUserId
                        const isTarget = m.id === d.messageId
                        return (
                          <li
                            key={m.id}
                            className={cn(
                              'rounded-md px-2 py-1.5',
                              isTarget &&
                                'bg-amber-50 ring-1 ring-amber-gold/40 look-new:bg-[#F4F4F7] look-new:ring-[#85838A]'
                            )}
                          >
                            <p className={CELL.machine}>
                              {fromReported ? 'Reported user' : 'Reporter'} ·{' '}
                              {formatMessageTime(m.created_at)}
                              {isTarget && ' · reported message'}
                            </p>
                            <p className="font-body text-sm text-brand-black whitespace-pre-wrap break-words look-new:text-base look-new:text-ink">
                              {m.body}
                            </p>
                          </li>
                        )
                      })}
                    </ol>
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
