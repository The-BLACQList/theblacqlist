import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { listReceiptsToVerify, ownedListingIds } from '@/lib/dashboard/receiptsToVerify'
import { OwnerReceiptsView } from '@/components/signed-in/owner/OwnerReceiptsView'
import { ownerConnections } from '@/lib/spend/your-line'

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

  // Ticket 425 (Signed-In Refresh): the List template.
  return <OwnerReceiptsView receipts={receipts} connections={connections} />
}
