import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { alertAdmins } from '@/lib/marketplace/orders/notify'
import { stripe } from '@/lib/stripe/client'
import type { Database } from '@/lib/supabase/types'

// Ticket 228. The one refund path for a shop's part of an order. Sellers
// (in full, by item or by amount), the admin, 227's cancels, case outcomes,
// a digital change-of-mind and a lost dispute all come through here, so the
// money rules live in one place (fees-and-payouts §7):
//
//   * The shopper gets back the goods (items and shipping) asked for, plus
//     the tax on them. Tax is refunded from what we hold.
//   * The seller repays the goods. The BLACQList keeps its fee and the card
//     share. Before the transfer, that comes off the transfer; after it, we
//     reverse the transfer; whatever is left is owed and taken from the
//     seller's next transfers (apply_seller_offset in the transfer job).
//   * When the refund is our error (sellerPays false), the seller owes
//     nothing and is still paid.
//
// The refunds row is reserved before Stripe is called (begin_refund), so a
// double click, a retried cron or a redelivered webhook never refunds twice.

type Service = SupabaseClient<Database>

export type RefundSource =
  | 'seller'
  | 'admin'
  | 'auto_late'
  | 'buyer_delay'
  | 'buyer_request'
  | 'buyer_digital'
  | 'case'
  | 'dispute'

export type RefundScope =
  | { kind: 'full' }
  /** Lines and how many of each. No shipping comes back on a by-item refund. */
  | { kind: 'items'; items: { orderItemId: string; quantity: number }[] }
  /** A goods amount in cents; the matching tax is added. */
  | { kind: 'amount'; goodsCents: number }

export interface RefundRequest {
  partId: string
  scope: RefundScope
  source: RefundSource
  reason?: string | null
  /** Who asked (profile id), for the record. */
  createdBy?: string | null
  /** Same key, same refund. Defaults to a fresh one per call. */
  requestKey?: string
  /** False when the refund is our error: the seller owes nothing. */
  sellerPays?: boolean
  /** A lost dispute's fee share, owed on top of the goods. */
  disputeFeeCents?: number
  /** A lost dispute: the bank already took the money, so no Stripe refund. */
  noStripeRefund?: boolean
}

export type RefundResult =
  | {
      ok: true
      refundId: string
      amountCents: number
      goodsCents: number
      taxCents: number
      owedCents: number
      stripeRefundId: string | null
      /** False when this request key had already finished. */
      changed: boolean
    }
  | { ok: false; error: string; code: 'not_found' | 'nothing_left' | 'too_much' | 'not_allowed' | 'stripe' | 'failed' }

// ─── Amounts (pure) ──────────────────────────────────────────────────────────

export interface PartMoney {
  items_cents: number
  shipping_cents: number
  tax_cents: number
}

export interface LineMoney {
  id: string
  unit_price_cents: number
  quantity: number
  tax_cents: number
}

export interface Refunded {
  goodsCents: number
  taxCents: number
  /** Units already refunded, per order line. */
  units: Map<string, number>
}

export type Amounts =
  | { ok: true; goodsCents: number; taxCents: number; items: { order_item_id: string; quantity: number }[] }
  | { ok: false; code: 'nothing_left' | 'too_much'; error: string }

/**
 * What a refund of `scope` gives back, given what was already refunded.
 * Tax follows the goods: by line it is the line's own tax share, by amount
 * it is the part's tax in proportion to its goods (returns policy §4).
 */
