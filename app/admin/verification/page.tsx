import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { CELL } from '@/components/admin/adminClasses'
import {
  QueueRows,
  QueueTabs,
  queueCounts,
  queueEyebrow,
  ReviewLink,
} from '@/components/admin/refresh/QueueShell'
import { OPEN_KEYS } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Verification' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminVerificationPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status = 'pending', page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  const limit = 25
  const offset = (pageNum - 1) * limit

  const serviceClient = createServiceClient()

  const { data: items, count } = await serviceClient
    .from('moderation_queue')
    .select('id, entity_id, status, priority, created_at', { count: 'exact' })
    .eq('queue_type', 'verification')
    .eq('status', status)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: true })
    .range(offset, offset + limit - 1)

  const totalPages = Math.ceil((count ?? 0) / limit)

  // Join listing details for visible page
  const entityIds = (items ?? []).map((i) => i.entity_id)
  const listingMap: Record<
    string,
    { name: string; slug: string; trust_tier: string; verification_status: string | null }
  > = {}
  if (entityIds.length > 0) {
    const { data: listings } = await serviceClient
      .from('listings')
      .select('id, name, slug, trust_tier, verification_status')
      .in('id', entityIds)
    for (const l of listings ?? []) {
      listingMap[l.id] = {
        name: l.name,
        slug: l.slug,
        trust_tier: l.trust_tier,
        verification_status: l.verification_status,
      }
    }
  }

  const STATUS_TABS = [
    { value: 'pending', label: 'Pending' },
    { value: 'assigned', label: 'Assigned' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'dismissed', label: 'Dismissed' },
  ]

  const counts = await queueCounts(
    STATUS_TABS.map((t) => t.value),
    (s) =>
      serviceClient
        .from('moderation_queue')
        .select('id', { count: 'exact', head: true })
        .eq('queue_type', 'verification')
        .eq('status', s)
  )

  const statusLabel = STATUS_TABS.find((t) => t.value === status)?.label ?? ''
  const itemRows = (items ?? []).map((item) => {
    const listing = listingMap[item.entity_id]
    return { item, listing }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={queueEyebrow()}
        title="Verification"
        sub="Review and approve listing verification requests."
      />

      {/* Status tabs */}
      <QueueTabs hints={OPEN_KEYS}>
        <AdminTabs
          label="Verification Status"
          current={`/admin/verification?status=${status}`}
          tabs={STATUS_TABS.map(({ value, label }) => ({
            label,
            href: `/admin/verification?status=${value}`,
            count: counts[value],
          }))}
        />
      </QueueTabs>

      {/* Table */}
      <QueueRows>
        {!items || items.length === 0 ? (
          <AdminEmpty
            title={`No ${statusLabel} Requests`}
            plain={`No ${status} verification requests.`}
          />
        ) : (
          <AdminTable
            caption={`${statusLabel} Verification Requests`}
            rows={itemRows}
            rowKey={({ item }) => item.id}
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
                key: 'trust',
                head: 'Trust Tier',
                hideBelow: 'md',
                cell: ({ listing }) => (
                  <>
                    {listing ? (
                      <AdminStatusBadge status={listing.trust_tier} />
                    ) : (
                      <span className="text-charcoal-faint">—</span>
                    )}
                  </>
                ),
              },
              {
                key: 'verification',
                head: 'Verification',
                hideBelow: 'lg',
                cell: ({ listing }) => (
                  <>
                    {listing?.verification_status ? (
                      <AdminStatusBadge status={listing.verification_status} />
                    ) : (
                      <span className={CELL.none}>None</span>
                    )}
                  </>
                ),
              },
              {
                key: 'requested',
                head: 'Requested',
                hideBelow: 'md',
                cell: ({ item }) => (
                  <span className={CELL.text}>{formatDate(item.created_at)}</span>
                ),
              },
            ]}
            action={{
              head: 'Review',
              cell: ({ item, listing }) => (
                <ReviewLink
                  href={`/admin/verification/${item.entity_id}`}
                  item={listing?.name ?? 'Unknown listing'}
                />
              ),
            }}
            footer={
              <AdminPager
                page={pageNum}
                pages={totalPages}
                total={count}
                href={(n) => `/admin/verification?status=${status}&page=${n}`}
              />
            }
          />
        )}
      </QueueRows>
    </div>
  )
}
