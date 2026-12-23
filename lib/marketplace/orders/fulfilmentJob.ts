import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { sendEmail } from '@/lib/email/resend'
import { TransferFailedEmail, transferFailedSubject } from '@/lib/email/templates/shop-fulfilment'
import { getAppUrl } from '@/lib/env'
import {
  AUTO_DELIVERED_DAYS,
  TRANSFER_ALERT_AFTER,
  addCalendarDays,
  autoCancelDue,
  delayNoticeDue,
  easternNow,
  nextTransferRetry,
  reminderDue,
} from '@/lib/marketplace/fulfilment'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import { agreementCurrent } from '@/lib/marketplace/sellerSetup'
import { stripe } from '@/lib/stripe/client'
import type { Database } from '@/lib/supabase/types'

import { runCaseEscalation } from './cases'
import { LIVE_ORDER, alertAdmins, emailDelayNotice, emailSellerLate, emailShipReminder, refundPart, safely } from './parts'

// Ticket 227: the job behind app/api/cron/marketplace-transfers (every 15
// minutes). Four sweeps, each safe to run twice:
//
//   1. Transfers. A part whose release time has passed, and whose seller and
//      order are not on hold, gets one Stripe transfer for exactly its
//      transfer_amount_cents, tied to the charge (source_transaction) so it
//      never pays out money we haven't got. Before creating one, Stripe is
//      asked for an earlier transfer for the part (metadata), so a crash
//      between Stripe and our update never pays twice. Failures back off
//      (15 min, 1 h, 6 h, then daily) and the admin hears at 3.
//   2. The ship-by clock (shipping policy §5): the seller's reminder, the
//      shopper's delay notice, and the 7-day auto-cancel with its refund.
//      Each email is claimed first (a timestamp set only while null) and
//      un-claimed if the send fails, so it goes once and is retried.
//   3. Delivered: shipped parts 14 days on.
//   4. Cases (228): a case the seller has not answered in 3 business days
//      goes to the admin queue.
//
// Ticket 228 also changes the transfers: a part with an open case, or on an
// order with an open card dispute, waits; the seller's owed refunds come off
// the transfer first (apply_seller_offset); and the paid mark goes through
// mark_part_transferred, which keeps the refunds ledger right when a refund
// landed while Stripe was paying.
//
// Ticket 486 (Seller Agreement 6.4): while a seller has one open case or card
// dispute, that order's amount plus the dispute fee comes off their other
// payouts and is kept in seller_holdbacks; with two or more open, none of
// their payouts go. Both are worked out from what is open now, so they end by
// themselves. runHoldbackReleases sends the kept money once it may go.

type Service = SupabaseClient<Database>

const BATCH = 200

export interface FulfilmentJobResult {
  transferred: number
  transferFailed: number
  transferSkipped: number
  holdbacksReleased: number
  reminders: number
  delayNotices: number
  autoCanceled: number
  delivered: number
  casesEscalated: number
  failed: number
}

// ─── 1. Transfers ────────────────────────────────────────────────────────────

/** This many cases and card disputes open at once freeze a seller's payouts. */
export const PROBLEMS_TO_FREEZE = 2

const ACCOUNT_COLUMNS =
  'listing_id, stripe_account_id, payouts_ready_at, payouts_enabled, disabled_reason, deauthorized_at, agreement_version, agreement_accepted_at'

interface PayoutAccount {
  stripe_account_id: string | null
  payouts_ready_at: string | null
  payouts_enabled: boolean
  disabled_reason: string | null
  deauthorized_at: string | null
  agreement_version: string | null
  agreement_accepted_at: string | null
}

/** Why a seller can't be paid right now, or null when they can. */
function payoutBlock(account: PayoutAccount | undefined): string | null {
  // payouts_ready_at is set once, the first time Stripe said yes; Stripe can
  // restrict the account later, so its live flags are checked too.
  if (account && (!account.payouts_enabled || account.disabled_reason)) return 'seller payouts are paused by Stripe'
  if (!account?.stripe_account_id || !account.payouts_ready_at || account.deauthorized_at) {
    return 'seller payouts are not set up'
  }
  // Founder 2026-12-12: a seller who has not accepted the current Seller
  // Agreement is not paid until they do. The dashboard asks them to accept.
  if (!agreementCurrent(account)) return 'seller has not accepted the current Seller Agreement'
  return null
}

