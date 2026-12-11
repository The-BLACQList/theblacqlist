// Ticket 226. The marketplace fee and the per-shop split of one charge.
//
// The rules are docs/blacqlist/legal/marketplace/fees-and-payouts.md §3, and
// the worked examples in §5 and §6 are the tests (tests/fees-226.test.ts):
//
//   1. Integer cents throughout.
//   2. 8% of each shop's items plus shipping (never tax), rounded half up.
//   3. The actual Stripe fee from the charge's balance transaction.
//   4. Each shop's share of it = fee × (its items + shipping + its tax) ÷ the
//      whole charge, rounded half up per shop.
//   5. The rounding remainder is the platform's: short, BLACQList pays it;
//      over, BLACQList keeps it. No shop absorbs another's rounding.
//   6. Transfer = items + shipping − 8% fee − Stripe share. Tax stays with
//      BLACQList (the marketplace facilitator remits it).
//
// The ticket text said "last shop takes the remainder"; the legal doc's rule 5
// wins (noted in the 226 build notes).

export const MARKETPLACE_FEE_BPS = 800

/** a × b ÷ c rounded half up, for non-negative integers. */
function mulDivHalfUp(a: number, b: number, c: number): number {
  if (c <= 0) return 0
  return Math.floor((2 * a * b + c) / (2 * c))
}

/** The 8% (or feeBps) on one shop's items plus shipping. */
export function marketplaceFeeCents(itemsCents: number, shippingCents: number, feeBps = MARKETPLACE_FEE_BPS): number {
  return mulDivHalfUp(itemsCents + shippingCents, feeBps, 10_000)
}

export interface ShopPart {
  listingId: string
  itemsCents: number
  shippingCents: number
  /** Stripe Tax on this shop's item lines plus its shipping line. 0 before payment. */
  taxCents: number
}

export interface ShopSplit extends ShopPart {
  feeBps: number
  feeCents: number
  /** items + shipping + tax: this shop's part of the charge. */
  partCents: number
  stripeFeeShareCents: number
  transferCents: number
}

export interface OrderSplit {
  shops: ShopSplit[]
  /** Sum of every shop's part. Must equal Stripe's amount_total. */
  partsCents: number
  stripeFeeCents: number
  /** Actual Stripe fee minus the shops' rounded shares: > 0 BLACQList pays it, < 0 it keeps it. */
  platformStripeRemainderCents: number
  feeTotalCents: number
  taxTotalCents: number
  /** What stays in BLACQList's balance: charge − Stripe fee − transfers (tax + fees − remainder). */
  platformKeepsCents: number
}

/**
 * Split one paid charge across its shops. Before payment (order creation)
 * pass stripeFeeCents 0 and tax 0: fee and transfer are then provisional;
 * the webhook calls it again with Stripe's tax and actual fee.
 */
export function splitOrder(
  shops: ShopPart[],
  stripeFeeCents: number,
  feeBps = MARKETPLACE_FEE_BPS
): OrderSplit {
  for (const s of shops) {
    for (const n of [s.itemsCents, s.shippingCents, s.taxCents]) {
      if (!Number.isInteger(n) || n < 0) throw new Error(`splitOrder: bad amount ${n} for ${s.listingId}`)
    }
  }
  if (!Number.isInteger(stripeFeeCents) || stripeFeeCents < 0) {
    throw new Error(`splitOrder: bad Stripe fee ${stripeFeeCents}`)
  }

  const partsCents = shops.reduce((sum, s) => sum + s.itemsCents + s.shippingCents + s.taxCents, 0)
  const out: ShopSplit[] = shops.map((s) => {
    const partCents = s.itemsCents + s.shippingCents + s.taxCents
    const feeCents = marketplaceFeeCents(s.itemsCents, s.shippingCents, feeBps)
    const stripeFeeShareCents = mulDivHalfUp(stripeFeeCents, partCents, partsCents)
    // Never negative. Stripe's 50-cent minimum keeps real orders far from it.
    const transferCents = Math.max(0, s.itemsCents + s.shippingCents - feeCents - stripeFeeShareCents)
    return { ...s, feeBps, feeCents, partCents, stripeFeeShareCents, transferCents }
  })

  const shares = out.reduce((sum, s) => sum + s.stripeFeeShareCents, 0)
  const transfers = out.reduce((sum, s) => sum + s.transferCents, 0)
  return {
    shops: out,
    partsCents,
    stripeFeeCents,
    platformStripeRemainderCents: stripeFeeCents - shares,
    feeTotalCents: out.reduce((sum, s) => sum + s.feeCents, 0),
    taxTotalCents: out.reduce((sum, s) => sum + s.taxCents, 0),
    platformKeepsCents: partsCents - stripeFeeCents - transfers,
  }
}
