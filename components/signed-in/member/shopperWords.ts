import type { StatusKind } from '@/components/signed-in/kit/StatusPill'

/** Ticket 431: a shopper's order in words. Pure, so it can be tested. */

export interface BuyerOrder {
  id: string
  public_ref: string
  status: string
  total_cents: number
  paid_at: string | null
  created_at: string
  seller_orders: { fulfillment_status: string; listings: { name: string } | null }[]
  order_cases: { status: string }[]
}

/** Who it came from: "Sweet Hands Bakery", or both shops of a mixed order. */
export function shopNames(o: Pick<BuyerOrder, 'seller_orders'>): string {
  const names = [...new Set(o.seller_orders.map((p) => p.listings?.name).filter(Boolean))]
  return names.join(', ') || 'Shop Order'
}

/** Today's words for each state, with a pill kind. A status we don't know never shows raw. */
export function buyerOrderState(o: Pick<BuyerOrder, 'status' | 'seller_orders' | 'order_cases'>): {
  label: string
  kind: StatusKind
} {
  if (o.order_cases.some((c) => c.status === 'open' || c.status === 'seller_responded')) {
    return { label: 'Request Open', kind: 'waiting' }
  }
  switch (o.status) {
    case 'paid':
      return o.seller_orders.length > 0 &&
        o.seller_orders.every((p) => p.fulfillment_status !== 'to_ship')
        ? { label: 'Sent', kind: 'done' }
        : { label: 'Preparing', kind: 'plain' }
    case 'partially_refunded':
      return { label: 'Part Refunded', kind: 'plain' }
    case 'refunded':
      return { label: 'Refunded', kind: 'no' }
    case 'canceled':
      return { label: 'Canceled', kind: 'no' }
    default:
      return { label: 'Order Placed', kind: 'plain' }
  }
}
