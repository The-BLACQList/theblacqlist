// =============================================================================
// My receipts: the order (ticket 164)
// =============================================================================
// The three review states are approved, pending_review and rejected. A rejected
// receipt needs a fix from the shopper, so it leads the list.
// =============================================================================

export interface MyReceipt {
  status: string
  purchase_date: string
  created_at: string
}

/**
 * Needs-a-fix rows first, because those are the ones that get forgotten. Then
 * newest first by the date on the receipt, with the newest added breaking a
 * tie. Returns a new array.
 */
export function sortReceipts<T extends Pick<MyReceipt, 'status' | 'purchase_date' | 'created_at'>>(
  receipts: readonly T[]
): T[] {
  return [...receipts].sort((a, b) => {
    const fixA = a.status === 'rejected' ? 0 : 1
    const fixB = b.status === 'rejected' ? 0 : 1
    if (fixA !== fixB) return fixA - fixB
    if (a.purchase_date !== b.purchase_date) return a.purchase_date < b.purchase_date ? 1 : -1
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1
    return 0
  })
}
