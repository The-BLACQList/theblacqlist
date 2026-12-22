import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { listReceiptsToVerify, ownedListingIds } from '@/lib/dashboard/receiptsToVerify'
import { ADMIN_FALLBACK_DAYS } from '@/lib/spend/owner-receipts'
import { ReceiptReviewList } from '@/components/dashboard/ReceiptReviewList'
import { OwnerReceiptsView } from '@/components/signed-in/owner/OwnerReceiptsView'
import { OWNER_CONNECTION_LABEL, ownerConnections } from '@/lib/spend/your-line'

const lineBtnCls =
  'inline-flex items-center justify-center h-11 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60'

export const metadata: Metadata = { title: 'Receipts to Review' }

// =============================================================================
// /dashboard/receipts — the business approves its own receipts (ticket 183)
// =============================================================================
// `[Decision — founder, 2026-11-13]` A shopper's receipt for this business
// waits here. The owner checks it against their own records and approves it,
// or says it isn't theirs. Anything left for ADMIN_FALLBACK_DAYS also goes to
// the admin queue.
// =============================================================================

export default async function ReceiptsToVerifyPage() {
  if (!isFeatureEnabled('ownerReceiptReview')) notFound()
  const owner = await requireOwner()
  const listingIds = await ownedListingIds(owner.user.id)
  const receipts = listingIds ? await listReceiptsToVerify(owner.user.id, listingIds) : null
  // Ticket 320: the owner's dashed line on The Collective, one button per page
  // of theirs with a receipt waiting that will join the map.
  const connections = receipts ? ownerConnections(receipts) : []

  // Ticket 425 (Signed-In Refresh): the List template. Off, the page below is unchanged.
  if (isFeatureEnabled('signedInRefresh')) {
    return <OwnerReceiptsView receipts={receipts} connections={connections} />
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-headline text-2xl text-brand-black mb-2">Receipts to Review</h1>
        <p className="font-body text-sm text-charcoal-soft max-w-xl">
          Shoppers upload receipts to show they supported you. Check each one against your own
          records. When you approve it, their purchase counts. If you haven&apos;t checked one in{' '}
          {ADMIN_FALLBACK_DAYS} days, The BLACQList team will.
        </p>
        {connections.length > 0 && (
          <div className="flex flex-wrap gap-3 mt-4">
            {connections.map((c) => (
              <Link key={c.listingId} href={c.href} className={lineBtnCls}>
                {OWNER_CONNECTION_LABEL}
                {connections.length > 1 ? (
                  <span>&nbsp;at {c.listingName}</span>
                ) : (
                  <span className="sr-only"> at {c.listingName}</span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>

      {receipts === null ? (
        <div
          role="alert"
          className="rounded-xl border border-charcoal/10 bg-white px-6 py-10 text-center"
        >
          <p className="font-subhead text-sm font-semibold text-brand-black">
            We couldn&apos;t load your receipts
          </p>
          <p className="font-body text-xs text-charcoal-soft mt-1">
            Refresh the page to try again.
          </p>
        </div>
      ) : (
        <ReceiptReviewList receipts={receipts} />
      )}

      <p className="font-body text-xs text-charcoal-faint max-w-xl">
        You see the receipt, the amount, the date and the shopper&apos;s first name and last
        initial, only so you can check it. Please don&apos;t save or share them.
      </p>
    </div>
  )
}
