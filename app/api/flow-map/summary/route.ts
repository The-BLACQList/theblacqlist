import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { readCountedSpend } from '@/lib/spend/counted-spend'
import { communityTotals } from '@/lib/spend/aggregate-privacy'
import { publishableIds, readTopEdges, readTopNodes } from '@/lib/spend/publishable-spend'

// GET /api/flow-map/summary
// Public. Returns anonymized aggregate flow data.
// Cache: 1 hour ISR.
//
// Every per-entity result — business nodes, city nodes, edges — needs enough
// receipts from enough different people (lib/spend/publishable-spend.ts, ticket
// 493), so no row here can stand for one person's spending.
export const revalidate = 3600

export async function GET() {
  const serviceClient = createServiceClient()

  // Total spend from non-opt-out spend_events
  const { data: rows, error: spendError } = await readCountedSpend(serviceClient)

  if (spendError) {
    return NextResponse.json(
      { error: 'Failed to load flow data.', code: 'SERVER_ERROR' },
      { status: 500 }
    )
  }

  // Null while too few receipts or people are counted site-wide (tickets 286, 493).
  const totals = communityTotals(rows)
  const publishable = publishableIds(rows)

  // Top business nodes
  const { data: businessNodes } = await readTopNodes(serviceClient, 'business', publishable, 10)

  const businessIds = businessNodes.map((n) => n.entity_id)
  let businessMap: Record<string, { name: string; slug: string }> = {}
  if (businessIds.length > 0) {
    const { data: listings } = await serviceClient
      .from('listings')
      .select('id, name, slug')
      .in('id', businessIds)
    businessMap = Object.fromEntries(
      (listings ?? []).map((l) => [l.id, { name: l.name, slug: l.slug }])
    )
  }

  const topBusinesses = businessNodes.map((n) => ({
    entity_id: n.entity_id,
    name: businessMap[n.entity_id]?.name ?? 'Unknown Business',
    slug: businessMap[n.entity_id]?.slug ?? '',
    total_amount_cents: n.total_amount_cents,
    transaction_count: n.transaction_count,
  }))

  // Top city nodes
  const { data: cityNodes } = await readTopNodes(serviceClient, 'city', publishable, 10)

  const cityIds = cityNodes.map((n) => n.entity_id)
  let cityMap: Record<string, string> = {}
  if (cityIds.length > 0) {
    const { data: cities } = await serviceClient.from('cities').select('id, name').in('id', cityIds)
    cityMap = Object.fromEntries((cities ?? []).map((c) => [c.id, c.name]))
  }

  const topCities = cityNodes.map((n) => ({
    entity_id: n.entity_id,
    name: cityMap[n.entity_id] ?? 'Unknown City',
    total_amount_cents: n.total_amount_cents,
    transaction_count: n.transaction_count,
  }))

  // Business-to-city connections that clear the same bar on their own.
  const { data: edges } = await readTopEdges(serviceClient, publishable, 50)

  return NextResponse.json({
    data: {
      total_amount_cents: totals?.amountCents ?? null,
      total_transactions: totals?.receipts ?? null,
      unique_businesses: totals?.businesses ?? null,
      top_businesses: topBusinesses,
      top_cities: topCities,
      edges,
    },
  })
}