export function refundAmounts(part: PartMoney, lines: LineMoney[], done: Refunded, scope: RefundScope): Amounts {
  const goodsTotal = part.items_cents + part.shipping_cents
  const goodsLeft = goodsTotal - done.goodsCents
  const taxLeft = part.tax_cents - done.taxCents
  if (goodsLeft <= 0 && taxLeft <= 0) return { ok: false, code: 'nothing_left', error: 'This order has been refunded in full.' }

  if (scope.kind === 'full') {
    return { ok: true, goodsCents: Math.max(goodsLeft, 0), taxCents: Math.max(taxLeft, 0), items: [] }
  }

  if (scope.kind === 'amount') {
    const goods = Math.round(scope.goodsCents)
    if (!Number.isFinite(goods) || goods <= 0) return { ok: false, code: 'too_much', error: 'Enter an amount above $0.' }
    if (goods > goodsLeft) return { ok: false, code: 'too_much', error: 'That is more than is left to refund on this order.' }
    const tax = goods === goodsLeft ? taxLeft : Math.min(Math.round((part.tax_cents * goods) / goodsTotal), taxLeft)
    return { ok: true, goodsCents: goods, taxCents: Math.max(tax, 0), items: [] }
  }

  const byId = new Map(lines.map((l) => [l.id, l]))
  const wanted = new Map<string, number>()
  for (const it of scope.items) {
    if (!Number.isInteger(it.quantity) || it.quantity < 0) return { ok: false, code: 'too_much', error: 'Pick how many to refund.' }
    if (it.quantity === 0) continue
    wanted.set(it.orderItemId, (wanted.get(it.orderItemId) ?? 0) + it.quantity)
  }
  if (wanted.size === 0) return { ok: false, code: 'too_much', error: 'Pick at least one item to refund.' }

  let goods = 0
  let tax = 0
  const items: { order_item_id: string; quantity: number }[] = []
  for (const [id, qty] of wanted) {
    const line = byId.get(id)
    if (!line) return { ok: false, code: 'too_much', error: 'That item is not on this order.' }
    if (qty + (done.units.get(id) ?? 0) > line.quantity) {
      return { ok: false, code: 'too_much', error: `Only ${line.quantity - (done.units.get(id) ?? 0)} left to refund on one item.` }
    }
    goods += line.unit_price_cents * qty
    tax += Math.round((line.tax_cents * qty) / line.quantity)
    items.push({ order_item_id: id, quantity: qty })
  }
  if (goods > goodsLeft) return { ok: false, code: 'too_much', error: 'That is more than is left to refund on this order.' }
  return { ok: true, goodsCents: goods, taxCents: Math.min(tax, Math.max(taxLeft, 0)), items }
}

/** Sums what earlier, not-failed refunds on a part took. */
export function refundedSoFar(rows: { goods_cents: number; tax_cents: number; items: unknown; status: string }[]): Refunded {
  const done: Refunded = { goodsCents: 0, taxCents: 0, units: new Map() }
  for (const r of rows) {
    if (r.status === 'failed') continue
    done.goodsCents += r.goods_cents
    done.taxCents += r.tax_cents
    for (const it of Array.isArray(r.items) ? (r.items as { order_item_id?: string; quantity?: number }[]) : []) {
      if (!it?.order_item_id || !it.quantity) continue
      done.units.set(it.order_item_id, (done.units.get(it.order_item_id) ?? 0) + it.quantity)
    }
  }
  return done
}

// ─── The refund ──────────────────────────────────────────────────────────────

