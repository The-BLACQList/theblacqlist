// =============================================================================
// Put a reviewed receipt back to pending (ticket 428)
// =============================================================================
// The mirror of applyReceiptReview.ts. An approved receipt was counted in three
// places (spend_events, flow_nodes, flow_edges), and all three are taken back,
// so approving it again counts it once. The status moves first and only from
// the status the admin saw: two people pressing at once can't take the same
// purchase out twice.
//
// Server only: takes the service client.
// =============================================================================

import type { createServiceClient } from '@/lib/supabase/server'

type ServiceClient = ReturnType<typeof createServiceClient>

export type ReverseResult = { ok: true } | { ok: false; reason: 'moved_on' | 'failed' }

interface Total {
  id: string
  total_amount_cents: number
  transaction_count: number
}

/**
 * Take one purchase off a running total. The write repeats the count it read,
 * so a purchase counted in between is never lost; it reads again instead. A
 * total with nothing left in it goes away, as if it had never been made.
 */
async function takeOff(
  serviceClient: ServiceClient,
  table: 'flow_nodes' | 'flow_edges',
  find: () => PromiseLike<{ data: Total | null }>,
  amountCents: number,
  /** Nodes also carry the time of their last purchase; lines don't. */
  lastPurchase?: () => PromiseLike<{ data: { created_at: string } | null }>
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: total } = await find()
    if (!total) return
    const left = {
      total_amount_cents: Math.max(0, total.total_amount_cents - amountCents),
      transaction_count: total.transaction_count - 1,
    }
    const nodeLeft = lastPurchase && {
      ...left,
      last_transaction_at: (await lastPurchase()).data?.created_at ?? null,
    }
    const write =
      left.transaction_count <= 0
        ? serviceClient.from(table).delete()
        : nodeLeft
          ? serviceClient.from('flow_nodes').update(nodeLeft)
          : serviceClient.from(table).update(left)
    const { data: written } = await write
      .eq('id', total.id)
      .eq('transaction_count', total.transaction_count)
      .select('id')
    if (written?.length) return
  }
}

export async function reverseReceiptReview(
  serviceClient: ServiceClient,
  receiptId: string,
  from: 'approved' | 'rejected'
): Promise<ReverseResult> {
  const { data: before } = await serviceClient
    .from('receipt_uploads')
    .select('reviewed_by, reviewed_at, verified_by_role, rejection_reason')
    .eq('id', receiptId)
    .eq('status', from)
    .maybeSingle()
  if (!before) return { ok: false, reason: 'moved_on' }

  const { data: moved, error } = await serviceClient
    .from('receipt_uploads')
    .update({
      status: 'pending_review',
      reviewed_by: null,
      reviewed_at: null,
      verified_by_role: null,
      rejection_reason: null,
    })
    .eq('id', receiptId)
    .eq('status', from)
    .select('id')
  if (error) return { ok: false, reason: 'failed' }
  if (!moved?.length) return { ok: false, reason: 'moved_on' }
  if (from === 'rejected') return { ok: true }

  const { data: events, error: spendError } = await serviceClient
    .from('spend_events')
    .delete()
    .eq('receipt_upload_id', receiptId)
    .select('listing_id, city_id, amount_cents, aggregate_opt_out')
  if (spendError) {
    // Still counted, so it must still read as approved.
    await serviceClient
      .from('receipt_uploads')
      .update({ status: 'approved', ...before })
      .eq('id', receiptId)
      .eq('status', 'pending_review')
    return { ok: false, reason: 'failed' }
  }

  for (const event of events ?? []) {
    // An opted-out purchase never entered the totals.
    if (!event.listing_id || event.aggregate_opt_out) continue
    const node = (type: 'business' | 'city', entityId: string) =>
      serviceClient
        .from('flow_nodes')
        .select('id, total_amount_cents, transaction_count')
        .eq('node_type', type)
        .eq('entity_id', entityId)
        .maybeSingle()
    const lastPurchase = (column: 'listing_id' | 'city_id', id: string) => () =>
      serviceClient
        .from('spend_events')
        .select('created_at')
        .eq(column, id)
        .eq('aggregate_opt_out', false)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    const { listing_id: listingId, city_id: cityId, amount_cents: cents } = event

    if (cityId) {
      // The line between them first: it goes with its ends when they go.
      const [{ data: business }, { data: city }] = await Promise.all([
        node('business', listingId),
        node('city', cityId),
      ])
      if (business && city) {
        await takeOff(
          serviceClient,
          'flow_edges',
          () =>
            serviceClient
              .from('flow_edges')
              .select('id, total_amount_cents, transaction_count')
              .eq('source_node_id', business.id)
              .eq('target_node_id', city.id)
              .maybeSingle(),
          cents
        )
      }
      await takeOff(
        serviceClient,
        'flow_nodes',
        () => node('city', cityId),
        cents,
        lastPurchase('city_id', cityId)
      )
    }
    await takeOff(
      serviceClient,
      'flow_nodes',
      () => node('business', listingId),
      cents,
      lastPurchase('listing_id', listingId)
    )
  }
  return { ok: true }
}
