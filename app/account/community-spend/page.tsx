import type { Metadata } from 'next'

import { CollectiveView } from '@/components/signed-in/member/CollectiveView'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { readInBatches } from '@/lib/supabase/read-all'
import { readCountedSpend } from '@/lib/spend/counted-spend'
import { AGGREGATE_MIN_TRANSACTIONS, communityTotals } from '@/lib/spend/aggregate-privacy'

export const metadata: Metadata = {
  title: 'The Collective',
  description: 'See how much our community has spent with the businesses on The BLACQList.',
}

interface SpendNode {
  entity_id: string
  name: string
  total_amount_cents: number
  transaction_count: number
}

export default async function CommunitySpendPage() {
  const supabase = await createClient()

  // The three aggregate tables (spend_events, flow_nodes, flow_edges) are read
  // through the SERVICE client on every surface, this one included.
  //
  // They used to be read here with the user-scoped client, which worked because
  // the migration grants `TO anon, authenticated USING (true)` on all three. That
  // policy is the hole: it lets anyone query the same rows directly through
  // PostgREST with the publishable key that ships in every page bundle —
  // unfiltered, including rows below the aggregate threshold and rows whose
  // owner set aggregate_opt_out. An app-layer .gte() cannot fence a table anyone
  // can read around it.
  //
  // Reading through the service client on every surface is what makes those
  // policies removable. Once no user-scoped client depends on them, the grants
  // can be dropped and these tables become server-only, with the threshold and
  // the opt-out enforced in the one place they are actually applied. The policy
  // change is a migration and its own GATE-DATA; this is the step that has to
  // land first, because doing it in the other order silently empties this page.
  //
  // Every figure below is a community aggregate, not the signed-in user's rows.
  const serviceClient = createServiceClient()

  const { data: spendRows } = await readCountedSpend(serviceClient)

  // Null until enough receipts are counted site-wide (ticket 286).
  const totals = communityTotals(spendRows)

  // Top businesses. Gated at the same threshold /flow-map publishes — this page
  // names a business next to its exact dollar total, which is the disclosure the
  // threshold exists to prevent below the bar.
  const { data: topBusinessNodes } = await serviceClient
    .from('flow_nodes')
    .select('entity_id, total_amount_cents, transaction_count')
    .eq('node_type', 'business')
    .gte('transaction_count', AGGREGATE_MIN_TRANSACTIONS)
    .order('total_amount_cents', { ascending: false })
    .limit(8)

  const businessIds = (topBusinessNodes ?? []).map((n) => n.entity_id)
  let businessNames: Record<string, { name: string; slug: string }> = {}
  if (businessIds.length > 0) {
    const { data: listings } = await supabase
      .from('listings')
      .select('id, name, slug')
      .in('id', businessIds)
    businessNames = Object.fromEntries(
      (listings ?? []).map((l) => [l.id, { name: l.name, slug: l.slug }])
    )
  }

  const topBusinesses: SpendNode[] = (topBusinessNodes ?? []).map((n) => ({
    entity_id: n.entity_id,
    name: businessNames[n.entity_id]?.name ?? 'Unknown Business',
    total_amount_cents: n.total_amount_cents,
    transaction_count: n.transaction_count,
  }))

  // Top cities
  const { data: topCityNodes } = await serviceClient
    .from('flow_nodes')
    .select('entity_id, total_amount_cents, transaction_count')
    .eq('node_type', 'city')
    .gte('transaction_count', AGGREGATE_MIN_TRANSACTIONS)
    .order('total_amount_cents', { ascending: false })
    .limit(8)

  const cityIds = (topCityNodes ?? []).map((n) => n.entity_id)
  let cityNames: Record<string, string> = {}
  if (cityIds.length > 0) {
    const { data: cities } = await supabase.from('cities').select('id, name').in('id', cityIds)
    cityNames = Object.fromEntries((cities ?? []).map((c) => [c.id, c.name]))
  }

  const topCities: SpendNode[] = (topCityNodes ?? []).map((n) => ({
    entity_id: n.entity_id,
    name: cityNames[n.entity_id] ?? 'Unknown City',
    total_amount_cents: n.total_amount_cents,
    transaction_count: n.transaction_count,
  }))

  // Top categories — computed at read time from spend_events -> listings.category_id
  // -> categories. There is no 'category' flow_node type (flow_nodes' CHECK permits
  // 'business' | 'city' only), and adding one would need a migration for a number
  // that a join already answers. Totals only: no user, no receipt, no listing named.
  const spentListingIds = Array.from(
    new Set(spendRows.map((r) => r.listing_id).filter((id): id is string => Boolean(id)))
  )

  let topCategories: SpendNode[] = []
  // Held with the totals: one receipt in a category is that receipt's amount.
  if (totals && spentListingIds.length > 0) {
    const { data: listingCategories } = await readInBatches(spentListingIds, (ids) =>
      supabase.from('listings').select('id, category_id').in('id', ids)
    )

    const categoryByListing = new Map(listingCategories.map((l) => [l.id, l.category_id as string]))

    const totals = new Map<string, { amount: number; count: number }>()
    for (const row of spendRows) {
      if (!row.listing_id) continue
      const categoryId = categoryByListing.get(row.listing_id)
      if (!categoryId) continue
      const current = totals.get(categoryId) ?? { amount: 0, count: 0 }
      totals.set(categoryId, {
        amount: current.amount + row.amount_cents,
        count: current.count + 1,
      })
    }

    if (totals.size > 0) {
      const { data: categories } = await supabase
        .from('categories')
        .select('id, name')
        .in('id', Array.from(totals.keys()))

      const categoryNames = new Map((categories ?? []).map((c) => [c.id, c.name]))

      topCategories = Array.from(totals.entries())
        .map(([categoryId, t]) => ({
          entity_id: categoryId,
          name: categoryNames.get(categoryId) ?? 'Uncategorized',
          total_amount_cents: t.amount,
          transaction_count: t.count,
        }))
        .sort((a, b) => b.total_amount_cents - a.total_amount_cents)
        .slice(0, 8)
    }
  }

  // Ticket 421: the Data template. The
  // view only lays the numbers out.
  return (
    <CollectiveView
      totals={totals}
      topBusinesses={topBusinesses}
      topCities={topCities}
      topCategories={topCategories}
    />
  )
}
