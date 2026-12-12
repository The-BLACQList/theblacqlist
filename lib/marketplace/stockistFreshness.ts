// Ticket 213: how fresh a stockist row is. Client-safe, so the 217 product
// page can read it in the browser; lib/marketplace/stockists.ts re-exports it.

export const STOCKIST_STALE_DAYS = 90
const DAY_MS = 24 * 60 * 60 * 1000

export type StockistFreshness = 'current' | 'stale' | 'reported'

/**
 * A reported row is "reported" until the brand updates it; otherwise a row
 * whose brand date is over 90 days old is "stale". Both show amber (States
 * board). A row with no date yet (pending) counts as current: it isn't shown.
 */
export function stockistFreshness(
  row: { brand_updated_at: string | null; reported_missing_at: string | null },
  now: Date = new Date()
): StockistFreshness {
  if (row.reported_missing_at) return 'reported'
  if (!row.brand_updated_at) return 'current'
  const age = now.getTime() - new Date(row.brand_updated_at).getTime()
  return age > STOCKIST_STALE_DAYS * DAY_MS ? 'stale' : 'current'
}

export const FRESHNESS_LABEL: Record<Exclude<StockistFreshness, 'current'>, string> = {
  stale: 'Not Updated in 3 Months',
  reported: 'A Shopper Said It’s Not There',
}