/** The charge behind an order's payment, which the transfer is tied to. */
async function chargeFor(pi: string | null, known: Map<string, string>): Promise<string> {
  if (!pi) throw new Error('order has no payment intent')
  const have = known.get(pi)
  if (have) return have
  const latest = (await stripe.paymentIntents.retrieve(pi)).latest_charge
  const charge = typeof latest === 'string' ? latest : latest?.id
  if (!charge) throw new Error('payment has no charge')
  known.set(pi, charge)
  return charge
}

interface TransferRow {
  id: string
  order_id: string
  listing_id: string
  transfer_amount_cents: number
  transfer_status: string
  fulfillment_status: string
  transfer_attempts: number
  orders: {
    public_ref: string
    status: string
    needs_review: boolean
    transfer_group: string
    stripe_payment_intent_id: string | null
  }
}

export async function runTransfers(service: Service, now: Date, r: FulfilmentJobResult): Promise<void> {
  const at = now.toISOString()
  const { data, error } = await service
    .from('seller_orders')
    .select(
      'id, order_id, listing_id, transfer_amount_cents, transfer_status, fulfillment_status, transfer_attempts, orders!inner(public_ref, status, needs_review, transfer_group, stripe_payment_intent_id)'
    )
    .in('transfer_status', ['eligible', 'held'])
    .in('fulfillment_status', ['shipped', 'delivered', 'digital_ready'])
    .lte('release_after', at)
    .or(`transfer_retry_at.is.null,transfer_retry_at.lte.${at}`)
    .order('release_after')
    .limit(BATCH)
  if (error) throw new Error(`transfer candidates read failed: ${error.message}`)

  const rows = ((data ?? []) as unknown as TransferRow[]).filter(
    (p) =>
      // A held part is a digital one waiting out its 3 days (226); a shipped
      // part became eligible when it shipped. Anything else waits.
      (p.transfer_status === 'eligible' || p.fulfillment_status === 'digital_ready') &&
      !p.orders.needs_review &&
      (LIVE_ORDER as readonly string[]).includes(p.orders.status)
  )
  if (rows.length === 0) return

  const listingIds = [...new Set(rows.map((p) => p.listing_id))]
  const partIds = rows.map((p) => p.id)
  const orderIds = [...new Set(rows.map((p) => p.order_id))]
  const [
    { data: statuses },
    { data: accounts },
    { data: cases },
    { data: disputes },
    { data: problems, error: problemsErr },
  ] = await Promise.all([
    service.from('seller_status').select('listing_id, transfers_frozen_at').in('listing_id', listingIds),
    service.from('seller_accounts').select(ACCOUNT_COLUMNS).in('listing_id', listingIds),
    service
      .from('order_cases')
      .select('seller_order_id')
      .in('seller_order_id', partIds)
      .in('status', ['open', 'seller_responded']),
    service.from('order_disputes').select('order_id').in('order_id', orderIds).is('closed_at', null),
    service.rpc('seller_open_problems', { p_listing_ids: listingIds }),
  ])
  // Not knowing what is open must not read as "nothing is": pay nobody.
  if (problemsErr) throw new Error(`open problems read failed: ${problemsErr.message}`)
  const openCount = new Map((problems ?? []).map((o) => [o.listing_id, o.open_count]))
  const frozen = new Set((statuses ?? []).filter((s) => s.transfers_frozen_at).map((s) => s.listing_id))
  // A case freezes its own part; a card dispute freezes the whole order.
  const caseOpen = new Set((cases ?? []).map((c) => c.seller_order_id))
  const disputed = new Set((disputes ?? []).map((d) => d.order_id))
  const accountBy = new Map((accounts ?? []).map((a) => [a.listing_id, a]))
  const chargeBy = new Map<string, string>()

  for (const p of rows) {
    const open = openCount.get(p.listing_id) ?? 0
    if (frozen.has(p.listing_id) || open >= PROBLEMS_TO_FREEZE || caseOpen.has(p.id) || disputed.has(p.order_id)) {
      r.transferSkipped++
      continue
    }
    const account = accountBy.get(p.listing_id)
    const blocked = payoutBlock(account)
    if (!account?.stripe_account_id || blocked) {
      // Not a failure: the part keeps its place until the seller sorts it out
      // with Stripe or the agreement. Look again in an hour.
      r.transferSkipped++
      await service
        .from('seller_orders')
        .update({ transfer_error: blocked, transfer_retry_at: new Date(now.getTime() + 3_600_000).toISOString() })
        .eq('id', p.id)
      continue
    }

    try {
      // The seller's owed refunds come off first (once per part).
      const { data: toSend, error: offErr } = await service.rpc('apply_seller_offset', { p_seller_order_id: p.id })
      if (offErr) throw new Error(`offset failed (${offErr.code})`)
      let amount = typeof toSend === 'number' ? toSend : p.transfer_amount_cents

      let transferId: string | null = null
      let sent = 0
      // Stripe is asked even at 0: an earlier attempt may have paid before an
      // offset or a refund cut the amount.
      const earlier =
        amount > 0 || p.transfer_amount_cents > 0
          ? await stripe.transfers.list({ transfer_group: p.orders.transfer_group, limit: 100 })
          : { data: [] }
      const match = earlier.data.find((t) => t.metadata?.seller_order_id === p.id && !t.reversed)
      if (match) {
        transferId = match.id
        sent = match.amount
      } else if (open > 0) {
        // Only now that Stripe says nothing went out for this part: money
        // already sent can't be held.
        const { data: kept, error: holdErr } = await service.rpc('apply_seller_holdback', { p_seller_order_id: p.id })
        if (holdErr || typeof kept !== 'number') throw new Error(`holdback failed (${holdErr?.code ?? 'no amount'})`)
        amount = kept
      }
      if (!match && amount > 0) {
        const charge = await chargeFor(p.orders.stripe_payment_intent_id, chargeBy)
        const transfer = await stripe.transfers.create(
          {
            amount,
            currency: 'usd',
            destination: account.stripe_account_id,
            transfer_group: p.orders.transfer_group,
            source_transaction: charge,
            metadata: { seller_order_id: p.id, order_id: p.order_id, public_ref: p.orders.public_ref },
          },
          // Per attempt: Stripe replays a saved error for 24 hours under one
          // key. The list above is what stops a second transfer.
          { idempotencyKey: `transfer:${p.id}:${p.transfer_attempts}` }
        )
        transferId = transfer.id
        sent = transfer.amount
      }

      const { data: mark, error: upErr } = await service.rpc('mark_part_transferred', {
        p_seller_order_id: p.id,
        p_transfer_id: transferId ?? '',
        p_sent_cents: sent,
        p_at: now.toISOString(),
      })
      if (upErr) throw new Error(`paid update failed (${upErr.code})`)
      if (mark === 'moved') {
        // Nothing went out and the part moved on (canceled, frozen, or paid
        // by an earlier run): nothing to record.
        if (sent > 0) console.error(`[transfers] ${p.id} sent ${transferId} but the part was already paid`)
        r.transferSkipped++
        continue
      }
      await service.from('order_events').insert({
        order_id: p.order_id,
        seller_order_id: p.id,
        kind: 'transferred',
        detail: { transfer_id: transferId, amount_cents: sent },
      })
      r.transferred++
      if (mark === 'paid_late') {
        // A refund canceled the part, or an admin froze it, while Stripe was
        // paying. The row is now paid and what the refund had cut is owed
        // back from the seller's next payouts; a person checks it.
        await alertAdmins(
          p.orders.public_ref,
          `Stripe paid the shop ${usd(sent)} in transfer ${transferId} after this part was canceled or put on hold. ` +
            `The part is now marked paid and any refunded amount is owed back from the shop's next payouts. ` +
            `Check the order's paid_late event, and reverse the transfer in Stripe if the shop should not keep it.`,
          p.order_id
        )
      }
    } catch (err) {
      r.transferFailed++
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 300)
      const attempts = p.transfer_attempts + 1
      await service
        .from('seller_orders')
        .update({
          transfer_attempts: attempts,
          transfer_retry_at: nextTransferRetry(attempts, now).toISOString(),
          transfer_error: message,
        })
        .eq('id', p.id)
      await service
        .from('order_events')
        .insert({ order_id: p.order_id, seller_order_id: p.id, kind: 'transfer_failed', detail: { attempts, error: message } })
      if (attempts === TRANSFER_ALERT_AFTER) {
        await alertTransferFailed(service, { ...p, partId: p.id, publicRef: p.orders.public_ref, cents: p.transfer_amount_cents }, attempts, message)
      }
    }
  }
}

