// Ticket 226. splitOrder against the worked examples in
// docs/blacqlist/legal/marketplace/fees-and-payouts.md §5 and §6, plus the
// ticket's edge cases.

import { describe, expect, it } from 'vitest'

import { MARKETPLACE_FEE_BPS, marketplaceFeeCents, splitOrder, type ShopPart } from '@/lib/marketplace/fees'

const shop = (listingId: string, itemsCents: number, shippingCents = 0, taxCents = 0): ShopPart => ({
  listingId,
  itemsCents,
  shippingCents,
  taxCents,
})

function expectBalanced(split: ReturnType<typeof splitOrder>) {
  // Every cent of the charge is a transfer, the Stripe fee, or BLACQList's.
  const transfers = split.shops.reduce((s, x) => s + x.transferCents, 0)
  expect(transfers + split.stripeFeeCents + split.platformKeepsCents).toBe(split.partsCents)
  // What BLACQList keeps is its tax and fees, less any rounding it paid.
  expect(split.platformKeepsCents).toBe(split.taxTotalCents + split.feeTotalCents - split.platformStripeRemainderCents)
}

describe('splitOrder (fees-and-payouts §3)', () => {
  it('is 8%', () => {
    expect(MARKETPLACE_FEE_BPS).toBe(800)
    expect(marketplaceFeeCents(4800, 795)).toBe(448) // 447.60
    expect(marketplaceFeeCents(1200, 0)).toBe(96)
  })

  it('matches the §5 worked example (2 shops, one digital)', () => {
    const split = splitOrder([shop('A', 4800, 795, 392), shop('B', 1200, 0, 84)], 241)
    expect(split.partsCents).toBe(7271)
    expect(split.shops.map((s) => s.feeCents)).toEqual([448, 96])
    expect(split.shops.map((s) => s.stripeFeeShareCents)).toEqual([198, 43])
    expect(split.shops.map((s) => s.transferCents)).toEqual([4949, 1061])
    expect(split.platformStripeRemainderCents).toBe(0)
    expect(split.platformKeepsCents).toBe(1020)
    expect(split.taxTotalCents + split.feeTotalCents).toBe(476 + 544)
    expectBalanced(split)
  })

  it('has BLACQList pay a short remainder (§6, fee 100, three equal parts)', () => {
    const split = splitOrder([shop('A', 1000), shop('B', 1000), shop('C', 1000)], 100)
    expect(split.shops.map((s) => s.stripeFeeShareCents)).toEqual([33, 33, 33])
    expect(split.platformStripeRemainderCents).toBe(1)
    expectBalanced(split)
  })

  it('has BLACQList keep an extra cent (§6, fee 101, exact shares 33.5 / 33.5 / 34)', () => {
    const split = splitOrder([shop('A', 670), shop('B', 670), shop('C', 680)], 101)
    expect(split.shops.map((s) => s.stripeFeeShareCents)).toEqual([34, 34, 34])
    expect(split.platformStripeRemainderCents).toBe(-1)
    expectBalanced(split)
  })

  it('handles one shop: the whole Stripe fee is its share', () => {
    const split = splitOrder([shop('A', 2500, 500, 210)], 123)
    expect(split.shops[0]).toMatchObject({ feeCents: 240, stripeFeeShareCents: 123, transferCents: 2637, partCents: 3210 })
    expect(split.platformStripeRemainderCents).toBe(0)
    expectBalanced(split)
  })

  it('handles three shops with tax and shipping', () => {
    const split = splitOrder([shop('A', 4800, 795, 392), shop('B', 1200, 0, 84), shop('C', 3333, 0, 0)], 338)
    expect(split.partsCents).toBe(7271 + 3333)
    // Shares sum within a cent per shop of the fee, the rest is the platform's.
    const shares = split.shops.reduce((s, x) => s + x.stripeFeeShareCents, 0)
    expect(Math.abs(338 - shares)).toBeLessThanOrEqual(split.shops.length)
    expectBalanced(split)
  })

  it('handles digital only and free shipping', () => {
    const digital = splitOrder([shop('A', 999), shop('B', 1500)], 102)
    expect(digital.shops.map((s) => s.feeCents)).toEqual([80, 120]) // 79.92, 120
    expectBalanced(digital)
    const free = splitOrder([shop('A', 6000, 0, 420)], 204)
    expect(free.shops[0]).toMatchObject({ shippingCents: 0, feeCents: 480, transferCents: 6000 - 480 - 204 })
    expectBalanced(free)
  })

  it('handles the 1-cent edge: a tiny part gets no fee and no share, never a negative transfer', () => {
    const split = splitOrder([shop('A', 5000, 0, 0), shop('B', 1, 0, 0)], 175)
    expect(split.shops[1]).toMatchObject({ feeCents: 0, stripeFeeShareCents: 0, transferCents: 1 })
    expect(split.shops[0]!.stripeFeeShareCents).toBe(175)
    expectBalanced(split)
    // Pathological: fee bigger than the part. The transfer floors at 0.
    const odd = splitOrder([shop('A', 10)], 40)
    expect(odd.shops[0]!.transferCents).toBe(0)
  })

  it('is provisional before payment: no tax, no Stripe fee', () => {
    const split = splitOrder([shop('A', 4800, 795), shop('B', 1200)], 0)
    expect(split.shops.map((s) => s.transferCents)).toEqual([5595 - 448, 1200 - 96])
  })

  it('refuses bad amounts', () => {
    expect(() => splitOrder([shop('A', -1)], 0)).toThrow()
    expect(() => splitOrder([shop('A', 1.5)], 0)).toThrow()
    expect(() => splitOrder([shop('A', 100)], -3)).toThrow()
  })
})
