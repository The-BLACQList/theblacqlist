// =============================================================================
// Ticket 227. Shipping, the Mail Order Rule clock, and transfer timing
// =============================================================================
// The numbers and the date maths, with no database or Stripe, so the tests can
// pin every edge. Wording and timing follow
// docs/blacqlist/legal/marketplace/shipping-and-delivery-policy.md §5 and
// fees-and-payouts.md §4. `[Needs professional review]` SH1: counsel confirms
// the delay notice timing and the 7-day auto-cancel.
//
// Dates are the shop's calendar dates in Eastern time, as YYYY-MM-DD strings
// (the same as ship_by, ticket 226). Business days are Monday to Friday;
// federal holidays are not skipped yet (noted in the 226 and 227 build notes).
// =============================================================================

import { easternDate } from './orders/businessDays'

/** A new seller's transfer waits this long after shipping (fees-and-payouts §4). */
export const NEW_SELLER_HOLD_DAYS = 7
/** The reminder goes this many business days before ship_by. */
export const REMINDER_BUSINESS_DAYS = 1
/**
 * On ship_by itself, the automatic delay notice goes out from this Eastern
 * hour if the part is still unshipped, so it reaches the shopper no later
 * than the promised date (SH1). The seller keeps most of the day to ship.
 */
export const DELAY_NOTICE_HOUR_ET = 17
/** Unshipped this many calendar days after ship_by: canceled and refunded. */
export const AUTO_CANCEL_DAYS = 7
/** Shipped parts count as delivered this many days after shipping. */
export const AUTO_DELIVERED_DAYS = 14
/** Transfer retries: wait after the 1st, 2nd, 3rd... failure (minutes). */
export const TRANSFER_BACKOFF_MINUTES = [15, 60, 360, 1440] as const
/** The admin is emailed when a transfer has failed this many times. */
export const TRANSFER_ALERT_AFTER = 3

const ZONE = 'America/New_York'

// ─── Dates ───────────────────────────────────────────────────────────────────

function toUtc(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d))
}
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** The Eastern date and hour of an instant. */
export function easternNow(at: Date): { date: string; hour: number } {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' }).format(at)
  )
  return { date: easternDate(at), hour }
}

export function addCalendarDays(date: string, days: number): string {
  const d = toUtc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return iso(d)
}

function isWeekday(d: Date): boolean {
  const dow = d.getUTCDay()
  return dow !== 0 && dow !== 6
}

/** n business days before a date (Monday 1 business day back is Friday). */
export function subtractBusinessDays(date: string, n: number): string {
  const d = toUtc(date)
  let left = Math.max(0, Math.floor(n))
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() - 1)
    if (isWeekday(d)) left--
  }
  return iso(d)
}

/**
 * Business days from today to the date: 0 on the day, 1 the business day
 * before, negative once it has passed (counting business days late).
 */
export function businessDaysUntil(today: string, date: string): number {
  if (today === date) return 0
  const step = today < date ? 1 : -1
  const d = toUtc(today)
  const end = toUtc(date)
  let n = 0
  while (iso(d) !== iso(end)) {
    d.setUTCDate(d.getUTCDate() + step)
    if (isWeekday(d) || iso(d) === iso(end)) n += step
  }
  return n
}

// ─── The clock ───────────────────────────────────────────────────────────────

export interface ClockPart {
  ship_by: string
  revised_ship_by: string | null
}

/** The date the shopper is now waiting on. */
export const currentShipBy = (p: ClockPart) => p.revised_ship_by ?? p.ship_by
/** "If it hasn't shipped by {this date}, we'll cancel it and refund you." */
export const autoCancelDate = (shipBy: string) => addCalendarDays(shipBy, AUTO_CANCEL_DAYS)
/** The last date a revised ship date may be. */
export const latestRevisedDate = autoCancelDate
export const reminderDate = (shipBy: string) => subtractBusinessDays(shipBy, REMINDER_BUSINESS_DAYS)

/** The seller's reminder: from 1 business day before ship_by until ship_by. */
export function reminderDue(p: ClockPart, today: string): boolean {
  return p.revised_ship_by === null && today >= reminderDate(p.ship_by) && today <= p.ship_by
}

/** The automatic delay notice: late on ship_by itself, or any day after. */
export function delayNoticeDue(p: ClockPart, now: { date: string; hour: number }): boolean {
  if (now.date > p.ship_by) return true
  return now.date === p.ship_by && now.hour >= DELAY_NOTICE_HOUR_ET
}

