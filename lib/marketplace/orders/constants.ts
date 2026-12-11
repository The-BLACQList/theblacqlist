// Ticket 226. Fixed values for checkout and orders.

import { TERMS_PAID_PLANS } from '@/lib/legal/policyUpdate'

/** Recorded on each order: the Terms the shopper ticked at checkout. */
export const TERMS_VERSION = TERMS_PAID_PLANS.postedOnLabel

/**
 * The digital box, word for word from
 * docs/blacqlist/legal/marketplace/digital-products-policy.md §5.
 * Shown on our cart page before Stripe, and repeated on Stripe's page.
 */
export const DIGITAL_CONSENT_TEXT =
  "I understand that digital items in my order can't be refunded once I download them, unless a file is defective or not as described."

/**
 * Stripe needs expires_at at least 30 minutes out. 31 keeps clear of the
 * edge after the request's own latency.
 */
export const SESSION_MINUTES = 31
/** Holds outlive the session so a late completed event still finds them. */
export const HOLD_GRACE_MINUTES = 15

/** Digital parts become eligible for transfer this many days after payment. */
export const DIGITAL_RELEASE_DAYS = 3

/** Stripe allows at most 100 line items on a Checkout Session. */
export const STRIPE_MAX_LINE_ITEMS = 100

// Stripe Tax codes. [Needs CPA review] Every physical department maps to the
// general tangible goods code until the CPA picks per-department codes
// (food, clothing and the like are taxed differently by state).
export const TAX_CODE_PHYSICAL = 'txcd_99999999'
export const TAX_CODE_DIGITAL = 'txcd_10000000'
export const TAX_CODE_SHIPPING = 'txcd_92010001'

export function taxCodeFor(productKind: 'physical' | 'digital'): string {
  return productKind === 'digital' ? TAX_CODE_DIGITAL : TAX_CODE_PHYSICAL
}

/** The order page for one order. */
export const orderPath = (publicRef: string) => `/orders/${publicRef}`