async function alertTransferFailed(
  service: Service,
  p: { partId: string; listing_id: string; publicRef: string; cents: number },
  attempts: number,
  error: string
): Promise<void> {
  const to = adminNotificationRecipients()
  if (to.length === 0) {
    console.error(`[transfers] ${p.partId} failed ${attempts} times with no admin recipients: ${error}`)
    return
  }
  const { shopName } = await sellerContact(service, p.listing_id).catch(() => ({ shopName: 'A Shop' }))
  await safely('transfer alert', () =>
    sendEmail({
      to,
      subject: transferFailedSubject(p.publicRef),
      react: TransferFailedEmail({
        publicRef: p.publicRef,
        shopName,
        amountCents: p.cents,
        attempts,
        error,
        sellerOrderId: p.partId,
        siteUrl: getAppUrl(),
      }),
    })
  )
}

/**
 * Ticket 486: sends the money kept back for an open case or card dispute once
 * the database says it may go. The seller's owed refunds come out of it first
 * (settle_seller_holdback), so a case they lost is paid from here.
 */
export async function runHoldbackReleases(service: Service, now: Date, r: FulfilmentJobResult): Promise<void> {
  const { data: due, error } = await service.rpc('seller_holdbacks_due', { p_now: now.toISOString() })
  if (error) throw new Error(`holdbacks read failed: ${error.message}`)
  if (!due || due.length === 0) return

  const listingIds = [...new Set(due.map((h) => h.listing_id))]
  const orderIds = [...new Set(due.map((h) => h.order_id))]
  const [statuses, accounts, orders] = await Promise.all([
    service.from('seller_status').select('listing_id, transfers_frozen_at').in('listing_id', listingIds),
    service.from('seller_accounts').select(ACCOUNT_COLUMNS).in('listing_id', listingIds),
    service.from('orders').select('id, public_ref, needs_review, transfer_group, stripe_payment_intent_id').in('id', orderIds),
  ])
  const readErr = statuses.error ?? accounts.error ?? orders.error
  if (readErr) throw new Error(`holdback details read failed: ${readErr.message}`)
  const frozen = new Set((statuses.data ?? []).filter((s) => s.transfers_frozen_at).map((s) => s.listing_id))
  const accountBy = new Map((accounts.data ?? []).map((a) => [a.listing_id, a]))
  const orderBy = new Map((orders.data ?? []).map((o) => [o.id, o]))
  const chargeBy = new Map<string, string>()

  for (const h of due) {
    const order = orderBy.get(h.order_id)
    const account = accountBy.get(h.listing_id)
    const blocked = payoutBlock(account)
    if (!order || order.needs_review || frozen.has(h.listing_id) || !account?.stripe_account_id || blocked) {
      r.transferSkipped++
      if (blocked) {
        await service
          .from('seller_holdbacks')
          .update({ error: blocked, retry_at: new Date(now.getTime() + 3_600_000).toISOString() })
          .eq('id', h.id)
      }
      continue
    }

    let cents = 0
    try {
      const { data: toSend, error: settleErr } = await service.rpc('settle_seller_holdback', { p_holdback_id: h.id })
      if (settleErr) throw new Error(`holdback settle failed (${settleErr.code})`)
      if (typeof toSend !== 'number') continue // released by an earlier run
      cents = toSend

      let transferId = ''
      if (cents > 0) {
        const earlier = await stripe.transfers.list({ transfer_group: order.transfer_group, limit: 100 })
        const match = earlier.data.find((t) => t.metadata?.holdback_id === h.id && !t.reversed)
        const transfer =
          match ??
          (await stripe.transfers.create(
            {
              amount: cents,
              currency: 'usd',
              destination: account.stripe_account_id,
              transfer_group: order.transfer_group,
              source_transaction: await chargeFor(order.stripe_payment_intent_id, chargeBy),
              // Not seller_order_id: that marks the part's own transfer.
              metadata: { holdback_id: h.id, order_id: h.order_id, public_ref: order.public_ref },
            },
            { idempotencyKey: `holdback:${h.id}:${h.attempts}` }
          ))
        transferId = transfer.id
      }
      const { error: doneErr } = await service.rpc('release_seller_holdback', {
        p_holdback_id: h.id,
        p_transfer_id: transferId,
        p_at: now.toISOString(),
      })
      if (doneErr) throw new Error(`holdback release failed (${doneErr.code})`)
      r.holdbacksReleased++
    } catch (err) {
      r.transferFailed++
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 300)
      const attempts = h.attempts + 1
      await service
        .from('seller_holdbacks')
        .update({ attempts, retry_at: nextTransferRetry(attempts, now).toISOString(), error: message })
        .eq('id', h.id)
      if (attempts === TRANSFER_ALERT_AFTER) {
        await alertTransferFailed(
          service,
          { partId: h.seller_order_id, listing_id: h.listing_id, publicRef: order.public_ref, cents },
          attempts,
          message
        )
      }
    }
  }
}

