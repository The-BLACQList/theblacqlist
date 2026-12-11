// Ticket 225. Shipping for one shop's part of the cart. Pure, so the maths
// is tested without a database (tests/cart-225.test.ts).
//
// Each physical item ships on its product's shipping profile. Per profile:
// base_cents for the first unit, plus additional_item_cents for each unit
// after it. A profile with free_over_cents ships free when the shop's
// physical items come to that much or more. Digital items add nothing.
// Tax is not here: it is worked out at checkout, once there is an address.

export interface ShippingProfileRate {
  id: string
  base_cents: number
  additional_item_cents: number
  free_over_cents: number | null
  processing_days_min: number
  processing_days_max: number
}

export interface ShippingLine {
  productKind: 'physical' | 'digital'
  shippingProfileId: string | null
  quantity: number
  /** unit price × quantity */
  lineCents: number
}

export interface ShopShipping {
  shippingCents: number
  /** The lowest free-shipping threshold among the shop's profiles, when any. */
  freeOverCents: number | null
  /** True when the threshold was reached and shipping came to $0 because of it. */
  freeApplied: boolean
  /** Processing days across the shop's physical items; null when none ship. */
  shipsIn: { min: number; max: number } | null
  /** Nothing to ship: every line is digital. */
  digitalOnly: boolean
}

export function shopShipping(
  lines: ShippingLine[],
  profiles: ReadonlyMap<string, ShippingProfileRate>
): ShopShipping {
  const physical = lines.filter((l) => l.productKind === 'physical' && l.quantity > 0)
  if (physical.length === 0) {
    return { shippingCents: 0, freeOverCents: null, freeApplied: false, shipsIn: null, digitalOnly: true }
  }

  const physicalSubtotal = physical.reduce((sum, l) => sum + l.lineCents, 0)
  const units = new Map<string, number>()
  for (const l of physical) {
    // A physical item always has a profile while it is sellable (the
    // purchasable rule). A missing one ships at $0 rather than failing.
    if (!l.shippingProfileId) continue
    units.set(l.shippingProfileId, (units.get(l.shippingProfileId) ?? 0) + l.quantity)
  }

  let shippingCents = 0
  let freeOverCents: number | null = null
  let freeApplied = false
  let min = Infinity
  let max = 0
  for (const [profileId, count] of units) {
    const p = profiles.get(profileId)
    if (!p) continue
    min = Math.min(min, p.processing_days_min)
    max = Math.max(max, p.processing_days_max)
    if (p.free_over_cents !== null) {
      freeOverCents = freeOverCents === null ? p.free_over_cents : Math.min(freeOverCents, p.free_over_cents)
      if (physicalSubtotal >= p.free_over_cents) {
        freeApplied = true
        continue
      }
    }
    shippingCents += p.base_cents + p.additional_item_cents * (count - 1)
  }

  return {
    shippingCents,
    freeOverCents,
    freeApplied,
    shipsIn: min === Infinity ? null : { min, max },
    digitalOnly: false,
  }
}
