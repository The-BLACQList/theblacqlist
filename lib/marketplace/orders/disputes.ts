import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'

import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { sendEmail } from '@/lib/email/resend'
import {
  DisputeOpenedEmail,
  SellerRefundEmail,
  disputeOpenedSubject,
  sellerRefundSubject,
} from '@/lib/email/templates/shop-buyer-protection'
import { getAppUrl } from '@/lib/env'
import { carrierLabel } from '@/lib/marketplace/fulfilment'
import { refundSellerOrder, type RefundScope } from '@/lib/marketplace/refunds'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import { stripe } from '@/lib/stripe/client'
import type { Database } from '@/lib/supabase/types'

import { easternDate, formatShipBy } from './businessDays'
import { safely } from './notify'

// Ticket 228. Card disputes (chargebacks) on Shop orders.
//
//   * charge.dispute.created / updated: one order_disputes row per Stripe
//     dispute. The first event that makes the row emails each seller on the
//     order and the admins. While the row is open (closed_at null) the
//     transfer job skips every part of the order (runTransfers).
//   * charge.dispute.closed: won (or an inquiry that closed) changes nothing
//     but closed_at, so the payouts go out on the next run. Lost: the bank
//     already took the money, so each part gets a refunds row with no Stripe
//     refund (source 'dispute'); the seller repays the goods and a share of
//     the dispute fee, from the transfer or a future payout. A part the
//     dispute refunded in full that has not shipped is canceled (reason
//     dispute_lost), so the seller's ship forms close and the stock comes back.
//   * The admin sends the evidence from /admin/marketplace/cases
//     (submitDisputeEvidence), with the sellers' notes.

type Service = SupabaseClient<Database>

/** Stripe's US dispute fee, used when the dispute carries no fee line. */
export const DEFAULT_DISPUTE_FEE_CENTS = 1500

export const DISPUTE_NOTE_MAX = 2000

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : (v?.id ?? null))

/** The fee Stripe charged for the dispute, or the default when none is listed yet. */
export function disputeFee(dispute: Pick<Stripe.Dispute, 'balance_transactions'>): number {
  const fees = (dispute.balance_transactions ?? []).reduce((sum, bt) => sum + Math.max(0, bt.fee ?? 0), 0)
  return fees > 0 ? fees : DEFAULT_DISPUTE_FEE_CENTS
}

export interface PartLeft {
  id: string
  goodsCents: number
  taxCents: number
  /** What is still with us: goods + tax less what was refunded. */
  leftCents: number
}

export interface DisputeShare {
  partId: string
  scope: RefundScope
  feeCents: number
}

/**
 * How a lost dispute splits across the order's parts. When the dispute
 * covers what is left, each part is refunded in full. Otherwise each part
 * takes its share of the dispute by what it has left, as a goods amount (the
 * refund adds the matching tax). The fee splits the same way.
 */
export function splitDispute(parts: PartLeft[], disputeCents: number, feeCents: number): DisputeShare[] {
  const live = parts.filter((p) => p.leftCents > 0)
  const total = live.reduce((s, p) => s + p.leftCents, 0)
  if (live.length === 0 || total === 0) return []

  const shares = proportional(
    live.map((p) => p.leftCents),
    Math.min(disputeCents, total)
  )
  const fees = proportional(
    live.map((p) => p.leftCents),
    feeCents
  )
  const covers = disputeCents >= total

  return live
    .map((p, i) => {
      if (covers) return { partId: p.id, scope: { kind: 'full' } as RefundScope, feeCents: fees[i] ?? 0 }
      const whole = p.goodsCents + p.taxCents
      const goods = whole > 0 ? Math.round(((shares[i] ?? 0) * p.goodsCents) / whole) : 0
      return { partId: p.id, scope: { kind: 'amount', goodsCents: goods } as RefundScope, feeCents: fees[i] ?? 0 }
    })
    .filter((s) => s.scope.kind === 'full' || (s.scope.kind === 'amount' && s.scope.goodsCents > 0))
}

