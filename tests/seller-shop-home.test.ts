// Shop round 2, track 2a: the seller's Shop Home and Ship Orders on Home.

import { describe, expect, it } from 'vitest'

import { needsYouItems } from '@/lib/dashboard/home'
import {
  PAYOUT_STATE_LABELS,
  attentionItems,
  payoutState,
  salesThisWeek,
  soonestToShip,
  stockState,
  type StockVariant,
} from '@/lib/marketplace/sellerShopHome'
import type { SellerAccountRow } from '@/lib/marketplace/sellerSetup'

const v = (over: Partial<StockVariant> = {}): StockVariant => ({
  stock_mode: 'tracked',
  quantity: 5,
  low_stock_threshold: null,
  is_active: true,
  ...over,
})

describe('stockState', () => {
  it('reads sold out, low and fine', () => {
    expect(stockState([v({ quantity: 0 })])).toBe('sold_out')
    expect(stockState([v({ quantity: 0 }), v({ quantity: 0 })])).toBe('sold_out')
    expect(stockState([v({ quantity: 0 }), v()])).toBe('low')
    expect(stockState([v({ quantity: 2, low_stock_threshold: 2 })])).toBe('low')
    expect(stockState([v({ quantity: 3, low_stock_threshold: 2 })])).toBe('ok')
    expect(stockState([v()])).toBe('ok')
  })

  it('never runs out on unlimited stock, and skips switched-off sizes', () => {
    expect(stockState([v({ stock_mode: 'unlimited', quantity: 0 })])).toBe('ok')
    expect(stockState([v({ stock_mode: 'unlimited', quantity: 0 }), v({ quantity: 0 })])).toBe('low')
    expect(stockState([v({ quantity: 0, is_active: false }), v()])).toBe('ok')
    expect(stockState([])).toBe('ok')
  })
})

describe('attentionItems', () => {
  const none = { drafts: 0, notApproved: 0, proofsDue: 0, soldOut: 0, lowStock: 0 }

  it('is empty when nothing waits', () => {
    expect(attentionItems(none)).toEqual([])
  })

  it('puts the most urgent first, with counts in the label', () => {
    const items = attentionItems({ drafts: 2, notApproved: 1, proofsDue: 1, soldOut: 3, lowStock: 1 })
    expect(items.map((i) => i.key)).toEqual(['proofs', 'not_approved', 'sold_out', 'low_stock', 'drafts'])
    expect(items.map((i) => i.label)).toEqual([
      'Add 1 Proof Photo',
      'Fix 1 Product',
      'Restock 3 Products',
      '1 Product Is Running Low',
      'Finish 2 Drafts',
    ])
    for (const i of items) expect(i.href.startsWith('/dashboard/products')).toBe(true)
  })

  it('keeps UI copy rules', () => {
    const items = attentionItems({ drafts: 2, notApproved: 2, proofsDue: 2, soldOut: 2, lowStock: 2 })
    const text = items.map((i) => `${i.label} ${i.detail}`).join(' ')
    expect(text).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|—|\(|\)/i)
    expect(Object.values(PAYOUT_STATE_LABELS).join(' ')).not.toMatch(/\b(verified|confirmed)\b/i)
  })
})

describe('orders and money', () => {
  it('finds the part to ship first, using a revised date when set', () => {
    const parts = [
      { id: 'a', ship_by: '2026-12-20', revised_ship_by: null },
      { id: 'b', ship_by: '2026-12-18', revised_ship_by: '2026-12-22' },
      { id: 'c', ship_by: '2026-12-19', revised_ship_by: null },
      { id: 'd', ship_by: null, revised_ship_by: null },
    ]
    expect(soonestToShip(parts)?.id).toBe('c')
    expect(soonestToShip([{ ship_by: null, revised_ship_by: null }])).toBeNull()
    expect(soonestToShip([])).toBeNull()
  })

  it('adds up the last 7 days of sales, less refunds and tax', () => {
    const now = new Date('2026-12-15T17:00:00Z')
    const sale = (paid_at: string | null, refunded_cents = 0, tax_cents = 0) => ({
      items_cents: 2000,
      shipping_cents: 500,
      refunded_cents,
      tax_cents,
      paid_at,
    })
    expect(
      salesThisWeek(
        [
          sale('2026-12-14T12:00:00Z'),
          sale('2026-12-10T12:00:00Z', 1100, 100),
          sale('2026-12-01T12:00:00Z'),
          sale(null),
        ],
        now
      )
    ).toEqual({ cents: 2500 + 1500, orders: 2 })
  })

  it('reads the payout state', () => {
    const acct = (over: Partial<SellerAccountRow>) => over as SellerAccountRow
    expect(payoutState(null)).toBe('not_set_up')
    expect(payoutState(acct({ stripe_account_id: 'acct_1', details_submitted: true, charges_enabled: false, payouts_enabled: false, deauthorized_at: null }))).toBe('checking')
    expect(payoutState(acct({ stripe_account_id: 'acct_1', details_submitted: true, charges_enabled: true, payouts_enabled: true, deauthorized_at: null }))).toBe('on')
    expect(payoutState(acct({ stripe_account_id: 'acct_1', deauthorized_at: '2026-12-01' }))).toBe('disconnected')
  })
})

describe('Home: Ship Orders', () => {
  const base = { pageId: 'p1', reviewsToAnswer: 0, publicUrl: null, status: 'published' }

  it('comes first when orders wait to ship', () => {
    const items = needsYouItems({ ...base, ordersToShip: 2, messagesUnread: 1 })
    expect(items.map((i) => i.key)).toEqual(['orders', 'messages'])
    expect(items[0]).toMatchObject({ label: 'Ship Orders', href: '/dashboard/orders', count: 2 })
    expect(items[0]!.detail).toBe('2 Shop orders are waiting to ship.')
  })

  it('stays away while nothing waits or selling is closed', () => {
    expect(needsYouItems({ ...base, ordersToShip: 0 })).toEqual([])
    expect(needsYouItems(base)).toEqual([])
  })
})
