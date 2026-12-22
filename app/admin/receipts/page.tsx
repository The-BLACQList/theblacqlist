import Link from 'next/link'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import {
  adminApproveReceiptForm,
  adminRejectReceiptForm,
} from '@/lib/actions/spend/adminReceiptForms'
import {
  ADMIN_RECEIPT_RESULTS,
  isResultOk,
  parseAdminReceiptResult,
  parseAdminReceiptTab,
  type AdminReceiptTab,
} from '@/lib/admin/receiptReviewResult'
import { ReceiptsNew } from '@/components/admin/refresh/ReceiptsNew'
import { AdminEmpty, AdminReviewCard, AdminTabs } from '@/components/admin/AdminKit'
import { ReceiptStatusBadge } from '@/components/spend/ReceiptStatusBadge'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { ReceiptImageButton } from '@/components/spend/ReceiptImageButton'
import {
  FIX_REASON_MAX_LENGTH,
  OTHER_FIX_REASON,
  RECEIPT_FIX_REASONS,
} from '@/lib/spend/receipt-emails'
import { ADMIN_FALLBACK_DAYS, needsAdminReview } from '@/lib/spend/owner-receipts'
import { UNLISTED_WAIT_DAYS, addListingHref, unlistedWait } from '@/lib/spend/unlisted'
import { isFeatureEnabled } from '@/lib/env'

export const metadata: Metadata = { title: 'Receipts — Admin' }
// Ticket 428: a decision email waits 30 seconds for an Undo, after the answer.
export const maxDuration = 60

// Ticket 183: businesses verify their own receipts. The default tab is what
// still needs an admin: an unclaimed business, or one the owner hasn't checked
// in ADMIN_FALLBACK_DAYS. Admins can still act on any pending receipt from
// "All pending". A receipt for a business that isn't on The BLACQList can't be
// approved by anyone; it sits in "Waiting for the business" until the shopper
// links it to a listing (lib/spend/unlisted.ts).
type StatusFilter = AdminReceiptTab

interface Props {
  searchParams: Promise<{ status?: string; result?: string }>
}