// ─── 2. The ship-by clock ────────────────────────────────────────────────────

interface ClockRow {
  id: string
  listing_id: string
  ship_by: string
  revised_ship_by: string | null
  reminder_sent_at: string | null
  delay_notice_sent_at: string | null
  orders: { public_ref: string; email: string; profile_id: string | null; status: string }
}

type ClaimColumn = 'reminder_sent_at' | 'delay_notice_sent_at'

/** Set the column if it is still empty. True when this run claimed it. */
async function claim(service: Service, id: string, column: ClaimColumn, at: string): Promise<boolean> {
  const { data } = await service
    .from('seller_orders')
    .update(column === 'reminder_sent_at' ? { reminder_sent_at: at } : { delay_notice_sent_at: at })
    .eq('id', id)
    .eq('fulfillment_status', 'to_ship')
    .is(column, null)
    .select('id')
  return !!data && data.length > 0
}

async function unclaim(service: Service, id: string, column: ClaimColumn): Promise<void> {
  await service
    .from('seller_orders')
    .update(column === 'reminder_sent_at' ? { reminder_sent_at: null } : { delay_notice_sent_at: null })
    .eq('id', id)
}

export async function runClock(service: Service, now: Date, r: FulfilmentJobResult): Promise<void> {
  const et = easternNow(now)
  const at = now.toISOString()
  // A reminder is due at most 3 calendar days early (Friday for a Monday).
  const horizon = addCalendarDays(et.date, 4)
  const { data, error } = await service
    .from('seller_orders')
    .select(
      'id, listing_id, ship_by, revised_ship_by, reminder_sent_at, delay_notice_sent_at, orders!inner(public_ref, email, profile_id, status)'
    )
    .eq('fulfillment_status', 'to_ship')
    .not('ship_by', 'is', null)
    // Near its date, or a new date set early whose notice hasn't gone yet.
    .or(`ship_by.lte.${horizon},and(revised_ship_by.not.is.null,delay_notice_sent_at.is.null)`)
    .order('ship_by')
    .limit(BATCH)
  if (error) throw new Error(`clock read failed: ${error.message}`)

  for (const p of (data ?? []) as unknown as ClockRow[]) {
    if (!(LIVE_ORDER as readonly string[]).includes(p.orders.status)) continue
    const ref = { listing_id: p.listing_id, ship_by: p.ship_by, order: p.orders }

    if (autoCancelDue(p, et.date)) {
      const res = await refundPart(service, p.id, 'auto_late')
      if (res.ok) r.autoCanceled++
      else {
        r.failed++
        console.error(`[clock] auto-cancel ${p.id} failed: ${res.error}`)
      }
      continue
    }

    // A seller's new date sends the notice at once (the action does, and
    // this retries it); otherwise it goes when ship_by passes unshipped.
    if (!p.delay_notice_sent_at && (p.revised_ship_by || delayNoticeDue(p, et))) {
      if (!(await claim(service, p.id, 'delay_notice_sent_at', at))) continue
      try {
        await emailDelayNotice(service, ref, p.revised_ship_by)
        r.delayNotices++
      } catch (err) {
        r.failed++
        console.error(`[clock] delay notice ${p.id} failed:`, err instanceof Error ? err.message : err)
        await unclaim(service, p.id, 'delay_notice_sent_at')
        continue
      }
      if (!p.revised_ship_by) await emailSellerLate(service, ref)
      continue
    }

    if (!p.reminder_sent_at && reminderDue(p, et.date)) {
      if (!(await claim(service, p.id, 'reminder_sent_at', at))) continue
      try {
        if (await emailShipReminder(service, ref)) r.reminders++
      } catch (err) {
        r.failed++
        console.error(`[clock] reminder ${p.id} failed:`, err instanceof Error ? err.message : err)
        await unclaim(service, p.id, 'reminder_sent_at')
      }
    }
  }
}

