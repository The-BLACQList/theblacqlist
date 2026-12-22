import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowUpRight, TrendingUp, Building2, MapPin, Tag } from 'lucide-react'

import { CollectiveView } from '@/components/signed-in/member/CollectiveView'
import { isFeatureEnabled } from '@/lib/env'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { EmptyState } from '@/components/ui/empty-state'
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

function formatDollars(cents: number) {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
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

  // A receipt only feeds the breakdowns when it was matched to a listing at
  // submission: approveReceipt creates flow nodes `if (spendEvent &&
  // receipt.listing_id)`, and the category rollup above needs the same id.
  // Money can therefore be counted in the total while every panel is empty —
  // which reads as a broken page unless we say so. The aggregate threshold is a
  // second, independent reason for the same outcome: a matched business under
  // AGGREGATE_MIN_TRANSACTIONS is withheld, not missing. The empty-state body
  // names both causes.
  const hasBreakdowns = topBusinesses.length > 0 || topCities.length > 0 || topCategories.length > 0

  // Ticket 421: the Data template, only while the refresh flag is on. Same
  // reads and thresholds as below; the view only lays them out.
  if (isFeatureEnabled('signedInRefresh')) {
    return (
      <CollectiveView
        totals={totals}
        topBusinesses={topBusinesses}
        topCities={topCities}
        topCategories={topCategories}
      />
    )
  }

  return (
    <main>
      <div className="max-w-[720px] mx-auto space-y-8">
        {/* Header */}
        <div>
          <h1 className="font-headline text-3xl text-brand-black">The Collective</h1>
          <p className="font-subhead text-sm text-charcoal-soft mt-1 max-w-[480px]">
            Anonymized community data showing how people on The BLACQList are supporting the
            businesses on the list. No personal data is attached to these totals.
          </p>
        </div>

        {/* Hero stat */}
        <div className="rounded-2xl bg-brand-black text-white p-8">
          {totals ? (
            <>
              <p className="font-subhead text-sm text-white/50 font-semibold uppercase tracking-wide">
                Total spent by The Collective
              </p>
              <p className="font-headline text-5xl mt-2">{formatDollars(totals.amountCents)}</p>
              <p className="font-body text-sm text-white/50 mt-2">
                Across {totals.receipts} {totals.receipts === 1 ? 'receipt' : 'receipts'} submitted
                by our community
              </p>
            </>
          ) : (
            <>
              <p className="font-subhead text-sm text-white/70 font-semibold uppercase tracking-wide">
                The Collective
              </p>
              <p className="font-headline text-3xl mt-2">
                Totals Show at {AGGREGATE_MIN_TRANSACTIONS} Receipts
              </p>
              <p className="font-body text-sm text-white/70 mt-2">
                That means {AGGREGATE_MIN_TRANSACTIONS} counted receipts from everyone together. Add
                one from a business on the list to help build The Collective.
              </p>
            </>
          )}
          <div className="mt-6">
            <Link
              href="/account/receipts/new"
              className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors"
            >
              Add a Receipt
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {totals && !hasBreakdowns && (
          <div className="rounded-xl bg-white border border-charcoal/10">
            <EmptyState
              icon={Building2}
              iconClassName="text-charcoal-faint"
              heading="No Breakdowns Yet"
              body={`Spend breaks down by business, city, and category once an approved receipt is matched to a business on The BLACQList, and once ${AGGREGATE_MIN_TRANSACTIONS} or more transactions are behind that business or city. A receipt that wasn't matched, or that sits below the threshold, still counts toward the total above.`}
              action={{ label: 'View Your Receipts', href: '/account/receipts' }}
              className="py-10"
            />
          </div>
        )}

        {totals && hasBreakdowns && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Top businesses */}
            {topBusinesses.length > 0 && (
              <div className="rounded-xl bg-white border border-charcoal/10 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Building2 className="size-4 text-amber" aria-hidden="true" />
                  <h2 className="font-headline text-base text-brand-black">Top Businesses</h2>
                </div>
                <div className="space-y-3">
                  {topBusinesses.map((b, i) => (
                    <div key={b.entity_id} className="flex items-center gap-3">
                      <span className="font-subhead text-xs text-charcoal-faint w-5 text-right shrink-0">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-subhead text-sm font-semibold text-brand-black truncate">
                          {b.name}
                        </p>
                        <p className="font-body text-xs text-charcoal-soft">
                          {b.transaction_count} {b.transaction_count === 1 ? 'receipt' : 'receipts'}
                        </p>
                      </div>
                      <span className="font-subhead text-sm font-semibold text-brand-black tabular-nums shrink-0">
                        {formatDollars(b.total_amount_cents)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top cities */}
            {topCities.length > 0 && (
              <div className="rounded-xl bg-white border border-charcoal/10 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <MapPin className="size-4 text-amber" aria-hidden="true" />
                  <h2 className="font-headline text-base text-brand-black">Top Cities</h2>
                </div>
                <div className="space-y-3">
                  {topCities.map((c, i) => (
                    <div key={c.entity_id} className="flex items-center gap-3">
                      <span className="font-subhead text-xs text-charcoal-faint w-5 text-right shrink-0">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-subhead text-sm font-semibold text-brand-black truncate">
                          {c.name}
                        </p>
                        <p className="font-body text-xs text-charcoal-soft">
                          {c.transaction_count} {c.transaction_count === 1 ? 'receipt' : 'receipts'}
                        </p>
                      </div>
                      <span className="font-subhead text-sm font-semibold text-brand-black tabular-nums shrink-0">
                        {formatDollars(c.total_amount_cents)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top categories */}
            {topCategories.length > 0 && (
              <div className="rounded-xl bg-white border border-charcoal/10 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Tag className="size-4 text-amber" aria-hidden="true" />
                  <h2 className="font-headline text-base text-brand-black">Top Categories</h2>
                </div>
                <div className="space-y-3">
                  {topCategories.map((c, i) => (
                    <div key={c.entity_id} className="flex items-center gap-3">
                      <span className="font-subhead text-xs text-charcoal-faint w-5 text-right shrink-0">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-subhead text-sm font-semibold text-brand-black truncate">
                          {c.name}
                        </p>
                        <p className="font-body text-xs text-charcoal-soft">
                          {c.transaction_count} {c.transaction_count === 1 ? 'receipt' : 'receipts'}
                        </p>
                      </div>
                      <span className="font-subhead text-sm font-semibold text-brand-black tabular-nums shrink-0">
                        {formatDollars(c.total_amount_cents)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Privacy note */}
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-white border border-charcoal/10">
          <TrendingUp className="size-4 text-charcoal-faint shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-body text-xs text-charcoal-soft leading-relaxed">
            All totals are aggregated. Individual receipts are never shown publicly. Users who opt
            out are excluded from community totals.
          </p>
        </div>
      </div>
    </main>
  )
}
