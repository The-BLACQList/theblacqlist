import Link from 'next/link'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { getPendingCounts } from '@/lib/admin/pendingCounts'
import { getRecentDecisions } from '@/lib/admin/recentDecisions'
import { isFeatureEnabled } from '@/lib/env'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatCard } from '@/components/admin/AdminStatCard'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { AdminPendingAlert } from '@/components/admin/AdminPendingAlert'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { OverviewNew } from '@/components/admin/refresh/OverviewNew'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'

export const metadata: Metadata = { title: 'Overview' }

function formatRelativeDate(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

const QUEUE_TYPE_LABELS: Record<string, string> = {
  new_submission: 'New Entity',
  claim_review: 'Claim',
  verification: 'Verification',
  correction: 'Correction',
  review: 'Review',
  flagged_listing: 'Flagged Listing',
  order_case: 'Order Case',
}

function queueHref(item: { queue_type: string; entity_id: string }) {
  if (item.queue_type === 'new_submission') return `/admin/entities/${item.entity_id}`
  if (item.queue_type === 'claim_review') return `/admin/claims/${item.entity_id}`
  if (item.queue_type === 'verification') return `/admin/verification/${item.entity_id}`
  if (item.queue_type === 'order_case') return `/admin/marketplace/cases#case-${item.entity_id}`
  return '/admin/reports'
}

export default async function AdminOverviewPage() {
  const { user, role } = await requireAdmin()

  // Ticket 427: the new overview has its own shape, so it is its own component.
  if (isFeatureEnabled('signedInRefresh')) {
    const [counts, decisions] = await Promise.all([
      getPendingCounts(),
      getRecentDecisions(user.id),
    ])
    return <OverviewNew counts={counts} decisions={decisions} />
  }

  const serviceClient = createServiceClient()

  // The pending counts come from the same helper the sidebar reads, so the
  // stat card, the alert and the nav pill can never show three different
  // numbers. Only the recent-queue rows are fetched here.
  const [pending, { data: recentQueue }] = await Promise.all([
    getPendingCounts(),
    serviceClient
      .from('moderation_queue')
      .select('id, queue_type, entity_id, entity_type, created_at, status')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overview"
        sub={
          <>
            Signed in as {user.email} ·{' '}
            <span className="text-amber look-new:text-charcoal">
              {role === 'super_admin' ? 'Super Admin' : 'Admin'}
            </span>
          </>
        }
      />

      {/* Priority alert: the one thing a tester is waiting on. Renders
          nothing at zero (no empty "all clear" panel). */}
      <AdminPendingAlert count={pending.entities} />

      {/* Stat cards */}
      {/* Every queue that needs a decision, the same numbers the side menu
          shows (ticket 251 mockup "Waiting for You"). */}
      <section aria-labelledby="waiting-heading">
        <h2
          id="waiting-heading"
          className="font-headline text-lg text-brand-black mb-4 look-new:text-[20px] look-new:font-medium look-new:text-ink"
        >
          Waiting for You
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <AdminStatCard
            label="Pending Entities"
            count={pending.entities}
            href="/admin/entities"
            urgent
          />
          <AdminStatCard
            label="Pending Claims"
            count={pending.claims}
            href="/admin/claims"
            urgent
          />
          <AdminStatCard
            label="Pending Verification"
            count={pending.verifications}
            href="/admin/verification"
          />
          <AdminStatCard label="Pending Reviews" count={pending.reviews} href="/admin/reviews" />
          <AdminStatCard label="Reports & Flags" count={pending.reports} href="/admin/reports" />
          <AdminStatCard
            label="Pending Receipts"
            count={pending.receipts}
            href="/admin/receipts"
            urgent
          />
          <AdminStatCard
            label="Category Requests"
            count={pending.categoryRequests}
            href="/admin/category-requests"
          />
          <AdminStatCard label="New Feedback" count={pending.feedback} href="/admin/feedback" />
          <AdminStatCard
            label="New Tester Notes"
            count={pending.reflections}
            href="/admin/testers"
          />
        </div>
      </section>

      {/* Recent queue */}
      <div>
        <h2 className="font-headline text-lg text-brand-black mb-4 look-new:text-[20px] look-new:font-medium look-new:text-ink">
          Recent Queue Activity
        </h2>
        {!recentQueue || recentQueue.length === 0 ? (
          <AdminEmpty
            title="Nothing in the Queue"
            plain="All clear — no pending items in the queue."
            body="New submissions, claims and reports show up here."
            plainBox="rounded-xl border border-charcoal/10 bg-white px-6 py-10 text-center"
          />
        ) : (
          <AdminTable
            caption="Recent Queue Activity"
            showCaption={false}
            rows={recentQueue}
            rowKey={(item) => item.id}
            columns={[
              {
                key: 'type',
                head: 'Type',
                rowHeader: true,
                cell: (item) => (
                  <span className="font-subhead text-xs font-semibold text-brand-black look-new:text-sm look-new:text-ink">
                    {QUEUE_TYPE_LABELS[item.queue_type] ?? statusWord(item.queue_type)}
                  </span>
                ),
              },
              {
                key: 'entity',
                head: 'Entity ID',
                cellClass:
                  'font-mono text-xs text-charcoal-soft max-w-[160px] truncate look-new:text-charcoal',
                cell: (item) => item.entity_id,
              },
              {
                key: 'status',
                head: 'Status',
                cell: (item) => <AdminStatusBadge status={item.status} />,
              },
              {
                key: 'age',
                head: 'Age',
                cellClass: 'font-body text-xs text-charcoal-soft',
                cell: (item) => (
                  <Link
                    href={queueHref(item)}
                    className="text-amber hover:text-light-gold font-subhead font-semibold look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-sm look-new:hover:text-amber look-new:hover:underline"
                  >
                    {formatRelativeDate(item.created_at)} →
                  </Link>
                ),
              },
            ]}
          />
        )}
      </div>

      {/* Quick links */}
      <div>
        <h2 className="font-headline text-lg text-brand-black mb-4 look-new:text-[20px] look-new:font-medium look-new:text-ink">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {[
            { href: '/admin/entities', label: 'Review Pending Entities' },
            { href: '/admin/claims', label: 'Review Pending Claims' },
            { href: '/admin/verification', label: 'Verification Queue' },
            { href: '/admin/reviews', label: 'Review Moderation' },
            { href: '/admin/receipts', label: 'Receipt Approvals' },
            { href: '/admin/reports', label: 'Reports & Corrections' },
            { href: '/admin/analytics', label: 'Platform Analytics' },
          ].map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="rounded-xl border border-charcoal/10 bg-white px-4 py-3 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold/40 hover:text-amber transition-colors"
            >
              {label} →
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
