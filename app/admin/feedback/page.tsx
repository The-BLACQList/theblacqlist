import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { ProblemReportActions } from '@/components/admin/ProblemReportActions'
import {
  PROBLEM_REPORT_STATUSES,
  type ProblemReportStatus,
} from '@/lib/feedback/problem-report'
import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import {
  QueueRows,
  QueueTabs,
  queueCounts,
  queueEyebrow,
} from '@/components/admin/refresh/QueueShell'
import { MOVE_KEYS } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Feedback' }

// Where the Report a problem button lands (item 1 of the 2026-09-21 pre-invite
// list: "somewhere that is immediately actionable"). One status at a time,
// newest first, the whole report text inline so nothing needs a click to read,
// and the action row moves it along. The sidebar pill counts `new`.

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function isStatus(value: string): value is ProblemReportStatus {
  return (PROBLEM_REPORT_STATUSES as readonly string[]).includes(value)
}

const STATUS_TABS: { value: ProblemReportStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'triaged', label: 'Triaged' },
  { value: 'fixed', label: 'Fixed' },
  { value: 'dismissed', label: 'Dismissed' },
]

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  supporter: 'Supporter',
  admin: 'Admin',
  super_admin: 'Admin',
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminFeedbackPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status: rawStatus = 'new', page = '1' } = await searchParams
  const status: ProblemReportStatus = isStatus(rawStatus) ? rawStatus : 'new'

  const pageNum = Math.max(1, parseInt(page))
  const limit = 25
  const offset = (pageNum - 1) * limit

  const serviceClient = createServiceClient()

  const { data: reports, count } = await serviceClient
    .from('problem_reports')
    .select('id, user_id, role, page_path, user_agent, body, status, pr_ref, created_at', {
      count: 'exact',
    })
    .eq('status', status)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  const counts = await queueCounts(
    STATUS_TABS.map((t) => t.value),
    (s) =>
      serviceClient
        .from('problem_reports')
        .select('id', { count: 'exact', head: true })
        .eq('status', s)
  )

  const totalPages = Math.ceil((count ?? 0) / limit)
  const rows = reports ?? []

  // Reporter identity for the founder's eyes: email from auth, resolved at
  // render time (the table stores only the id). Failures degrade to the id
  // prefix rather than breaking the page. Same approach as /admin/testers.
  const emailMap: Record<string, string> = {}
  const reporterIds = [...new Set(rows.map((r) => r.user_id).filter((id): id is string => !!id))]
  await Promise.all(
    reporterIds.map(async (id) => {
      try {
        const { data } = await serviceClient.auth.admin.getUserById(id)
        if (data.user?.email) emailMap[id] = data.user.email
      } catch {
        // leave the fallback
      }
    })
  )
  const reporterLabel = (userId: string | null) => {
    if (!userId) return 'Deleted account'
    return emailMap[userId] ?? `${userId.slice(0, 8)}…`
  }

  const statusLabel = STATUS_TABS.find((t) => t.value === status)?.label ?? ''

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={queueEyebrow()}
        title="Feedback"
        sub="Problem reports sent from the Report a Problem button. Newest first."
      />

      {/* Status tabs */}
      <QueueTabs hints={MOVE_KEYS}>
        <AdminTabs
          label="Report Status"
          current={`/admin/feedback?status=${status}`}
          tabs={STATUS_TABS.map(({ value, label }) => ({
            label,
            href: `/admin/feedback?status=${value}`,
            count: counts[value],
          }))}
        />
      </QueueTabs>

      <QueueRows>
        {rows.length === 0 ? (
          <AdminEmpty
            title={`No ${statusLabel} Reports`}
            plain={
              status === 'new'
                ? 'No new reports. Anything a signed-in user sends from the Report a Problem button lands here.'
                : `No ${status} reports.`
            }
            body={
              status === 'new'
                ? 'Reports sent from the Report a Problem button show up here.'
                : undefined
            }
          />
        ) : (
          <AdminTable
            caption={`${statusLabel} Reports`}
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'report',
                head: 'Report',
                rowHeader: true,
                cell: (r) => (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-brand-black">{r.page_path}</span>
                      <AdminStatusBadge status={r.status} />
                      {r.pr_ref && (
                        <span className="font-mono text-xs text-charcoal-soft">{r.pr_ref}</span>
                      )}
                    </div>
                    <p className="mt-2 max-w-xl whitespace-pre-wrap font-body text-sm text-charcoal look-new:text-base look-new:font-normal look-new:text-ink">
                      {r.body}
                    </p>
                    {r.user_agent && (
                      <p
                        className="mt-2 max-w-xl truncate font-mono text-[11px] text-charcoal-faint look-new:text-xs look-new:font-normal look-new:text-charcoal"
                        title={r.user_agent}
                      >
                        {r.user_agent}
                      </p>
                    )}
                    <p className="mt-2 font-body text-xs text-charcoal-soft md:hidden look-new:hidden">
                      {reporterLabel(r.user_id)}
                      {r.role ? ` · ${ROLE_LABELS[r.role] ?? r.role}` : ''}
                      {` · ${formatDateTime(r.created_at)}`}
                    </p>
                  </>
                ),
              },
              {
                key: 'from',
                head: 'From',
                hideBelow: 'md',
                cell: (r) => (
                  <>
                    <p className="font-body text-xs text-charcoal look-new:font-subhead look-new:text-sm">
                      {reporterLabel(r.user_id)}
                    </p>
                    {r.role && (
                      <p className="font-subhead text-xs text-charcoal-soft mt-0.5 look-new:text-sm look-new:text-charcoal">
                        {ROLE_LABELS[r.role] ?? r.role}
                      </p>
                    )}
                  </>
                ),
              },
              {
                key: 'sent',
                head: 'Sent',
                hideBelow: 'lg',
                cell: (r) => (
                  <span className="font-body text-xs text-charcoal-soft whitespace-nowrap look-new:font-subhead look-new:text-sm look-new:text-charcoal">
                    {formatDateTime(r.created_at)}
                  </span>
                ),
              },
            ]}
            action={{
              head: 'Decide',
              cell: (r) => (
                <div className="flex justify-end look-new:max-md:justify-start">
                  <ProblemReportActions
                    reportId={r.id}
                    status={isStatus(r.status) ? r.status : 'new'}
                    prRef={r.pr_ref}
                    name={`Report on ${r.page_path}`}
                  />
                </div>
              ),
            }}
            plain={{ row: 'hover:bg-[#f9f9fb] transition-colors align-top' }}
          />
        )}
      </QueueRows>

      <AdminPager
        plain="below"
        page={pageNum}
        pages={totalPages}
        total={count}
        href={(n) => `/admin/feedback?status=${status}&page=${n}`}
      />
    </div>
  )
}