/** The part cancels the day after its auto-cancel date. */
export function autoCancelDue(p: ClockPart, today: string): boolean {
  return today > autoCancelDate(p.ship_by)
}

/** Why a revised date can't be used, or null when it can. */
export function revisedDateProblem(p: ClockPart, date: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(toUtc(date).getTime())) return 'Pick a Date.'
  if (p.revised_ship_by) return 'You Already Set a New Date for This Order.'
  if (today > p.ship_by) return 'The Ship-By Date Has Passed. The Shopper Has Been Told.'
  if (date <= p.ship_by) return 'Pick a Date After the Current Ship-By Date.'
  if (date > latestRevisedDate(p.ship_by)) return 'Pick a Date Within 7 Days of the Ship-By Date.'
  return null
}

export function autoDeliveredDue(shippedAt: string, now: Date): boolean {
  return now.getTime() - new Date(shippedAt).getTime() >= AUTO_DELIVERED_DAYS * 86_400_000
}

/** When to try a failed transfer again, after `attempts` failures. */
export function nextTransferRetry(attempts: number, now: Date): Date {
  const i = Math.min(Math.max(attempts, 1), TRANSFER_BACKOFF_MINUTES.length) - 1
  return new Date(now.getTime() + TRANSFER_BACKOFF_MINUTES[i]! * 60_000)
}

// ─── Carriers and tracking ───────────────────────────────────────────────────

export const CARRIERS = [
  { value: 'usps', label: 'USPS' },
  { value: 'ups', label: 'UPS' },
  { value: 'fedex', label: 'FedEx' },
  { value: 'dhl', label: 'DHL' },
  { value: 'other', label: 'Other' },
] as const
export type Carrier = (typeof CARRIERS)[number]['value']

export const isCarrier = (v: unknown): v is Carrier => CARRIERS.some((c) => c.value === v)
export const carrierLabel = (v: string | null) => CARRIERS.find((c) => c.value === v)?.label ?? 'Other'

/**
 * Spaces and dashes out, upper case, 8 to 40 letters and digits. The format
 * check is loose on purpose: carriers have many formats, and a wrong reject
 * holds up a real shipment. Null when it can't be a tracking number.
 */
export function normalizeTracking(raw: string): string | null {
  const n = raw.replace(/[\s-]+/g, '').toUpperCase()
  return /^[A-Z0-9]{8,40}$/.test(n) ? n : null
}

/** The carrier's public tracking page, or null for Other. */
export function trackingUrl(carrier: string | null, tracking: string | null): string | null {
  if (!tracking) return null
  const t = encodeURIComponent(tracking)
  switch (carrier) {
    case 'usps':
      return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`
    case 'ups':
      return `https://www.ups.com/track?tracknum=${t}`
    case 'fedex':
      return `https://www.fedex.com/fedextrack/?trknbr=${t}`
    case 'dhl':
      return `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${t}`
    default:
      return null
  }
}

// ─── What the seller sees ────────────────────────────────────────────────────

export interface PayoutPart {
  transfer_status: string
  fulfillment_status: string
  release_after: string | null
  transferred_at: string | null
}

const shortDate = (at: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'long', day: 'numeric' }).format(new Date(at))

/** The payout line on a seller's order (board R3-7). Title Case. */
export function payoutLabel(p: PayoutPart, now: Date): string {
  switch (p.transfer_status) {
    case 'paid':
      return p.transferred_at ? `Paid Out ${shortDate(p.transferred_at)}` : 'Paid Out'
    case 'canceled':
      return 'Canceled and Refunded'
    case 'reversed':
      return 'Payout Reversed'
    case 'frozen':
      return 'Payout On Hold'
    case 'eligible':
      return p.release_after && new Date(p.release_after) > now
        ? `Paying Out ${shortDate(p.release_after)}`
        : 'Paying Out Soon'
    default:
      if (p.fulfillment_status === 'digital_ready' && p.release_after) return `Paying Out ${shortDate(p.release_after)}`
      return 'Pays Out When Shipped'
  }
}

/** The countdown chip on a To Ship order. */
export function shipByCountdown(p: ClockPart, today: string): string {
  const date = currentShipBy(p)
  const n = businessDaysUntil(today, date)
  if (n > 1) return `Ship in ${n} Business Days`
  // Friday for a Monday date is 1 business day, but not "tomorrow".
  if (n === 1) return addCalendarDays(today, 1) === date ? 'Ship by Tomorrow' : 'Ship in 1 Business Day'
  if (n === 0) return 'Ship Today'
  return 'Late: Ship Now'
}