function formatDollars(cents: number) {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** The shopper's badge today, the four-kind pill in the new look. */
function ReceiptPill({ status }: { status: string }) {
  return isFeatureEnabled('signedInRefresh') ? (
    <StatusPill status={status} kind={status === 'pending_review' ? 'waiting' : undefined} />
  ) : (
    <ReceiptStatusBadge status={status} />
  )
}

export default async function AdminReceiptsPage({ searchParams }: Props) {
  await requireAdmin()
  const { status: statusParam, result: resultParam } = await searchParams
  const activeFilter: StatusFilter = parseAdminReceiptTab(statusParam)
  if (isFeatureEnabled('signedInRefresh')) return <ReceiptsNew tab={activeFilter} />

  // Ticket 293: the line after Approve or Reject (fixed codes only).
  const result = parseAdminReceiptResult(resultParam)

  const serviceClient = createServiceClient()

  let query = serviceClient
    .from('receipt_uploads')
    .select(
      `
      id,
      user_id,
      raw_business_name,
      amount_cents,
      purchase_date,
      status,
      file_path,
      notes,
      created_at,
      rejection_reason,
      listing_id,
      verified_by_role,
      listings(name, slug, owner_user_id)
    `
    )
    .order('created_at', { ascending: false })
    // The admin tab filters after the read, so it reads further back.
    .limit(activeFilter === 'needs_admin' ? 500 : 100)

  if (activeFilter === 'needs_admin') {
    query = query.eq('status', 'pending_review').not('listing_id', 'is', null)
  } else if (activeFilter === 'waiting') {
    query = query.eq('status', 'pending_review').is('listing_id', null)
  } else if (activeFilter !== 'all') {
    query = query.eq('status', activeFilter)
  }

  const { data: receipts } = await query

  // With owner review off, every matched pending receipt needs an admin.
  const ownerReview = isFeatureEnabled('ownerReceiptReview')
  const now = new Date()
  const receiptList = (receipts ?? []).filter(
    (r) =>
      activeFilter !== 'needs_admin' ||
      !ownerReview ||
      needsAdminReview(
        r,
        (r.listings as { owner_user_id: string | null } | null)?.owner_user_id ?? null,
        now
      )
  )

  const tabs: { label: string; value: StatusFilter }[] = [
    { label: 'Needs an Admin', value: 'needs_admin' },
    { label: 'Waiting for the Business', value: 'waiting' },
    { label: 'All Pending', value: 'pending_review' },
    { label: 'Approved', value: 'approved' },
    { label: 'Rejected', value: 'rejected' },
    { label: 'All', value: 'all' },
  ]

  const tabHref = (v: StatusFilter) => `/admin/receipts${v === 'needs_admin' ? '' : `?status=${v}`}`
  const emptyLine =
    activeFilter === 'needs_admin'
      ? 'Nothing needs an admin right now.'
      : activeFilter === 'waiting'
        ? 'No receipts are waiting for a business to join.'
        : `No ${activeFilter === 'all' ? '' : activeFilter.replace('_', ' ')} receipts found.`

  return (
    <div className="space-y-6">
      {/* Ticket 168: businesses on receipts that aren't listings yet. */}
      <PageHeader
        title="Receipts"
        sub={
          activeFilter === 'waiting'
            ? `These businesses aren't on The BLACQList, so the receipts can't be counted. Each waits up to ${UNLISTED_WAIT_DAYS} days for the shopper to link it to a listed business.`
            : ownerReview
              ? `Businesses verify their own receipts. This tab shows the ones that need you: an unclaimed business, or waiting more than ${ADMIN_FALLBACK_DAYS} days.`
              : 'Review community receipt submissions'
        }
        plain={{ wrap: 'flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between' }}
        actions={
          <Link
            href="/admin/receipts/unlisted"
            className="inline-flex items-center min-h-11 font-subhead text-sm font-semibold text-amber-700 underline underline-offset-2 hover:text-brand-black look-new:text-amber look-new:no-underline look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline"
          >
            Not on the List
          </Link>
        }
      />

      {result && (
        <p
          role="status"
          className={`rounded-xl border px-4 py-3 font-subhead text-sm look-new:p-4 look-new:text-base look-new:text-ink ${
            isResultOk(result)
              ? 'border-amber-gold/40 bg-amber-gold/10 text-brand-black look-new:border-[#E7E6EB] look-new:bg-[#ECEBEF]'
              : 'border-red-200 bg-red-50 text-red-800 look-new:border-2 look-new:border-[#9E2A2A] look-new:bg-white'
          }`}
        >
          {ADMIN_RECEIPT_RESULTS[result]}
        </p>
      )}

      {/* Status filter tabs */}
      <AdminTabs
        label="Receipt Status"
        current={tabHref(activeFilter)}
        tabs={tabs.map(({ label, value }) => ({ label, href: tabHref(value) }))}
        plain={{
          list: 'flex gap-6 border-b border-charcoal/10',
          tab: 'pb-2 font-subhead text-sm',
          on: 'border-b-2 border-amber-gold font-semibold text-brand-black',
          off: 'text-charcoal-soft hover:text-brand-black',
        }}
      />

      {receiptList.length === 0 ? (
        <AdminEmpty
          title="No Receipts"
          plain={emptyLine}
          body={
            activeFilter === 'needs_admin' || activeFilter === 'waiting' ? emptyLine : undefined
          }
          plainTitle="No Receipts"
          plainBody="font-body text-xs text-charcoal-soft mt-1"
        />
      ) : (
        <ul className="rounded-xl border border-charcoal/10 bg-white overflow-hidden divide-y divide-charcoal/5 look-new:m-0 look-new:flex look-new:list-none look-new:flex-col look-new:gap-3 look-new:divide-y-0 look-new:overflow-visible look-new:rounded-none look-new:border-0 look-new:bg-transparent look-new:p-0">
          {receiptList.map((receipt) => {
            const listing = receipt.listings as {
              name: string
              slug: string
              owner_user_id: string | null
            } | null
            const businessLabel = listing?.name ?? receipt.raw_business_name ?? 'Unknown business'
            const wait = unlistedWait(receipt, now)

            return (
              <AdminReviewCard
                key={receipt.id}
                plain={{ card: 'p-5 space-y-3', lead: 'block' }}
                actions={
                  receipt.status === 'pending_review' && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {/* Only listed businesses count: no Approve without a listing. */}
                      {!listing ? (
                        <p className="font-body text-xs text-charcoal-soft basis-full look-new:text-sm look-new:text-charcoal">
                          Can&apos;t be counted until it&apos;s linked to a business on The
                          BLACQList.{' '}
                          {receipt.raw_business_name && (
                            <Link
                              href={addListingHref(receipt.raw_business_name)}
                              className="font-semibold text-amber-700 underline underline-offset-2 hover:text-brand-black look-new:text-amber"
                            >
                              Add {receipt.raw_business_name} as a Listing
                            </Link>
                          )}
                        </p>
                      ) : (
                        <form action={adminApproveReceiptForm.bind(null, activeFilter)}>
                          <input type="hidden" name="receipt_id" value={receipt.id} />
                          <button
                            type="submit"
                            className="h-8 px-4 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-xs transition-colors"
                          >
                            Approve
                          </button>
                        </form>
                      )}
                      <form
                        action={adminRejectReceiptForm.bind(null, activeFilter)}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input type="hidden" name="receipt_id" value={receipt.id} />
                        {/* Preset reasons (ticket 165). The chosen words go in the
                            shopper's needs-a-fix email and are saved as today. */}
                        <label htmlFor={`reason-${receipt.id}`} className="sr-only">
                          Reason it needs a fix
                        </label>
                        <select
                          id={`reason-${receipt.id}`}
                          name="rejection_reason"
                          required
                          defaultValue=""
                          className="h-8 px-2 rounded-lg border border-charcoal/20 bg-white font-body text-xs text-brand-black focus:outline-none focus:ring-1 focus:ring-amber-gold/60 w-56"
                        >
                          <option value="" disabled>
                            Pick a reason
                          </option>
                          {RECEIPT_FIX_REASONS.map((reason) => (
                            <option key={reason} value={reason}>
                              {reason}
                            </option>
                          ))}
                          <option value={OTHER_FIX_REASON}>Other</option>
                        </select>
                        <label htmlFor={`reason-other-${receipt.id}`} className="sr-only">
                          Other reason, used when Other is picked
                        </label>
                        <input
                          id={`reason-other-${receipt.id}`}
                          name="rejection_reason_other"
                          type="text"
                          placeholder="If Other, say why"
                          maxLength={FIX_REASON_MAX_LENGTH}
                          className="h-8 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-xs text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-1 focus:ring-amber-gold/60 w-48"
                        />
                        <button
                          type="submit"
                          className="h-8 px-4 rounded-full border border-charcoal/20 text-charcoal-soft hover:bg-red-50 hover:border-red-200 hover:text-red-600 font-subhead font-bold text-xs transition-colors"
                        >
                          Reject
                        </button>
                      </form>
                    </div>
                  )
                }
              >
                <div className="flex items-start justify-between gap-4 look-new:flex-wrap look-new:gap-3">
                  <div className="flex-1 min-w-0 look-new:basis-[min(100%,260px)]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-subhead text-sm font-semibold text-brand-black truncate look-new:whitespace-normal look-new:text-base look-new:text-ink">
                        {businessLabel}
                      </p>
                      {/* businessLabel falls back to the typed-in name, so a
                            matched and an unmatched receipt look identical
                            above. An unmatched one contributes nothing to the
                            community breakdowns — say so before approval, not
                            after. */}
                      {!listing && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-subhead text-xs font-semibold bg-charcoal/5 text-charcoal-soft shrink-0 look-new:min-h-[26px] look-new:bg-[#ECEBEF] look-new:px-2.5 look-new:text-[13px] look-new:font-medium look-new:text-ink">
                          {wait === 'stopped'
                            ? `Stopped waiting after ${UNLISTED_WAIT_DAYS} days`
                            : 'Not on The BLACQList'}
                        </span>
                      )}
                      {listing && !listing.owner_user_id && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-subhead text-xs font-semibold bg-charcoal/5 text-charcoal-soft shrink-0 look-new:min-h-[26px] look-new:bg-[#ECEBEF] look-new:px-2.5 look-new:text-[13px] look-new:font-medium look-new:text-ink">
                          Unclaimed business
                        </span>
                      )}
                      {receipt.verified_by_role === 'owner' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-subhead text-xs font-semibold bg-amber-gold/15 text-amber-700 shrink-0 look-new:min-h-[26px] look-new:bg-[#ECEBEF] look-new:px-2.5 look-new:text-[13px] look-new:font-medium look-new:text-ink">
                          Reviewed by the business
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 look-new:flex-wrap look-new:gap-x-2">
                      <span className="font-subhead text-xs text-charcoal-soft look-new:text-sm look-new:text-charcoal">
                        {formatDollars(receipt.amount_cents)}
                      </span>
                      <span aria-hidden="true" className="text-charcoal/20">
                        ·
                      </span>
                      <span className="font-subhead text-xs text-charcoal-soft look-new:text-sm look-new:text-charcoal">
                        {receipt.purchase_date}
                      </span>
                      <span aria-hidden="true" className="text-charcoal/20">
                        ·
                      </span>
                      <span className="font-body text-xs text-charcoal-faint look-new:text-sm look-new:text-charcoal">
                        Submitted {formatDate(receipt.created_at)}
                      </span>
                    </div>
                    {receipt.notes && (
                      <p className="font-body text-xs text-charcoal-soft mt-1.5 italic look-new:text-base look-new:not-italic look-new:text-ink">
                        &ldquo;{receipt.notes}&rdquo;
                      </p>
                    )}
                    {receipt.rejection_reason && (
                      <p className="font-body text-xs text-red-600 mt-1.5 look-new:text-base look-new:text-ink">
                        Rejection reason: {receipt.rejection_reason}
                      </p>
                    )}
                    {receipt.file_path && (
                      <div className="mt-2">
                        <ReceiptImageButton
                          receiptId={receipt.id}
                          filePath={receipt.file_path}
                          businessLabel={businessLabel}
                        />
                      </div>
                    )}
                  </div>
                  <ReceiptPill status={receipt.status} />
                </div>
              </AdminReviewCard>
            )
          })}
        </ul>
      )}
    </div>
  )
}