// ─── 3. Delivered ────────────────────────────────────────────────────────────

export async function runDelivered(service: Service, now: Date, r: FulfilmentJobResult): Promise<void> {
  const cutoff = new Date(now.getTime() - AUTO_DELIVERED_DAYS * 86_400_000).toISOString()
  const { data, error } = await service
    .from('seller_orders')
    .update({ fulfillment_status: 'delivered', delivered_at: now.toISOString() })
    .eq('fulfillment_status', 'shipped')
    .lte('shipped_at', cutoff)
    .select('id, order_id')
  if (error) throw new Error(`delivered update failed: ${error.message}`)
  const rows = data ?? []
  if (rows.length > 0) {
    await service
      .from('order_events')
      .insert(rows.map((p) => ({ order_id: p.order_id, seller_order_id: p.id, kind: 'delivered', detail: { by: 'auto' } })))
  }
  r.delivered += rows.length
}

// ─── 5. Old seller debts ─────────────────────────────────────────────────────

const OWED_ALERT_DAYS = 30
const OWED_ALERT_MAX = 10

/**
 * Owed refunds come back only from the same shop's later payouts, so a shop
 * that stops selling never repays. Once a day, in the 9:00 ET run, admins
 * hear about debts open 30 days or more: one alert per order, oldest first.
 */
