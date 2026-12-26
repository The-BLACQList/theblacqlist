import type { createServiceClient } from '@/lib/supabase/server'
import { readInBatches, type ReadAllResult } from '@/lib/supabase/read-all'
import { applyAggregateThreshold, clearsPrivacyBar } from './aggregate-privacy'
import type { CountedSpendRow } from './counted-spend'

/**
 * Which businesses, cities and connections may be published by total (ticket 493).
 *
 * `flow_nodes` and `flow_edges` hold the totals but only count receipts, not the
 * people behind them. So the people are counted here, from the same rows the
 * community totals add up, and the totals are then read only for the ids that
 * pass. A row that doesn't pass never leaves the database.
 */

type ServiceClient = ReturnType<typeof createServiceClient>

export interface PublishableIds {
  businesses: ReadonlySet<string>
  cities: ReadonlySet<string>
  /** Business and city together, as `pairKey` writes them. */
  pairs: ReadonlySet<string>
}

const pairKey = (listingId: string, cityId: string) => `${listingId}:${cityId}`

/** The keys whose receipts clear the bar. Rows without a key are left out. */
export function publishableKeys(
  rows: readonly CountedSpendRow[],
  keyOf: (row: CountedSpendRow) => string | null | undefined
): Set<string> {
  const groups = new Map<string, CountedSpendRow[]>()
  for (const row of rows) {
    const key = keyOf(row)
    if (!key) continue
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return new Set([...groups].filter(([, group]) => clearsPrivacyBar(group)).map(([key]) => key))
}

export function publishableIds(rows: readonly CountedSpendRow[]): PublishableIds {
  return {
    businesses: publishableKeys(rows, (r) => r.listing_id),
    cities: publishableKeys(rows, (r) => r.city_id),
    pairs: publishableKeys(rows, (r) =>
      r.listing_id && r.city_id ? pairKey(r.listing_id, r.city_id) : null
    ),
  }
}

/**
 * Receipts the Latest list may name, newest first: only those at a business
 * that clears the bar itself. A name and a day at any other business could be
 * one shopper's receipt.
 */
export function latestPublishable(
  rows: readonly CountedSpendRow[],
  businesses: ReadonlySet<string>
): (CountedSpendRow & { listing_id: string })[] {
  return rows
    .filter(
      (r): r is CountedSpendRow & { listing_id: string } =>
        r.listing_id !== null && businesses.has(r.listing_id)
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export interface PublishedNode {
  entity_id: string
  total_amount_cents: number
  transaction_count: number
}

const byAmount = (a: { total_amount_cents: number }, b: { total_amount_cents: number }) =>
  b.total_amount_cents - a.total_amount_cents

/** The largest totals of one kind that may be published. Any failed read fails it all. */
export async function readTopNodes(
  serviceClient: ServiceClient,
  nodeType: 'business' | 'city',
  publishable: PublishableIds,
  limit: number
): Promise<ReadAllResult<PublishedNode>> {
  const ids = [...(nodeType === 'business' ? publishable.businesses : publishable.cities)]
  const { data, error } = await readInBatches(ids, (batch) =>
    applyAggregateThreshold(
      serviceClient
        .from('flow_nodes')
        .select('entity_id, total_amount_cents, transaction_count')
        .eq('node_type', nodeType)
        .in('entity_id', batch)
    )
  )
  return { data: data.sort(byAmount).slice(0, limit), error }
}

export interface PublishedEdge {
  id: string
  source_node_id: string
  target_node_id: string
  total_amount_cents: number
  transaction_count: number
}

/** The largest business-to-city connections that may be published. */
export async function readTopEdges(
  serviceClient: ServiceClient,
  publishable: PublishableIds,
  limit: number
): Promise<ReadAllResult<PublishedEdge>> {
  // A pair that clears the bar means its business and its city clear it too.
  const readNodes = (nodeType: 'business' | 'city', ids: ReadonlySet<string>) =>
    readInBatches([...ids], (batch) =>
      serviceClient
        .from('flow_nodes')
        .select('id, entity_id')
        .eq('node_type', nodeType)
        .in('entity_id', batch)
    )
  const [businesses, cities] = await Promise.all([
    readNodes('business', publishable.businesses),
    readNodes('city', publishable.cities),
  ])
  const nodesError = businesses.error ?? cities.error
  if (nodesError) return { data: [], error: nodesError }

  const entityOf = new Map([...businesses.data, ...cities.data].map((n) => [n.id, n.entity_id]))
  const { data, error } = await readInBatches(
    businesses.data.map((n) => n.id),
    (batch) =>
      applyAggregateThreshold(
        serviceClient
          .from('flow_edges')
          .select('id, source_node_id, target_node_id, total_amount_cents, transaction_count')
          .in('source_node_id', batch)
      )
  )
  return {
    data: data
      .filter((e) => {
        const listingId = entityOf.get(e.source_node_id)
        const cityId = entityOf.get(e.target_node_id)
        return !!listingId && !!cityId && publishable.pairs.has(pairKey(listingId, cityId))
      })
      .sort(byAmount)
      .slice(0, limit),
    error,
  }
}