/** Split `amount` by `weights` in whole cents; the remainder goes to the largest weight. */
function proportional(weights: number[], amount: number): number[] {
  const total = weights.reduce((s, w) => s + w, 0)
  if (total === 0) return weights.map(() => 0)
  const out = weights.map((w) => Math.floor((amount * w) / total))
  const rest = amount - out.reduce((s, v) => s + v, 0)
  const biggest = weights.indexOf(Math.max(...weights))
  out[biggest] = (out[biggest] ?? 0) + rest
  return out
}

// ─── Webhook ─────────────────────────────────────────────────────────────────

/**
 * The Shop order a disputed payment belongs to, or null when it is not one.
 * A dispute can arrive before checkout.session.completed has saved the
 * payment id on the order (Stripe's 0259 test card, fast fraud). The payment's
 * metadata, set by our checkout, names the order then.
 */
async function disputedOrder(service: Service, paymentIntent: string, disputeId: string) {
  const { data: byPayment, error } = await service
    .from('orders')
    .select('id, public_ref, status')
    .eq('stripe_payment_intent_id', paymentIntent)
    .maybeSingle()
  if (error) throw new Error(`orders read failed for dispute ${disputeId} (${error.code})`)
  if (byPayment) return byPayment

  const { metadata } = await stripe.paymentIntents.retrieve(paymentIntent)
  if (metadata?.purpose !== 'order' || !metadata.order_id) return null
  const { data: byId, error: idErr } = await service
    .from('orders')
    .select('id, public_ref, status')
    .eq('id', metadata.order_id)
    .maybeSingle()
  if (idErr || !byId) throw new Error(`order ${metadata.order_id} not found for dispute ${disputeId}`)
  return byId
}

/** charge.dispute.created / updated / closed. Throws on a write failure so Stripe retries. */
export async function handleDisputeEvent(service: Service, dispute: Stripe.Dispute): Promise<void> {
  const paymentIntent = idOf(dispute.payment_intent)
  if (!paymentIntent) return
  const order = await disputedOrder(service, paymentIntent, dispute.id)
  // Not a Shop order (a plan subscription, a job posting): not ours to track.
  if (!order) return

  const closed = ['won', 'lost', 'warning_closed'].includes(dispute.status)
  const dueBy = dispute.evidence_details?.due_by ? new Date(dispute.evidence_details.due_by * 1000).toISOString() : null
  const fields = {
    charge_id: idOf(dispute.charge),
    amount_cents: dispute.amount,
    fee_cents: disputeFee(dispute),
    reason: dispute.reason ?? null,
    status: dispute.status,
    evidence_due_by: dueBy,
  }

  // Insert once. Only the event that made the row sends the emails, whatever
  // order Stripe delivers created and updated in.
  const { data: inserted, error: insErr } = await service
    .from('order_disputes')
    .upsert(
      { stripe_dispute_id: dispute.id, order_id: order.id, ...fields, opened_at: new Date(dispute.created * 1000).toISOString() },
      { onConflict: 'stripe_dispute_id', ignoreDuplicates: true }
    )
    .select('id')
  if (insErr) throw new Error(`order_disputes insert failed (${insErr.code})`)

  const { data: row, error: updErr } = await service
    .from('order_disputes')
    .update({
      ...fields,
      ...(closed ? { outcome: dispute.status === 'lost' ? 'lost' : 'won' } : {}),
    })
    .eq('stripe_dispute_id', dispute.id)
    .select('id, order_id, amount_cents, fee_cents, reason, evidence_due_by, closed_at, recovered_at, outcome')
    .single()
  if (updErr || !row) throw new Error(`order_disputes update failed (${updErr?.code})`)

  if ((inserted ?? []).length > 0) await emailDisputeOpened(service, order, row)

  if (!closed) return
  // Settling needs the paid order (parts, transfers). Stripe sends this again
  // after checkout.session.completed has recorded the payment.
  if (order.status === 'pending') throw new Error(`order ${order.id}: dispute closed before the payment was recorded`)
  if (row.outcome === 'lost' && !row.recovered_at) await recoverLostDispute(service, order, row, dispute.id)
  if (!row.closed_at) {
    const { error } = await service
      .from('order_disputes')
      .update({ closed_at: new Date().toISOString() })
      .eq('id', row.id)
      .is('closed_at', null)
    if (error) throw new Error(`order_disputes close failed (${error.code})`)
  }
}

