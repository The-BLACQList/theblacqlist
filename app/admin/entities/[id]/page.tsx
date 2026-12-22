import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { resolveUserLabel, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { EntityApprovalActions } from '@/components/admin/EntityApprovalActions'
import { JobUnpublishAction } from '@/components/admin/JobUnpublishAction'
import { PageVisibilityAction } from '@/components/admin/PageUnpublishAction'
import { PageMarkWarning } from '@/components/admin/PageMarkWarning'
import { loadMarkMatch, loadPageHide, loadPlanNotice } from '@/lib/admin/pageVisibility'
import { TrustTierActions } from '@/components/admin/TrustTierActions'
import { AdminRow, storedWord } from '@/components/admin/AdminKit'
import {
  ADMIN_SECONDARY,
  DETAIL_TITLE,
  ID_LINE,
  LINE,
  PANEL,
  QUIET_BOX,
  QUIET_TEXT,
} from '@/components/admin/adminClasses'
import { NEW_ALERT, NEW_WORDS } from '@/components/admin/refresh/buttons'
import { queueEyebrow } from '@/components/admin/refresh/QueueShell'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { isFeatureEnabled } from '@/lib/env'

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const serviceClient = createServiceClient()
  const { data } = await serviceClient.from('listings').select('name').eq('id', id).maybeSingle()
  return { title: data?.name ?? 'Entity Detail' }
}

