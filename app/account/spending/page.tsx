import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { SpendingView } from '@/components/signed-in/member/SpendingView'
import { createServiceClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import {
  buildCategoryBreakdown,
  buildMonthSeries,
  buildTotals,
  type PersonalReceipt,
} from '@/lib/spend/personal-spend'

export const metadata: Metadata = { title: 'My Spending' }

/**
 * The user's own counted spend, by month and by category (ledger 4.1c).
 *
 * ── This is the private counterpart to /account/community-spend ─────────────
 * That page answers "where does the community's money go" and is deliberately
 * blunted: businesses and cities below AGGREGATE_MIN_TRANSACTIONS are withheld
 * because naming a business next to a dollar figure when only one or two people
 * shopped there can identify the shopper. **None of that applies on this page.**
 * Every row here belongs to the signed-in user, so the reader is the subject —
 * applying the threshold would hide someone's own money from them. The privacy
 * obligation on this surface is the other one: these rows must never reach
 * anyone else, which is what `.eq('user_id', user.id)` below enforces.
 *
 * ── Why the service client ─────────────────────────────────────────────────
 * Same reason as every other spend surface: reads go through the service client
 * with an explicit owner filter rather than leaning on RLS, so the permissive
 * `USING (true)` grants on the aggregate tables stay removable. `receipt_uploads`
 * does have a real owner policy (`receipt_uploads_owner_select`), so the filter
 * here is belt-and-braces — but it is the *only* thing standing between one
 * user and another's receipts on this code path. Do not drop it.
 *
 * ── aggregate_opt_out is not consulted ─────────────────────────────────────
 * That flag excludes a receipt from the *community* aggregate. It was never a
 * request to be hidden from oneself, and the footnote below says so plainly so
 * the number never looks like a bug to someone who opted out.
 */
export default async function MySpendingPage() {
  const user = await getRequestUser()
  if (!user) redirect('/sign-in?next=/account/spending')

  const serviceClient = createServiceClient()

  const { data: receiptRows } = await serviceClient
    .from('receipt_uploads')
    .select('amount_cents, purchase_date, status, listing_id')
    .eq('user_id', user.id)
    .order('purchase_date', { ascending: false })

  const receipts: PersonalReceipt[] = receiptRows ?? []
  const totals = buildTotals(receipts)

  // The trend window ends on the current month, so an empty current month still
  // renders as a zero bar rather than the series quietly ending in the past.
  const now = new Date()
  const endMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const months = buildMonthSeries(receipts, endMonthKey)

  // Category names in two hops, mirroring /account/community-spend: listings ->
  // category_id, then categories -> name. `listings` carries several foreign
  // keys, so a nested embed would need a disambiguating hint; two small `.in()`
  // reads are clearer and are what the community page already proved out.
  const approvedListingIds = Array.from(
    new Set(
      receipts.filter((r) => r.status === 'approved' && r.listing_id).map((r) => r.listing_id!)
    )
  )

  const categoryIdByListingId = new Map<string, string | null>()
  const categoryNameById = new Map<string, string>()

  if (approvedListingIds.length > 0) {
    const { data: listingRows } = await serviceClient
      .from('listings')
      .select('id, category_id')
      .in('id', approvedListingIds)

    for (const row of listingRows ?? []) {
      categoryIdByListingId.set(row.id, (row.category_id as string | null) ?? null)
    }

    const categoryIds = Array.from(
      new Set(Array.from(categoryIdByListingId.values()).filter((id): id is string => !!id))
    )

    if (categoryIds.length > 0) {
      const { data: categoryRows } = await serviceClient
        .from('categories')
        .select('id, name')
        .in('id', categoryIds)

      for (const row of categoryRows ?? []) {
        categoryNameById.set(row.id, row.name as string)
      }
    }
  }

  const categories = buildCategoryBreakdown(receipts, categoryIdByListingId, categoryNameById)
  const monthsWithSpend = months.filter((m) => m.amountCents > 0)
  const busiestMonth = monthsWithSpend.reduce<(typeof months)[number] | null>(
    (best, m) => (best === null || m.amountCents > best.amountCents ? m : best),
    null
  )
  const windowTotal = months.reduce((sum, m) => sum + m.amountCents, 0)
  const averagePerActiveMonth =
    monthsWithSpend.length > 0 ? Math.round(windowTotal / monthsWithSpend.length) : 0

  // Ticket 421: the Data template.
  return (
    <SpendingView
      totals={totals}
      months={months}
      categories={categories}
      monthsWithSpend={monthsWithSpend.length}
      averagePerActiveMonth={averagePerActiveMonth}
      busiestMonth={busiestMonth}
    />
  )
}