async function emailDisputeOpened(
  service: Service,
  order: { id: string; public_ref: string },
  row: { reason: string | null; evidence_due_by: string | null }
): Promise<void> {
  const dueBy = row.evidence_due_by ? formatShipBy(easternDate(new Date(row.evidence_due_by))) : null
  const reason = row.reason ?? 'general'
  const { data: parts } = await service.from('seller_orders').select('listing_id').eq('order_id', order.id)
  const shops: string[] = []
  for (const p of parts ?? []) {
    const contact = await sellerContact(service, p.listing_id).catch(() => ({ email: null, shopName: 'A Shop' }))
    shops.push(contact.shopName)
    if (!contact.email) continue
    await safely('dispute email (seller)', () =>
      sendEmail({
        to: contact.email!,
        subject: disputeOpenedSubject(order.public_ref),
        react: DisputeOpenedEmail({
          shopName: contact.shopName,
          publicRef: order.public_ref,
          reason,
          dueBy,
          buttonUrl: `${getAppUrl()}/dashboard/orders`,
        }),
      })
    )
  }
  const admins = adminNotificationRecipients()
  if (admins.length === 0) {
    console.error(`[dispute] ${order.public_ref} has a dispute and there are no admin recipients`)
    return
  }
  await safely('dispute email (admin)', () =>
    sendEmail({
      to: admins,
      subject: disputeOpenedSubject(order.public_ref),
      react: DisputeOpenedEmail({
        shopName: shops.join(', ') || 'The shop',
        publicRef: order.public_ref,
        reason,
        dueBy,
        forAdmin: true,
        buttonUrl: `${getAppUrl()}/admin/marketplace/cases`,
      }),
    })
  )
}

/**
 * A lost dispute: each part repays its share. Safe to run again (one refund
 * key per dispute and part). Throws when a part could not be recorded, so the
 * webhook is retried; recovered_at is set only once every part is done.
 */
async function recoverLostDispute(
  service: Service,
  order: { id: string; public_ref: string },
  row: { id: string; amount_cents: number; fee_cents: number },
  stripeDisputeId: string
): Promise<void> {
  const { data: parts, error: partsErr } = await service
    .from('seller_orders')
    .select('id, listing_id, items_cents, shipping_cents, tax_cents, refunded_cents, fulfillment_status, refund_id')
    .eq('order_id', order.id)
  // A failed read must not look like "no parts": recovered_at would be set
  // with nothing taken back, and the retry would never come.
  if (partsErr || !parts || parts.length === 0) {
    throw new Error(`dispute ${stripeDisputeId}: parts read for ${order.public_ref} failed (${partsErr?.code ?? 'none found'})`)
  }
  const left: PartLeft[] = parts.map((p) => ({
    id: p.id,
    goodsCents: p.items_cents + p.shipping_cents,
    taxCents: p.tax_cents,
    leftCents: p.items_cents + p.shipping_cents + p.tax_cents - p.refunded_cents,
  }))

  const shares = splitDispute(left, row.amount_cents, row.fee_cents)
  for (const share of shares) {
    const r = await refundSellerOrder(service, {
      partId: share.partId,
      scope: share.scope,
      source: 'dispute',
      reason: `dispute lost ${stripeDisputeId}`,
      requestKey: `dispute:${stripeDisputeId}:${share.partId}`,
      sellerPays: true,
      disputeFeeCents: share.feeCents,
      noStripeRefund: true,
    })
    if (!r.ok) {
      // Refunded in full some other way while the dispute ran: nothing to take.
      if (r.code === 'nothing_left') continue
      throw new Error(`dispute ${stripeDisputeId} recovery on ${share.partId} failed: ${r.code}`)
    }
    const part = parts.find((p) => p.id === share.partId)
    if (!part) continue
    // Before the email, and on a retry too, so a part left open by a failed
    // run still closes.
    const canceled = await cancelIfUnshipped(service, part, stripeDisputeId)
    if (!r.changed) continue
    const contact = await sellerContact(service, part.listing_id).catch(() => ({ email: null, shopName: 'A Shop' }))
    if (!contact.email) continue
    await safely('dispute lost email (seller)', () =>
      sendEmail({
        to: contact.email!,
        subject: sellerRefundSubject(order.public_ref),
        react: SellerRefundEmail({
          shopName: contact.shopName,
          publicRef: order.public_ref,
          amountCents: r.amountCents,
          owedCents: r.owedCents,
          canceled,
          siteUrl: getAppUrl(),
        }),
      })
    )
  }

  const { error } = await service
    .from('order_disputes')
    .update({ recovered_at: new Date().toISOString() })
    .eq('id', row.id)
    .is('recovered_at', null)
  if (error) throw new Error(`order_disputes recovered_at failed (${error.code})`)
}

