import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { parseAdminReceiptTab, type AdminReceiptTab } from '@/lib/admin/receiptReviewResult'
import { ReceiptsNew } from '@/components/admin/refresh/ReceiptsNew'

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
  searchParams: Promise<{ status?: string }>
}

export default async function AdminReceiptsPage({ searchParams }: Props) {
  await requireAdmin()
  const { status: statusParam } = await searchParams
  const activeFilter: StatusFilter = parseAdminReceiptTab(statusParam)
  return <ReceiptsNew tab={activeFilter} />
}
