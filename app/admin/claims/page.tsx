import Link from 'next/link'
import type { Metadata } from 'next'

import { isFeatureEnabled } from '@/lib/env'
import { requireAdmin } from '@/lib/admin/guard'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { ClaimsNew } from '@/components/admin/refresh/ClaimsNew'
import { CELL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Claims' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  manager: 'Manager',
  authorized_agent: 'Authorized Agent',
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminClaimsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status = 'pending', page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  if (isFeatureEnabled('signedInRefresh')) return <ClaimsNew status={status} page={pageNum} />
  const limit = 25
  const offset = (pageNum - 1) * limit

  const serviceClient = createServiceClient()

  const { data: claims, count } = await serviceClient
    .from('claims')
    .select(
      'id, status, role_at_business, verification_email, submitted_at, created_at, claimant_user_id, listing_id, listings!claims_listing_id_fkey(name, entity_type)',
      { count: 'exact' }
    )
    .eq('status', status)
    .order('submitted_at', { ascending: true })
    .range(offset, offset + limit - 1)

  const totalPages = Math.ceil((count ?? 0) / limit)

  // Claimant labels for the visible page: display_name → auth email, batched.
  const claimantLabels = await resolveUserLabels(
    serviceClient,
    (claims ?? []).map((c) => c.claimant_user_id)
  )

  const STATUS_TABS = [
    { value: 'pending', label: 'Pending' },
    { value: 'under_review', label: 'Under Review' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'withdrawn', label: 'Withdrawn' },
  ]

  const statusLabel = STATUS_TABS.find((t) => t.value === status)?.label ?? ''
  const claimRows = (claims ?? []).map((claim) => {
    const listing = claim.listings as { name: string; entity_type: string } | null
    // display_name → auth email (shared ladder) → the email the
    // claimant typed on the claim itself (Finding 8).
    const claimantName =
      (claim.claimant_user_id ? claimantLabels[claim.claimant_user_id] : null) ??
      claim.verification_email ??
      UNKNOWN_USER_LABEL
    const dateStr = claim.submitted_at ?? claim.created_at
    return { claim, listing, claimantName, dateStr }
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Claims" sub="Review and decide on business ownership claims." />

      {/* Status tabs */}
      <AdminTabs
        label="Claim Status"
        current={`/admin/claims?status=${status}`}
        tabs={STATUS_TABS.map(({ value, label }) => ({
          label,
          href: `/admin/claims?status=${value}`,
        }))}
      />

      {/* Table */}
      {!claims || claims.length === 0 ? (
        <AdminEmpty
          title={`No ${statusLabel} Claims`}
          plain={`No ${status.replace(/_/g, ' ')} claims found.`}
        />
      ) : (
        <AdminTable
          caption={`${statusLabel} Claims`}
          rows={claimRows}
          rowKey={({ claim }) => claim.id}
          columns={[
            {
              key: 'claimant',
              head: 'Claimant',
              rowHeader: true,
              cell: ({ claim, claimantName }) => (
                <>
                  <p className={CELL.name}>{claimantName}</p>
                  <p className={CELL.id}>{claim.claimant_user_id?.slice(0, 8)}…</p>
                </>
              ),
            },
            {
              key: 'business',
              head: 'Business',
              hideBelow: 'md',
              cell: ({ listing }) => (
                <>
                  <p className={CELL.name}>{listing?.name ?? '—'}</p>
                  {listing?.entity_type && (
                    <p className="font-body text-xs text-charcoal-soft capitalize mt-0.5">
                      {listing.entity_type.replace(/_/g, ' ')}
                    </p>
                  )}
                </>
              ),
            },
            {
              key: 'role',
              head: 'Role',
              hideBelow: 'lg',
              cell: ({ claim }) => (
                <span className={CELL.text}>
                  {claim.role_at_business
                    ? (ROLE_LABELS[claim.role_at_business] ?? claim.role_at_business)
                    : '—'}
                </span>
              ),
            },
            {
              key: 'status',
              head: 'Status',
              cell: ({ claim }) => <AdminStatusBadge status={claim.status} />,
            },
            {
              key: 'submitted',
              head: 'Submitted',
              hideBelow: 'md',
              cell: ({ dateStr }) => <span className={CELL.text}>{formatDate(dateStr)}</span>,
            },
          ]}
          action={{
            head: 'Review',
            cell: ({ claim, listing, claimantName }) => (
              <Link
                href={`/admin/claims/${claim.id}`}
                className={CELL.link}
                aria-label={`Review claim from ${claimantName}${listing?.name ? ` for ${listing.name}` : ''}`}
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
              href={(n) => `/admin/claims?status=${status}&page=${n}`}
            />
          }
        />
      )}
    </div>
  )
}