export async function runOwedAgeing(service: Service, now: Date): Promise<void> {
  if (easternNow(now).hour !== 9 || now.getUTCMinutes() >= 15) return
  const before = new Date(now.getTime() - OWED_ALERT_DAYS * 86_400_000).toISOString()
  const { data, error } = await service
    .from('refunds')
    .select('id, order_id, owed_cents, recovered_cents, finished_at, orders!inner(public_ref)')
    .eq('status', 'succeeded')
    .gt('owed_cents', 0)
    .lte('finished_at', before)
    .order('finished_at')
    .limit(200)
  if (error) throw new Error(`owed read failed: ${error.message}`)
  const byOrder = new Map<string, { ref: string; cents: number }>()
  for (const d of data ?? []) {
    const open = d.owed_cents - d.recovered_cents
    if (open <= 0) continue
    const ref = (d.orders as unknown as { public_ref: string }).public_ref
    const cur = byOrder.get(d.order_id) ?? { ref, cents: 0 }
    cur.cents += open
    byOrder.set(d.order_id, cur)
  }
  for (const [orderId, { ref, cents }] of [...byOrder].slice(0, OWED_ALERT_MAX)) {
    await alertAdmins(
      ref,
      `The shop on this order has owed ${usd(cents)} from a refund for ${OWED_ALERT_DAYS} days or more, ` +
        `and no payout has covered it. Ask the shop to repay, or decide to write it off.`,
      orderId
    )
  }
}

const usd = (cents: number) => '$' + (cents / 100).toFixed(2)

/**
 * SHOP_PAYOUTS_PAUSED=true stops the two sweeps that pay sellers (an incident switch
 * for payouts). The clock, delivered and case sweeps keep running, so late
 * parts still cancel and refund the shopper.
 */
export function payoutsPaused(): boolean {
  return /^(1|true|yes|on)$/i.test((process.env.SHOP_PAYOUTS_PAUSED ?? '').trim())
}

export async function runFulfilmentJob(service: Service, now: Date): Promise<FulfilmentJobResult> {
  const r: FulfilmentJobResult = {
    transferred: 0,
    transferFailed: 0,
    transferSkipped: 0,
    holdbacksReleased: 0,
    reminders: 0,
    delayNotices: 0,
    autoCanceled: 0,
    delivered: 0,
    casesEscalated: 0,
    failed: 0,
  }
  const sweeps = [
    ['clock', runClock],
    ['delivered', runDelivered],
    ['cases', runCaseEscalation],
    ['holdbacks', runHoldbackReleases],
    ['transfers', runTransfers],
    ['owed', runOwedAgeing],
  ] as const
  // Each sweep stands alone: one failing doesn't stop the others.
  for (const [name, sweep] of sweeps) {
    if ((name === 'transfers' || name === 'holdbacks') && payoutsPaused()) {
      console.warn(`[fulfilment] ${name} paused by SHOP_PAYOUTS_PAUSED`)
      continue
    }
    try {
      await sweep(service, now, r)
    } catch (err) {
      r.failed++
      console.error(`[fulfilment] ${name} sweep failed:`, err instanceof Error ? err.message : err)
    }
  }
  return r
}