export default async function AdminEntityDetailPage({ params }: PageProps) {
  await requireAdmin()
  const { id } = await params
  const serviceClient = createServiceClient()

  const { data: listing } = await serviceClient
    .from('listings')
    .select(
      'id, name, entity_type, status, trust_tier, tagline, created_at, submitted_by, source, admin_notes, category_id, ownership_label, ownership_attested, ownership_attested_at, slug, tier, owner_user_id, cities!listings_city_id_fkey(slug, name), categories(name), listing_details_business(description, email, phone, website_url, city_text, state, cta_type, social_instagram, social_facebook)'
    )
    .eq('id', id)
    .maybeSingle()

  if (!listing) notFound()

  const details = listing.listing_details_business as {
    description: string | null
    email: string | null
    phone: string | null
    website_url: string | null
    city_text: string | null
    state: string | null
    cta_type: string | null
    social_instagram: string | null
    social_facebook: string | null
  } | null

  const category = listing.categories as { name: string } | null

  const city = listing.cities as { slug: string; name: string } | null

  // Ticket 284. Jobs keep their own Unpublish and have no Put Back.
  const isPage = listing.entity_type !== 'job'
  const isLivePage = isPage && listing.status === 'published'
  const isHiddenPage = isPage && listing.status === 'unpublished'
  const [plan, hide, markMatch] = await Promise.all([
    isLivePage ? loadPlanNotice(serviceClient, listing) : null,
    isHiddenPage ? loadPageHide(serviceClient, listing.id) : null,
    listing.status === 'pending' && isPage
      ? loadMarkMatch(serviceClient, {
          slug: listing.slug,
          name: listing.name,
          citySlug: city?.slug,
          cityName: city?.name ?? details?.city_text,
        })
      : null,
  ])

  // Submitter label: display_name → auth email. Never the raw UUID — that is
  // what the "Submitted by" row used to render (Finding 8).
  const submitterLabel = await resolveUserLabel(serviceClient, listing.submitted_by)

  const refresh = isFeatureEnabled('signedInRefresh')
  const attestedOn =
    listing.ownership_attested_at && new Date(listing.ownership_attested_at).toLocaleDateString()

  return (
    <div className="space-y-6">
      <PageHeader
        title={listing.name}
        eyebrow={queueEyebrow()}
        back={{ href: '/admin/entities', label: 'Back to Entities' }}
        meta={
          <>
            <AdminStatusBadge status={listing.status} />
            <AdminStatusBadge status={listing.trust_tier} />
          </>
        }
        plain={{
          back: 'row',
          wrap: 'flex flex-col md:flex-row md:items-start gap-4',
          meta: 'flex items-center gap-2 mt-1',
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Listing details */}
        <div className="lg:col-span-2 space-y-4">
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Listing Info</h2>
            <dl>
              <AdminRow label="Name" value={listing.name} />
              <AdminRow label="Tagline" value={listing.tagline} />
              <AdminRow
                label="Type"
                value={<span className="capitalize">{listing.entity_type.replace(/_/g, ' ')}</span>}
              />
              <AdminRow label="Category" value={category?.name} />
              <AdminRow label="Status" value={<AdminStatusBadge status={listing.status} />} />
              <AdminRow
                label="Trust Tier"
                value={<AdminStatusBadge status={listing.trust_tier} />}
              />
              <AdminRow label="Source" value={listing.source && storedWord(listing.source)} />
              {listing.admin_notes && <AdminRow label="Notes" value={listing.admin_notes} />}
              <AdminRow
                label="Submitted By"
                value={submitterLabel ?? (listing.submitted_by ? UNKNOWN_USER_LABEL : null)}
              />
              <AdminRow
                label="Submitted At"
                value={new Date(listing.created_at).toLocaleString()}
              />
              <AdminRow
                label="Ownership Label"
                value={listing.ownership_label === 'ally' ? 'Ally' : 'Black-Owned'}
              />
              <AdminRow
                label="Ownership Attested"
                value={
                  refresh ? (
                    listing.ownership_attested ? (
                      ['Yes', attestedOn].filter(Boolean).join(' · ')
                    ) : (
                      'No'
                    )
                  ) : listing.ownership_attested ? (
                    <span className="inline-flex items-center gap-1 text-green-700 font-semibold">
                      ✓ Yes
                      {attestedOn && (
                        <span className="font-normal text-charcoal-soft">— {attestedOn}</span>
                      )}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                      ✗ Not attested
                    </span>
                  )
                }
              />
            </dl>
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Business Details</h2>
            {details ? (
              <dl>
                <AdminRow
                  label="Description"
                  value={
                    details.description && (
                      <p className="whitespace-pre-wrap leading-relaxed">{details.description}</p>
                    )
                  }
                />
                <AdminRow
                  label="Location"
                  value={[details.city_text, details.state].filter(Boolean).join(', ') || null}
                />
                <AdminRow label="Email" value={details.email} />
                <AdminRow label="Phone" value={details.phone} />
                <AdminRow
                  label="Website"
                  value={
                    details.website_url && (
                      <a
                        href={details.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-amber hover:underline truncate block look-new:break-all look-new:whitespace-normal look-new:underline look-new:underline-offset-4"
                      >
                        {details.website_url}
                      </a>
                    )
                  }
                />
                <AdminRow
                  label="CTA Type"
                  value={details.cta_type && storedWord(details.cta_type)}
                />
                <AdminRow label="Instagram" value={details.social_instagram} />
                <AdminRow label="Facebook" value={details.social_facebook} />
              </dl>
            ) : (
              <p className={LINE}>No business details found.</p>
            )}
          </div>
        </div>

        {/* Action panel */}
        <div className="space-y-4">
          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-4`}>Admin Actions</h2>
            {listing.status === 'pending' ? (
              <div className="space-y-4">
                {markMatch && <PageMarkWarning match={markMatch} />}
                <EntityApprovalActions listingId={listing.id} listingName={listing.name} />
              </div>
            ) : listing.status === 'published' && listing.entity_type === 'job' ? (
              <JobUnpublishAction listingId={listing.id} listingName={listing.name} />
            ) : isLivePage || hide?.kind === 'hidden' ? (
              <PageVisibilityAction
                listingId={listing.id}
                listingName={listing.name}
                plan={plan ?? { kind: 'none' }}
                hide={hide?.kind === 'hidden' ? hide.info : null}
              />
            ) : hide?.kind === 'unknown' ? (
              <div
                role="alert"
                className={`rounded-lg bg-red-50 border border-red-200 px-4 py-3 ${NEW_ALERT}`}
              >
                <p className={`font-body text-sm text-red-800 ${NEW_WORDS}`}>
                  We couldn’t check how this Page was hidden, so Put Back isn’t shown. Reload to try
                  again.
                </p>
              </div>
            ) : (
              <div className={QUIET_BOX}>
                <p className={QUIET_TEXT}>
                  {refresh ? (
                    <>
                      This Page is{' '}
                      <strong className="font-semibold">{statusWord(listing.status)}</strong>.
                    </>
                  ) : (
                    <>
                      This listing is <strong>{listing.status}</strong>. No further action needed.
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-4`}>Trust Tier</h2>
            <TrustTierActions listingId={listing.id} currentTier={listing.trust_tier} />
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Content</h2>
            <Link
              href={`/admin/entities/${listing.id}/edit`}
              className={`w-full inline-flex items-center justify-center h-10 rounded-lg border border-charcoal/20 text-charcoal font-subhead text-sm font-semibold hover:border-charcoal/50 hover:text-brand-black transition-colors ${ADMIN_SECONDARY}`}
            >
              Edit Listing Content
            </Link>
          </div>

          <div className={`${PANEL} p-5`}>
            <h2 className={`${DETAIL_TITLE} mb-3`}>Listing ID</h2>
            <p className={ID_LINE}>{listing.id}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
