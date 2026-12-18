// Vetting piece 4: what an order form says once it worked. The action returns
// the same words, and the order page shows them in a notice after the refresh
// (the form itself is gone by then, since the order moved on).

export const ORDER_DONE = {
  shipped: 'Marked Shipped. We Emailed the Shopper the Tracking Number.',
  date: 'New Ship Date Saved. We Told the Shopper.',
  canceled: 'Canceled. Your Refund Is on Its Way.',
  delivered: 'Marked Delivered. Thank You.',
} as const

export type OrderDone = keyof typeof ORDER_DONE

/** The search param the notice reads. */
export const ORDER_DONE_PARAM = 'done'

export function isOrderDone(value: string | null | undefined): value is OrderDone {
  return !!value && Object.prototype.hasOwnProperty.call(ORDER_DONE, value)
}
