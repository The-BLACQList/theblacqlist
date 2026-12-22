import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'

import { isFeatureEnabled } from '@/lib/env'
import { requireAdmin } from '@/lib/admin/guard'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { ClaimApprovalActions } from '@/components/admin/ClaimApprovalActions'
import { ClaimDetailNew } from '@/components/admin/refresh/ClaimDetailNew'
import { AdminRow } from '@/components/admin/AdminKit'
import { CELL, DETAIL_TITLE, ID_LINE, LINE, PANEL, QUIET_BOX, QUIET_TEXT } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

// Ticket 428: a decision email waits 30 seconds for an Undo, after the answer.
export const maxDuration = 60

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const serviceClient = createServiceClient()
  const { data } = await serviceClient
    .from('claims')
    .select('listings!claims_listing_id_fkey(name)')
    .eq('id', id)
    .maybeSingle()
  const listing = data?.listings as { name: string } | null
  return { title: listing?.name ? `Claim — ${listing.name}` : 'Claim Detail' }
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  manager: 'Manager',
  authorized_agent: 'Authorized Agent',
}

export default async function AdminClaimDetailPage({ params }: PageProps) {
  await requireAdmin()
  const { id } = await params
  if (isFeatureEnabled('signedInRefresh')) return <ClaimDetailNew id={id} />
  const serviceClient = createServiceClient()

  const { data: claim } = await serviceClient
    .from('claims')
    .select(
      'id, status, role_at_business, verification_email, verification_phone, notes, rejection_reason, submitted_at, created_at, reviewed_at, claimant_user_id, reviewed_by, listing_id, listings!claims_listing_id_fkey(id, name, entity_type, status, trust_tier, categories(name))'
    )
    .eq('id', id)
    .maybeSingle()

  if (!claim) notFound()

  const listing = claim.listings as {
    id: string
    name: string
    entity_type: string
    status: string
    trust_tier: string
    categories: { name: string } | null
  } | null

  const category = listing?.categories as { name: string } | null

  // Claimant + reviewer labels: display_name → auth email, resolved together.
  const userLabels = await resolveUserLabels(serviceClient, [
    claim.claimant_user_id,
    claim.reviewed_by,
  ])
  const claimantLabel = claim.claimant_user_id ? (userLabels[claim.claimant_user_id] ?? null) : null
  const reviewerLabel = claim.reviewed_by ? (userLabels[claim.reviewed_by] ?? null) : null

  const submittedDate = claim.submitted_at ?? claim.created_at
  const isReviewable = claim.status === 'pending' || claim.status === 'under_review'

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Claim — ${listing?.name ?? 'Unknown Business'}`}
        back={{ href: '/admin/claims', label: 'Back to Claims' }}
        meta={
          <>
            <AdminStatusBadge status={claim.status} />
            {claim.role_at_business && (
              <span className="font-subhead text-xs text-charcoal-soft capitalize">
                {ROLE_LABELS[claim.role_at_business] ?? claim.role_at_business}
              </span>
            )}
          </>
        }
        plain={{
          back: 'row',
          wrap: 'flex flex-col md:flex-row md:items-start gap-4',
          meta: 'flex items-center gap-2 mt-1',
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Claim + listing details */}
        <div className="lg:col-span-2 space-y-4">
          {/* Claimant info */}
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Claimant</h2>
            <dl>
              <AdminRow
                label="Name"
                value={claimantLabel ?? claim.verification_email ?? UNKNOWN_USER_LABEL}
              />
              <AdminRow
                label="User ID"
                value={<span className={ID_LINE}>{claim.claimant_user_id ?? '—'}</span>}
              />
              <AdminRow
                label="Role Claimed"
                value={
                  claim.role_at_business ? (
                    <span className="capitalize">
                      {ROLE_LABELS[claim.role_at_business] ?? claim.role_at_business}
                    </span>
                  ) : null
                }
              />
              <AdminRow label="Verification Email" value={claim.verification_email} />
              <AdminRow label="Verification Phone" value={claim.verification_phone} />
              <AdminRow
                label="Notes"
                value={
                  claim.notes && (
                    <p className="whitespace-pre-wrap leading-relaxed">{claim.notes}</p>
                  )
                }
              />
              <AdminRow label="Submitted" value={new Date(submittedDate).toLocaleString()} />
            </dl>
          </div>

          {/* Listing info */}
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Business Being Claimed</h2>
            {listing ? (
              <dl>
                <AdminRow label="Name" value={listing.name} />
                <AdminRow
                  label="Type"
                  value={
                    <span className="capitalize">{listing.entity_type.replace(/_/g, ' ')}</span>
                  }
                />
                <AdminRow label="Category" value={category?.name} />
                <AdminRow
                  label="Listing Status"
                  value={<AdminStatusBadge status={listing.status} />}
                />
                <AdminRow
                  label="Trust Tier"
                  value={<AdminStatusBadge status={listing.trust_tier} />}
                />
                <AdminRow
                  label="View Listing"
                  value={
                    <Link href={`/admin/entities/${listing.id}`} className={CELL.link}>
                      Open Entity Page →
                    </Link>
                  }
                />
              </dl>
            ) : (
              <p className={LINE}>Associated listing not found.</p>
            )}
          </div>

          {/* Review info (shown if already decided) */}
          {!isReviewable && (
            <div className={`${PANEL} p-5`}>
              <h2 className={`${DETAIL_TITLE} mb-3`}>Review Decision</h2>
              <dl>
                <AdminRow label="Reviewed By" value={reviewerLabel ?? '—'} />
                <AdminRow
                  label="Reviewed At"
                  value={claim.reviewed_at ? new Date(claim.reviewed_at).toLocaleString() : null}
                />
                {claim.rejection_reason && (
                  <AdminRow
                    label="Rejection Reason"
                    value={
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {claim.rejection_reason}
                      </p>
                    }
                  />
                )}
              </dl>
            </div>
          )}
        </div>

        {/* Action panel */}
        <div className="space-y-4">
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-4`}>Admin Actions</h2>
            {isReviewable ? (
              <ClaimApprovalActions
                claimId={claim.id}
                claimantName={claimantLabel ?? claim.verification_email ?? 'this user'}
              />
            ) : (
              <div className={QUIET_BOX}>
                <p className={QUIET_TEXT}>
                  This claim is <strong>{claim.status.replace(/_/g, ' ')}</strong>. No further
                  action needed.
                </p>
              </div>
            )}
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Claim ID</h2>
            <p className={ID_LINE}>{claim.id}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