/**
 * A part still waiting to ship that the lost dispute refunded in full: the
 * bank took the money back, so the order is off. cancel_seller_order closes
 * it (the ship forms go), puts the stock back and does nothing a second time.
 * A part refunded in part stays open: the shopper kept the rest. Returns true
 * when this call canceled it. Throws on a failed write so Stripe retries.
 */
async function cancelIfUnshipped(
  service: Service,
  part: {
    id: string
    items_cents: number
    shipping_cents: number
    tax_cents: number
    fulfillment_status: string
    refund_id: string | null
  },
  stripeDisputeId: string
): Promise<boolean> {
  if (part.fulfillment_status !== 'to_ship') return false
  const { data: after, error } = await service
    .from('seller_orders')
    .select('refunded_cents')
    .eq('id', part.id)
    .maybeSingle()
  if (error || !after) throw new Error(`dispute ${stripeDisputeId}: re-read of ${part.id} failed (${error?.code})`)
  if (after.refunded_cents < part.items_cents + part.shipping_cents + part.tax_cents) return false

  const { data: changed, error: rpcErr } = await service.rpc('cancel_seller_order', {
    p_seller_order_id: part.id,
    p_reason: 'dispute_lost',
    p_refund_id: part.refund_id ?? '',
    p_refunded_cents: after.refunded_cents,
  })
  if (rpcErr) throw new Error(`dispute ${stripeDisputeId}: cancel of ${part.id} failed (${rpcErr.code})`)
  return changed === true
}

// ─── Seller notes and the admin's evidence ──────────────────────────────────

/** A seller's note for the bank. One per seller per dispute; a second save replaces it. */
export async function saveDisputeNote(
  service: Service,
  args: { disputeId: string; listingId: string; note: string; photos: string[] }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const note = args.note.trim().slice(0, DISPUTE_NOTE_MAX)
  if (!note) return { ok: false, error: 'Add a note for the bank.' }
  const { data: dispute } = await service
    .from('order_disputes')
    .select('id, order_id, closed_at, evidence_submitted_at')
    .eq('id', args.disputeId)
    .maybeSingle()
  if (!dispute) return { ok: false, error: 'Dispute not found.' }
  if (dispute.closed_at || dispute.evidence_submitted_at) {
    return { ok: false, error: 'The evidence for this dispute has already gone to the bank.' }
  }
  const { data: part } = await service
    .from('seller_orders')
    .select('id')
    .eq('order_id', dispute.order_id)
    .eq('listing_id', args.listingId)
    .maybeSingle()
  if (!part) return { ok: false, error: 'Dispute not found.' }

  const { data: existing } = await service
    .from('order_dispute_notes')
    .select('id')
    .eq('dispute_id', dispute.id)
    .eq('listing_id', args.listingId)
    .maybeSingle()
  const { error } = existing
    ? await service.from('order_dispute_notes').update({ note, photos: args.photos }).eq('id', existing.id)
    : await service
        .from('order_dispute_notes')
        .insert({ dispute_id: dispute.id, listing_id: args.listingId, note, photos: args.photos })
  if (error) return { ok: false, error: 'Something went wrong. Please try again.' }
  return { ok: true }
}

