// Shop round 2, 2d: what a seller sees on one order, and order search.
// Pure, so the rules are unit tested (tests/seller-order-view.test.ts).

/** Days after shipping or delivery that the ship-to stays readable. */
export const SHIP_TO_DAYS = 30

/** Order statuses that count as orders: unpaid checkouts are not orders yet. */
export const PAID_ORDER_STATUSES = ['paid', 'partially_refunded', 'refunded', 'disputed'] as const

/** The longest search kept from the URL. */
export const ORDER_QUERY_MAX = 80

export interface Address {
  line1?: string | null
  line2?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
}

/** The ship-to address as printed lines: street, unit, "City, ST 12345". */
export function shipToLines(raw: unknown): string[] {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Address
  const cityLine = [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [a.line1, a.line2, cityLine].filter((l): l is string => !!l)
}

export interface ShipToPart {
  fulfillment_status: string
  shipped_at: string | null
  delivered_at: string | null
}

/**
 * Whether the seller may see the shopper's name and address. The same rule as
 * seller_order_ship_to() (20270105000000_shop_sweep_privacy.sql): physical
 * items, and To Ship or shipped in the last 30 days. Search uses it, so a name
 * only finds orders that would show that name.
 */
export function shipToVisible(p: ShipToPart, hasPhysical: boolean, now: Date): boolean {
  if (!hasPhysical) return false
  if (p.fulfillment_status === 'to_ship') return true
  if (p.fulfillment_status !== 'shipped' && p.fulfillment_status !== 'delivered') return false
  const last = [p.shipped_at, p.delivered_at].filter((x): x is string => !!x).map((x) => new Date(x).getTime())
  if (last.length === 0) return false
  return Math.max(...last) > now.getTime() - SHIP_TO_DAYS * 86_400_000
}

/** The search box value from the URL: trimmed, single spaces, capped. */
export function parseOrderQuery(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.trim().replace(/\s+/g, ' ').slice(0, ORDER_QUERY_MAX)
}

export interface SearchableOrder {
  ref: string
  titles: string[]
  /** The ship-to name, or null when the seller can't see it. */
  name: string | null
}

const fold = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/**
 * Finds an order by its number (with or without "BQ-"), an item title or the
 * shopper's name, ignoring case and spacing.
 */
export function matchesOrder(o: SearchableOrder, q: string): boolean {
  const needle = fold(q)
  if (!needle) return true
  const ref = fold(o.ref)
  if (ref.includes(needle) || ref.replace(/^bq/, '').includes(needle)) return true
  if (o.titles.some((t) => fold(t).includes(needle))) return true
  return !!o.name && fold(o.name).includes(needle)
}

export interface TimelinePart {
  fulfillment_status: string
  transfer_status: string
  paid_at: string | null
  shipped_at: string | null
  delivered_at: string | null
  canceled_at: string | null
  transferred_at: string | null
}

export interface TimelineStep {
  key: 'placed' | 'shipped' | 'delivered' | 'paid_out' | 'canceled' | 'ready'
  label: string
  at: string | null
  done: boolean
}

/** The steps of one order, in order, for the detail page. Title Case. */
export function orderTimeline(p: TimelinePart): TimelineStep[] {
  const placed: TimelineStep = { key: 'placed', label: 'Placed', at: p.paid_at, done: true }
  if (p.fulfillment_status === 'canceled') {
    return [placed, { key: 'canceled', label: 'Canceled and Refunded', at: p.canceled_at, done: true }]
  }
  const paidOut: TimelineStep = {
    key: 'paid_out',
    label: 'Paid Out',
    at: p.transferred_at,
    done: p.transfer_status === 'paid',
  }
  if (p.fulfillment_status === 'digital_ready') {
    return [placed, { key: 'ready', label: 'Download Ready', at: p.paid_at, done: true }, paidOut]
  }
  return [
    placed,
    { key: 'shipped', label: 'Shipped', at: p.shipped_at, done: !!p.shipped_at },
    { key: 'delivered', label: 'Delivered', at: p.delivered_at, done: !!p.delivered_at },
    paidOut,
  ]
}

/** What is left to refund on a part, tax included. */
export const refundLeft = (p: { items_cents: number; shipping_cents: number; tax_cents: number; refunded_cents: number }) =>
  Math.max(0, p.items_cents + p.shipping_cents + p.tax_cents - p.refunded_cents)
