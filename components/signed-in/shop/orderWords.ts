import type { StatusKind } from '@/components/signed-in/kit/StatusPill'
import { payoutLabel, type PayoutPart } from '@/lib/marketplace/fulfilment'
import { orderTimeline, type TimelinePart } from '@/lib/marketplace/orders/sellerOrderView'

/**
 * Ticket 430 (Signed-In Refresh): a seller's order in words and numbers, as
 * board v3 has it. Pure, so the money block can be tested.
 */

export interface MoneyPart {
  items_cents: number
  shipping_cents: number
  fee_bps: number
  fee_cents: number
  stripe_fee_share_cents: number
  transfer_amount_cents: number
  transfer_status: string
  refunded_cents: number
  /** Kept back from this payout for a case or card dispute (486), if any. */
  held_cents?: number
}

export interface MoneyLine {
  label: string
  cents: number
}

/**
 * U17: the lines above Your Payout always add up to it. A refund the seller
 * pays comes off transfer_amount_cents in the database (finish_refund), so the
 * difference is its own line, and a canceled payout is $0, whatever the column
 * still holds.
 */
export function moneyLines(p: MoneyPart): { lines: MoneyLine[]; payout: number } {
  const payout = p.transfer_status === 'canceled' ? 0 : p.transfer_amount_cents
  const lines: MoneyLine[] = [{ label: 'Items', cents: p.items_cents }]
  if (p.shipping_cents > 0) lines.push({ label: 'Shipping Paid', cents: p.shipping_cents })
  lines.push({ label: `The BLACQList Fee, ${p.fee_bps / 100}%`, cents: -p.fee_cents })
  lines.push({ label: 'Card Fee, Stripe', cents: -p.stripe_fee_share_cents })
  // Its own line, or it would read as money taken for a refund.
  const held = p.transfer_status === 'canceled' ? 0 : (p.held_cents ?? 0)
  if (held > 0) lines.push({ label: 'Held Back for an Open Case', cents: -held })
  const gap = payout - lines.reduce((sum, l) => sum + l.cents, 0)
  if (gap !== 0) {
    lines.push({
      label: gap < 0 && p.refunded_cents > 0 ? 'Taken Back for Refunds' : 'Adjustment',
      cents: gap,
    })
  }
  return { lines, payout }
}

export interface HeldBack {
  held_cents: number
  recovered_cents: number
  status: string
}

/** What became of the money kept back from a payout, in a sentence. */
export function heldWords(h: HeldBack): string {
  const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`
  if (h.status !== 'released') {
    return `We held back ${usd(h.held_cents)} because a case or card dispute is open on one of your orders. We send it when that closes, less any refund you owe.`
  }
  const sent = h.held_cents - h.recovered_cents
  if (h.recovered_cents === 0) return `We held back ${usd(h.held_cents)} for an open case and have since sent it to you.`
  return `We held back ${usd(h.held_cents)} for an open case. ${usd(h.recovered_cents)} went to refunds you owed${sent > 0 ? `, and we sent you ${usd(sent)}` : ''}.`
}

/** payoutLabel in the board's words: "Pays Out January 5", not "Paying Out". */
export function payoutWords(p: PayoutPart, now: Date): string {
  return payoutLabel(p, now).replace(/^Paying Out /, 'Pays Out ')
}

/** The order's steps. The last one says when it pays out, or that it has. */
export function orderSteps(p: TimelinePart & PayoutPart) {
  return orderTimeline(p).map((s) =>
    s.key === 'paid_out' && !s.done
      ? {
          ...s,
          label: 'Pays Out',
          at:
            p.transfer_status === 'eligible' || p.fulfillment_status === 'digital_ready'
              ? p.release_after
              : null,
        }
      : s
  )
}

/** "Classic Pound Cake", "Classic Pound Cake and 2 More". */
export function itemsLine(titles: string[]): string {
  const [first, ...rest] = titles
  if (!first) return 'No Items'
  return rest.length ? `${first} and ${rest.length} More` : first
}

export const ORDER_STATE: Record<string, { label: string; kind: StatusKind }> = {
  shipped: { label: 'Shipped', kind: 'done' },
  delivered: { label: 'Delivered', kind: 'done' },
  canceled: { label: 'Canceled', kind: 'no' },
  digital_ready: { label: 'Digital', kind: 'plain' },
}

/** What is wrong with a tracking number, by carrier. normalizeTracking decides. */
export function trackingProblem(carrier: string): string {
  return carrier === 'ups'
    ? 'Check the number. UPS numbers start with 1Z and have 18 characters.'
    : 'Check the number. It needs 8 to 40 letters and numbers.'
}
