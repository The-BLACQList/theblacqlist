import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import { FileText, ImageIcon } from 'lucide-react'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { VerificationDecisionForm } from '@/components/admin/VerificationDecisionForm'
import { AdminRow } from '@/components/admin/AdminKit'
import { CELL, DETAIL_TITLE, LINE, NOTE, PANEL, QUIET_TEXT } from '@/components/admin/adminClasses'
import { queueEyebrow } from '@/components/admin/refresh/QueueShell'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { isFeatureEnabled } from '@/lib/env'

export const metadata: Metadata = { title: 'Verify Listing' }

/** Today's rows here are taller, with caps labels. */
const ROW_PLAIN = {
  row: 'flex gap-4 py-3 border-b border-charcoal/5 last:border-0',
  dt: 'w-40 uppercase tracking-wide',
  dd: '',
}

interface Props {
  params: Promise<{ id: string }>
}

export default async function VerificationDetailPage({ params }: Props) {
  const { id } = await params
  await requireAdmin()

  const serviceClient = createServiceClient()

  const { data: listing } = await serviceClient
    .from('listings')
    .select(
      `
      id, name, slug, status, trust_tier, verification_status,
      verification_docs, verification_notes, verified_at, verified_by,
      listing_details_business(description, phone, email, website_url)
    `
    )
    .eq('id', id)
    .maybeSingle()

  if (!listing) notFound()

  const details = listing.listing_details_business as {
    description: string | null
    phone: string | null
    email: string | null
    website_url: string | null
  } | null

  const pendingQueueItem = await serviceClient
    .from('moderation_queue')
    .select('id, created_at')
    .eq('entity_id', id)
    .eq('queue_type', 'verification')
    .in('status', ['pending', 'assigned'])
    .order('created_at', { ascending: false })
    .maybeSingle()

  const queueItem = pendingQueueItem.data

  // Generate signed URLs for uploaded docs.
  //
  // Two buckets, on purpose. Verification documents were being written to
  // `receipt-uploads` — the upload form posted to the receipt endpoint — so
  // every document submitted before the upload consolidation lives there. New
  // ones land in `verification-docs`, where they belong. Reading both keeps the
  // existing queue reviewable without moving production objects, which would be
  // a GATE-DATA action. New paths are prefixed `listings/`; legacy ones start
  // with the submitting user's id. The prefix picks the bucket, and a miss
  // falls back to the other one rather than showing an admin a blank row.
  const docPaths: string[] = Array.isArray(listing.verification_docs)
    ? (listing.verification_docs as string[])
    : []
  const signedDocs: { path: string; url: string }[] = []
  for (const path of docPaths) {
    const [primary, fallback] = path.startsWith('listings/')
      ? (['verification-docs', 'receipt-uploads'] as const)
      : (['receipt-uploads', 'verification-docs'] as const)

    let signed = await serviceClient.storage.from(primary).createSignedUrl(path, 3600)
    if (!signed.data?.signedUrl) {
      signed = await serviceClient.storage.from(fallback).createSignedUrl(path, 3600)
    }
    if (signed.data?.signedUrl) signedDocs.push({ path, url: signed.data.signedUrl })
  }

  const refresh = isFeatureEnabled('signedInRefresh')

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title={listing.name}
        eyebrow={queueEyebrow()}
        back={{ href: '/admin/verification', label: 'Back to Verification Queue' }}
        meta={
          <>
            <AdminStatusBadge status={listing.trust_tier} />
            {listing.verification_status && (
              <AdminStatusBadge status={listing.verification_status} />
            )}
          </>
        }
        actions={
          <Link
            href={`/admin/entities/${listing.id}`}
            className={`shrink-0 font-subhead text-xs text-charcoal-soft hover:text-brand-black look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-sm look-new:font-semibold look-new:text-amber look-new:underline-offset-4 look-new:hover:underline`}
          >
            {refresh ? 'Open the Full Page Record' : 'Full Entity →'}
          </Link>
        }
        plain={{ back: 'over' }}
      />

      {/* Listing info */}
      <div className={`${PANEL} p-6`}>
        <h2 className={`${DETAIL_TITLE} mb-4`}>Listing Details</h2>
        <dl>
          <AdminRow plain={ROW_PLAIN} label="Status" value={statusWord(listing.status)} />
          <AdminRow plain={ROW_PLAIN} label="Trust Tier" value={statusWord(listing.trust_tier)} />
          <AdminRow
            plain={ROW_PLAIN}
            label="Verification"
            value={
              listing.verification_status ? statusWord(listing.verification_status) : 'Not Yet Set'
            }
          />
          <AdminRow plain={ROW_PLAIN} label="Email" value={details?.email} />
          <AdminRow plain={ROW_PLAIN} label="Phone" value={details?.phone} />
          <AdminRow plain={ROW_PLAIN} label="Website" value={details?.website_url} />
          {listing.verification_notes && (
            <AdminRow plain={ROW_PLAIN} label="Admin Notes" value={listing.verification_notes} />
          )}
          {listing.verified_at && (
            <AdminRow
              plain={ROW_PLAIN}
              label="Verified At"
              value={new Date(listing.verified_at).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            />
          )}
        </dl>
      </div>

      {/* Verification documents */}
      <div className={`${PANEL} p-6`}>
        <h2 className={`${DETAIL_TITLE} mb-4`}>
          Verification Documents
          {docPaths.length > 0 && (
            <span className="ml-2 font-subhead text-xs text-charcoal-soft font-normal look-new:text-sm look-new:text-charcoal">
              {docPaths.length} {refresh ? 'File' : 'file'}
              {docPaths.length !== 1 ? 's' : ''}
            </span>
          )}
        </h2>
        {signedDocs.length === 0 ? (
          <p className={LINE}>No documents uploaded yet.</p>
        ) : (
          <ul className="space-y-2">
            {signedDocs.map(({ path, url }) => {
              const filename = path.split('/').pop() ?? path
              const isPdf = filename.toLowerCase().endsWith('.pdf')
              return (
                <li
                  key={path}
                  className="flex items-center gap-3 rounded-lg border border-charcoal/10 px-4 py-2.5"
                >
                  {isPdf ? (
                    <FileText className="size-4 shrink-0 text-charcoal-faint" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="size-4 shrink-0 text-charcoal-faint" aria-hidden="true" />
                  )}
                  <span className="flex-1 min-w-0 font-mono text-xs text-charcoal-soft truncate look-new:overflow-visible look-new:whitespace-normal look-new:break-all look-new:text-sm look-new:text-charcoal">
                    {filename}
                  </span>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={refresh ? `View ${filename}` : undefined}
                    className={`shrink-0 ${CELL.link}`}
                  >
                    {refresh ? 'View' : 'View →'}
                  </a>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Description */}
      {details?.description && (
        <div className={`${PANEL} p-6`}>
          <h2 className={`${DETAIL_TITLE} mb-3`}>Description</h2>
          <p className="font-body text-sm text-charcoal-soft leading-relaxed look-new:text-base look-new:text-ink">
            {details.description}
          </p>
        </div>
      )}

      {/* Decision form — only show if there's an open queue item */}
      {queueItem ? (
        <div className={`${PANEL} p-6`}>
          <h2 className={`${DETAIL_TITLE} mb-1`}>Verification Decision</h2>
          <p className={`${NOTE} mb-4`}>
            Requested{' '}
            {new Date(queueItem.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
          <VerificationDecisionForm listingId={listing.id} />
        </div>
      ) : (
        <div className={`${PANEL} px-6 py-8 text-center`}>
          <p className={QUIET_TEXT}>
            {refresh
              ? 'No verification request is waiting for this Page.'
              : 'No pending verification request for this listing.'}
          </p>
        </div>
      )}
    </div>
  )
}