/**
 * Send the evidence to Stripe and submit it. Built from the order (shipping,
 * the shopper's email, what was bought), the sellers' notes and the admin's
 * own summary. Photos stay on our side; the notes say they are on file.
 */
export async function submitDisputeEvidence(
  service: Service,
  args: { disputeId: string; summary: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: dispute } = await service
    .from('order_disputes')
    .select('id, stripe_dispute_id, order_id, closed_at, evidence_submitted_at')
    .eq('id', args.disputeId)
    .maybeSingle()
  if (!dispute) return { ok: false, error: 'Dispute not found.' }
  if (dispute.closed_at) return { ok: false, error: 'This dispute is closed.' }
  if (dispute.evidence_submitted_at) return { ok: false, error: 'The evidence was already sent.' }

  const [{ data: order }, { data: parts }, { data: lines }, { data: notes }] = await Promise.all([
    service.from('orders').select('public_ref, email, paid_at').eq('id', dispute.order_id).maybeSingle(),
    service
      .from('seller_orders')
      .select('listing_id, carrier, tracking_number, shipped_at, delivered_at')
      .eq('order_id', dispute.order_id),
    service.from('order_items').select('title, quantity, product_kind').eq('order_id', dispute.order_id),
    service.from('order_dispute_notes').select('note, photos').eq('dispute_id', dispute.id),
  ])
  if (!order) return { ok: false, error: 'Dispute not found.' }

  const shipped = (parts ?? []).filter((p) => p.tracking_number)
  const first = shipped[0]
  const text = [
    args.summary.trim(),
    ...(notes ?? []).map(
      (n, i) => `Seller note ${i + 1}: ${n.note}${n.photos.length ? ` (${n.photos.length} photo(s) on file)` : ''}`
    ),
    shipped.length > 1
      ? `Shipments: ${shipped.map((p) => `${carrierLabel(p.carrier ?? 'other')} ${p.tracking_number}`).join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 20000)

  try {
    await stripe.disputes.update(
      dispute.stripe_dispute_id,
      {
        evidence: {
          customer_email_address: order.email,
          product_description: (lines ?? [])
            .map((l) => `${l.quantity} x ${l.title} (${l.product_kind})`)
            .join('; ')
            .slice(0, 20000),
          uncategorized_text: text || undefined,
          ...(first
            ? {
                shipping_carrier: carrierLabel(first.carrier ?? 'other'),
                shipping_tracking_number: first.tracking_number ?? undefined,
                shipping_date: first.shipped_at ? easternDate(new Date(first.shipped_at)) : undefined,
              }
            : {}),
        },
        submit: true,
      },
      { idempotencyKey: `dispute-evidence:${dispute.id}` }
    )
  } catch (err) {
    console.error(`[dispute] evidence for ${dispute.id} failed:`, err instanceof Error ? err.message : err)
    return { ok: false, error: 'Stripe did not take the evidence. Please try again.' }
  }

  const { error: markErr } = await service
    .from('order_disputes')
    .update({ evidence_submitted_at: new Date().toISOString() })
    .eq('id', dispute.id)
  if (markErr) {
    // Stripe has the evidence; a second try replays the same idempotency key.
    console.error(`[dispute] evidence for ${dispute.id} sent but not recorded (${markErr.code})`)
    return { ok: false, error: 'The evidence went to Stripe but was not saved here. Please try again.' }
  }
  return { ok: true }
}