const ERRORS = {
  not_found: 'Order not found.',
  not_allowed: 'This order cannot be refunded here.',
  too_much: 'That is more than is left to refund on this order.',
  stripe: 'The refund did not go through. Please try again.',
  failed: 'Something went wrong. Please try again.',
} as const

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`

/**
 * False only when Stripe answered and refused (a card or request error):
 * then no refund exists. A dropped connection, a 5xx or anything unknown
 * may have refunded.
 */
export function refundMayHaveHappened(err: unknown): boolean {
  const e = err as { type?: string; statusCode?: number } | null
  if (!e || typeof e !== 'object') return true
  if (e.type === 'StripeConnectionError' || e.type === 'StripeAPIError') return true
  if (typeof e.statusCode === 'number') return e.statusCode >= 500
  return !(
    e.type === 'StripeCardError' ||
    e.type === 'StripeInvalidRequestError' ||
    e.type === 'StripeIdempotencyError' ||
    e.type === 'StripeAuthenticationError' ||
    e.type === 'StripePermissionError' ||
    e.type === 'StripeRateLimitError'
  )
}

/** A live Stripe refund made for this refunds row, by metadata; null if none or Stripe can't say. */
async function findRefund(paymentIntent: string, rowId: string): Promise<string | null> {
  try {
    const list = await stripe.refunds.list({ payment_intent: paymentIntent, limit: 100 })
    const match = list.data.find(
      (r) => r.metadata?.refund_row_id === rowId && r.status !== 'failed' && r.status !== 'canceled'
    )
    return match?.id ?? null
  } catch {
    return null
  }
}

/**
 * Refund (part of) one shop's part of an order. Safe to call twice with the
 * same requestKey: the second call returns the first refund.
 */
export async function refundSellerOrder(service: Service, req: RefundRequest): Promise<RefundResult> {
  const { data: part } = await service
    .from('seller_orders')
    .select('id, order_id, items_cents, shipping_cents, tax_cents, refunded_cents, transfer_status, transfer_id')
    .eq('id', req.partId)
    .maybeSingle()
  if (!part) return { ok: false, code: 'not_found', error: ERRORS.not_found }

  const { data: order } = await service
    .from('orders')
    .select('id, public_ref, status, stripe_payment_intent_id')
    .eq('id', part.order_id)
    .maybeSingle()
  if (!order) return { ok: false, code: 'not_found', error: ERRORS.not_found }
  if (!req.noStripeRefund && !order.stripe_payment_intent_id) {
    return { ok: false, code: 'not_allowed', error: ERRORS.not_allowed }
  }

  // An earlier finished refund under this key: hand it back, change nothing.
  if (req.requestKey) {
    const { data: earlier } = await service
      .from('refunds')
      .select('id, status, amount_cents, goods_cents, tax_cents, owed_cents, stripe_refund_id, seller_order_id')
      .eq('request_key', req.requestKey)
      .maybeSingle()
    if (earlier?.status === 'succeeded' && earlier.seller_order_id === part.id) {
      return {
        ok: true,
        refundId: earlier.id,
        amountCents: earlier.amount_cents,
        goodsCents: earlier.goods_cents,
        taxCents: earlier.tax_cents,
        owedCents: earlier.owed_cents,
        stripeRefundId: earlier.stripe_refund_id,
        changed: false,
      }
    }
  }

  const [{ data: lines }, { data: rows }] = await Promise.all([
    service.from('order_items').select('id, unit_price_cents, quantity, tax_cents').eq('seller_order_id', part.id),
    service
      .from('refunds')
      .select('goods_cents, tax_cents, items, status, request_key')
      .eq('seller_order_id', part.id),
  ])
  const done = refundedSoFar((rows ?? []).filter((r) => r.request_key !== req.requestKey))
  // A part refunded before the refunds table (227's cancels) has no rows.
  if ((rows ?? []).length === 0 && part.refunded_cents > 0) {
    return { ok: false, code: 'nothing_left', error: 'This order has been refunded in full.' }
  }
  const amounts = refundAmounts(part, lines ?? [], done, req.scope)
  if (!amounts.ok) return { ok: false, code: amounts.code, error: amounts.error }

  const requestKey = req.requestKey ?? `${req.source}:${part.id}:${crypto.randomUUID()}`
  const { data: refundId, error: beginErr } = await service.rpc('begin_refund', {
    p_seller_order_id: part.id,
    p_request_key: requestKey,
    p_source: req.source,
    p_reason: (req.reason ?? '').slice(0, 500),
    p_items: amounts.items,
    p_goods_cents: amounts.goodsCents,
    p_tax_cents: amounts.taxCents,
    p_seller_pays: req.sellerPays ?? true,
    p_dispute_fee: Math.max(0, Math.round(req.disputeFeeCents ?? 0)),
    // The generated type says string; the function takes null for "nobody".
    p_created_by: req.createdBy ?? (null as unknown as string),
  })
  if (beginErr || !refundId) {
    const msg = beginErr?.message ?? ''
    if (msg.includes('refund_exceeds_part')) return { ok: false, code: 'too_much', error: ERRORS.too_much }
    if (msg.includes('refund_not_allowed')) return { ok: false, code: 'not_allowed', error: ERRORS.not_allowed }
    console.error(`[refund] begin_refund ${part.id} failed (${beginErr?.code})`)
    return { ok: false, code: 'failed', error: ERRORS.failed }
  }

  const { data: row } = await service
    .from('refunds')
    .select('id, status, amount_cents, goods_cents, tax_cents, owed_cents, stripe_refund_id, seller_pays, finished_at')
    .eq('id', refundId)
    .single()
  if (!row) return { ok: false, code: 'failed', error: ERRORS.failed }
  if (row.status === 'succeeded') {
    return {
      ok: true,
      refundId: row.id,
      amountCents: row.amount_cents,
      goodsCents: row.goods_cents,
      taxCents: row.tax_cents,
      owedCents: row.owed_cents,
      stripeRefundId: row.stripe_refund_id,
      changed: false,
    }
  }
  // A reopened failed row keeps its failure time: a new Stripe key per try,
  // the same key for two clicks on one try.
  const attempt = row.finished_at ? new Date(row.finished_at).getTime().toString(36) : 'first'

  // 1. The shopper's money.
  let stripeRefundId: string | null = null
  if (!req.noStripeRefund) {
    try {
      const pi = order.stripe_payment_intent_id!
      const earlier = await stripe.refunds.list({ payment_intent: pi, limit: 100 })
      const match = earlier.data.find(
        (r) => r.metadata?.refund_row_id === row.id && r.status !== 'failed' && r.status !== 'canceled'
      )
      const refund =
        match ??
        (await stripe.refunds.create(
          {
            payment_intent: pi,
            amount: row.amount_cents,
            reason: 'requested_by_customer',
            metadata: {
              refund_row_id: row.id,
              seller_order_id: part.id,
              order_id: order.id,
              public_ref: order.public_ref,
              source: req.source,
            },
          },
          { idempotencyKey: `refund:${row.id}:${attempt}` }
        ))
      stripeRefundId = refund.id
    } catch (err) {
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 300)
      console.error(`[refund] Stripe refund for ${part.id} failed: ${message}`)
      if (!refundMayHaveHappened(err)) {
        // Stripe said no (card, request): nothing moved, the row reopens.
        await service.rpc('fail_refund', { p_refund_id: row.id, p_error: message })
        return { ok: false, code: 'stripe', error: ERRORS.stripe }
      }
      // A timeout or a Stripe outage: the refund may have gone through.
      // Failing the row would give the next try a new idempotency key and
      // refund twice, so look again; if Stripe can't say, the row stays
      // pending (the same key finishes it, any other key is refused while
      // it is open) and a person is told.
      const found = await findRefund(order.stripe_payment_intent_id!, row.id)
      if (!found) {
        await alertAdmins(
          order.public_ref,
          `A refund of ${dollars(row.amount_cents)} on part ${part.id} got no clear answer from Stripe: ${message}. ` +
            `The refund row ${row.id} stays pending. Check the payment in Stripe before refunding again.`,
          order.id
        )
        return { ok: false, code: 'stripe', error: ERRORS.stripe }
      }
      stripeRefundId = found
    }
  }

  // The transfer may have gone out while Stripe was refunding: read it again
  // so the seller's share is reversed rather than left owed.
  const { data: fresh } = await service
    .from('seller_orders')
    .select('transfer_status, transfer_id')
    .eq('id', part.id)
    .maybeSingle()
  if (fresh) {
    part.transfer_status = fresh.transfer_status
    part.transfer_id = fresh.transfer_id
  }

  // 2. The seller's share, when the transfer already went out.
  let reversalId: string | null = null
  let reversedCents = 0
  let reversalError: string | null = null
  if (row.seller_pays && part.transfer_status === 'paid' && part.transfer_id) {
    try {
      const transfer = await stripe.transfers.retrieve(part.transfer_id)
      const existing = await stripe.transfers.listReversals(part.transfer_id, { limit: 100 })
      const match = existing.data.find((rv) => rv.metadata?.refund_row_id === row.id)
      if (match) {
        reversalId = match.id
        reversedCents = match.amount
      } else {
        const room = transfer.amount - transfer.amount_reversed
        const amount = Math.min(row.goods_cents, room)
        if (amount > 0) {
          const reversal = await stripe.transfers.createReversal(
            part.transfer_id,
            {
              amount,
              metadata: { refund_row_id: row.id, seller_order_id: part.id, public_ref: order.public_ref },
            },
            { idempotencyKey: `reversal:${row.id}:${attempt}` }
          )
          reversalId = reversal.id
          reversedCents = reversal.amount
        }
      }
    } catch (err) {
      // The refund stands. What we could not pull back is owed and comes off
      // the seller's next transfer; a person is told.
      reversalError = (err instanceof Error ? err.message : String(err)).slice(0, 200)
      console.error(`[refund] reversal for ${part.id} failed, recorded as owed: ${reversalError}`)
      reversalId = null
      reversedCents = 0
    }
  }

  // 3. The books.
  const { data: fin, error: finErr } = await service.rpc('finish_refund', {
    p_refund_id: row.id,
    p_stripe_refund_id: stripeRefundId ?? '',
    p_reversal_id: reversalId ?? '',
    p_reversed_cents: reversedCents,
  })
  if (finErr) {
    // The money moved; the row stays pending and the next try (same key)
    // finds the refund and reversal at Stripe by metadata and finishes.
    console.error(`[refund] finish_refund ${row.id} failed (${finErr.code}) after ${stripeRefundId}`)
    return { ok: false, code: 'failed', error: ERRORS.failed }
  }
  const result = (fin ?? {}) as { changed?: boolean; owed_cents?: number }
  if (reversalError && result.changed !== false) {
    await alertAdmins(
      order.public_ref,
      `Refunded ${part.id} but the transfer reversal failed (${reversalError}). ${result.owed_cents ?? 0} cents is owed and comes off the seller's next transfer.`,
      order.id
    )
  }
  return {
    ok: true,
    refundId: row.id,
    amountCents: row.amount_cents,
    goodsCents: row.goods_cents,
    taxCents: row.tax_cents,
    owedCents: result.owed_cents ?? 0,
    stripeRefundId,
    changed: result.changed !== false,
  }
}
