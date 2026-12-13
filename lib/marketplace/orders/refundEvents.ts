import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'

import type { Database } from '@/lib/supabase/types'

import { alertAdmins } from './notify'

// Shop sweep M2. Stripe can change a refund after our code saw it, and the
// Dashboard can refund without our code at all. Both used to go unheard.
//
//   * A refund of ours fails at the bank (refund.failed, or a refund event
//     whose status is failed or canceled). Pending row: it fails and reopens,
//     so the next try is a fresh refund. Finished row: the ledger already
//     counts the money as back with the shopper and may have cut the seller,
//     so nothing is undone by code; the row's error says so, a
//     'refund_failed' event is written and a person is told.
//   * A refund on a Shop order with no refunds row (made in the Dashboard):
//     a person is told, because the books, the seller's payout and the order
//     status don't know about it.
//
// Refunds on anything that is not a Shop order are ignored.

type Service = SupabaseClient<Database>

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`

function paymentIntentOf(refund: Stripe.Refund): string | null {
  const pi = refund.payment_intent
  return typeof pi === 'string' ? pi : (pi?.id ?? null)
}

export async function handleRefundEvent(service: Service, type: string, refund: Stripe.Refund): Promise<void> {
  const rowId = refund.metadata?.refund_row_id
  const failed = type === 'refund.failed' || refund.status === 'failed' || refund.status === 'canceled'

  if (rowId) {
    const { data: row, error } = await service
      .from('refunds')
      .select('id, order_id, seller_order_id, status, amount_cents, error')
      .eq('id', rowId)
      .maybeSingle()
    if (error) throw new Error(`refund ${refund.id}: row ${rowId} read failed (${error.code})`)
    if (!row) {
      const order = await shopOrder(service, refund)
      if (order) {
        await alertAdmins(
          order.public_ref,
          `Stripe refund ${refund.id} names refund row ${rowId}, which is not in the database. Check the order's refunds by hand.`,
          order.id
        )
      }
      return
    }
    if (!failed) return

    if (row.status === 'pending') {
      const { error: failErr } = await service.rpc('fail_refund', {
        p_refund_id: row.id,
        p_error: `Stripe: ${refund.failure_reason ?? refund.status ?? 'failed'}`,
      })
      if (failErr) throw new Error(`refund ${refund.id}: fail_refund failed (${failErr.code})`)
      return
    }
    if (row.status !== 'succeeded') return

    // Once per Stripe refund, whichever failure event lands first. Stripe
    // sends refund.failed and charge.refund.updated together, so a read
    // then write let both through. Only this handler writes error on a
    // finished row, so setting it while still empty is the claim: the
    // second event's update matches no row and stops here.
    const reason = refund.failure_reason ?? refund.status ?? 'failed'
    const { data: claimed, error: claimErr } = await service
      .from('refunds')
      .update({ error: `Stripe refund ${refund.status} after it was recorded: ${reason}`.slice(0, 300) })
      .eq('id', row.id)
      .eq('status', 'succeeded')
      .is('error', null)
      .select('id')
    if (claimErr) throw new Error(`refund ${refund.id}: row ${row.id} update failed (${claimErr.code})`)
    if (!claimed || claimed.length === 0) return

    await service.from('order_events').insert({
      order_id: row.order_id,
      seller_order_id: row.seller_order_id,
      kind: 'refund_failed',
      detail: { refund_id: row.id, stripe_refund_id: refund.id, amount_cents: row.amount_cents, reason },
    })
    const { data: order } = await service.from('orders').select('public_ref').eq('id', row.order_id).maybeSingle()
    await alertAdmins(
      order?.public_ref ?? row.order_id,
      `Stripe says refund ${refund.id} of ${dollars(row.amount_cents)} ${refund.status}: ${reason}. ` +
        `The books already count it as refunded and the seller's share may have been cut. ` +
        `The shopper does not have the money: contact them and refund another way, then fix the refund row ${row.id}.`,
      row.order_id
    )
    return
  }

  // No row of ours: a refund made outside The BLACQList.
  if (type !== 'refund.created') return
  const order = await shopOrder(service, refund)
  if (!order) return
  await alertAdmins(
    order.public_ref,
    `A refund of ${dollars(refund.amount)} was made in Stripe, refund ${refund.id}, without going through The BLACQList. ` +
      `The order, the seller's payout and what the seller owes do not know about it. ` +
      `Check the order and the seller's payout by hand.`,
    order.id
  )
}

async function shopOrder(service: Service, refund: Stripe.Refund): Promise<{ id: string; public_ref: string } | null> {
  const pi = paymentIntentOf(refund)
  if (!pi) return null
  const { data, error } = await service
    .from('orders')
    .select('id, public_ref')
    .eq('stripe_payment_intent_id', pi)
    .maybeSingle()
  if (error) throw new Error(`refund ${refund.id}: order read failed (${error.code})`)
  return data ?? null
}
