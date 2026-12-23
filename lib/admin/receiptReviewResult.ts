// =============================================================================
// The tabs on /admin/receipts (ticket 293)
// =============================================================================
// Only these fixed codes are read from the URL, never free text.
// =============================================================================

/** The admin tabs, as /admin/receipts reads them from `?status=`. */
export const ADMIN_RECEIPT_TABS = [
  'needs_admin',
  'waiting',
  'pending_review',
  'approved',
  'rejected',
  'all',
] as const

export type AdminReceiptTab = (typeof ADMIN_RECEIPT_TABS)[number]

export function parseAdminReceiptTab(value: string | undefined | null): AdminReceiptTab {
  return (ADMIN_RECEIPT_TABS as readonly string[]).includes(value ?? '')
    ? (value as AdminReceiptTab)
    : 'needs_admin'
}
