// Shop round 2, 2d: the seller's order page and order search.

import { describe, expect, it } from 'vitest'

import {
  ORDER_QUERY_MAX,
  matchesOrder,
  orderTimeline,
  parseOrderQuery,
  refundLeft,
  shipToLines,
  shipToVisible,
  type TimelinePart,
} from '@/lib/marketplace/orders/sellerOrderView'

const NOW = new Date('2026-12-15T17:00:00Z')
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

describe('ship-to lines', () => {
  it('prints street, unit and city line, skipping blanks', () => {
    expect(
      shipToLines({ line1: '12 Oak St', line2: 'Apt 3', city: 'Atlanta', state: 'GA', postal_code: '30303' })
    ).toEqual(['12 Oak St', 'Apt 3', 'Atlanta, GA 30303'])
    expect(shipToLines({ line1: '12 Oak St', city: 'Atlanta' })).toEqual(['12 Oak St', 'Atlanta'])
    expect(shipToLines(null)).toEqual([])
  })
})

describe('ship-to privacy, matching seller_order_ship_to()', () => {
  const part = (over: Partial<Parameters<typeof shipToVisible>[0]> = {}) => ({
    fulfillment_status: 'to_ship',
    shipped_at: null,
    delivered_at: null,
    ...over,
  })

  it('shows To Ship and recently shipped physical orders', () => {
    expect(shipToVisible(part(), true, NOW)).toBe(true)
    expect(shipToVisible(part({ fulfillment_status: 'shipped', shipped_at: daysAgo(29) }), true, NOW)).toBe(true)
    expect(
      shipToVisible(part({ fulfillment_status: 'delivered', shipped_at: daysAgo(40), delivered_at: daysAgo(10) }), true, NOW)
    ).toBe(true)
  })

  it('hides digital, old and canceled orders', () => {
    expect(shipToVisible(part(), false, NOW)).toBe(false)
    expect(shipToVisible(part({ fulfillment_status: 'shipped', shipped_at: daysAgo(31) }), true, NOW)).toBe(false)
    expect(shipToVisible(part({ fulfillment_status: 'canceled' }), true, NOW)).toBe(false)
    expect(shipToVisible(part({ fulfillment_status: 'shipped' }), true, NOW)).toBe(false)
  })
})

describe('order search', () => {
  const order = { ref: 'BQ-7K2M9QXA', titles: ['Speckled Mug', 'Linen Apron'], name: 'Ada Lovelace' }

  it('reads the query from the URL', () => {
    expect(parseOrderQuery('  bq-7k2m   9qxa ')).toBe('bq-7k2m 9qxa')
    expect(parseOrderQuery(['x'])).toBe('')
    expect(parseOrderQuery('x'.repeat(200))).toHaveLength(ORDER_QUERY_MAX)
  })

  it('finds by order number with or without BQ, ignoring case and spacing', () => {
    expect(matchesOrder(order, 'BQ-7K2M9QXA')).toBe(true)
    expect(matchesOrder(order, 'bq 7k2m')).toBe(true)
    expect(matchesOrder(order, '7k2m9qxa')).toBe(true)
    expect(matchesOrder(order, 'BQ-0000')).toBe(false)
  })

  it('finds by item title and by a name the seller can see', () => {
    expect(matchesOrder(order, 'linen')).toBe(true)
    expect(matchesOrder(order, 'lovelace')).toBe(true)
    expect(matchesOrder({ ...order, name: null }, 'lovelace')).toBe(false)
    expect(matchesOrder(order, '')).toBe(true)
  })
})

describe('order steps', () => {
  const base: TimelinePart = {
    fulfillment_status: 'to_ship',
    transfer_status: 'held',
    paid_at: daysAgo(3),
    shipped_at: null,
    delivered_at: null,
    canceled_at: null,
    transferred_at: null,
  }
  const done = (p: TimelinePart) => orderTimeline(p).map((s) => `${s.key}:${s.done ? 1 : 0}`)

  it('walks a shipped order from placed to paid out', () => {
    expect(done(base)).toEqual(['placed:1', 'shipped:0', 'delivered:0', 'paid_out:0'])
    expect(done({ ...base, fulfillment_status: 'shipped', shipped_at: daysAgo(1) })).toEqual([
      'placed:1',
      'shipped:1',
      'delivered:0',
      'paid_out:0',
    ])
    expect(
      done({
        ...base,
        fulfillment_status: 'delivered',
        shipped_at: daysAgo(2),
        delivered_at: daysAgo(1),
        transfer_status: 'paid',
        transferred_at: daysAgo(0),
      })
    ).toEqual(['placed:1', 'shipped:1', 'delivered:1', 'paid_out:1'])
  })

  it('shows a download step for digital and a short path for canceled', () => {
    expect(done({ ...base, fulfillment_status: 'digital_ready' })).toEqual(['placed:1', 'ready:1', 'paid_out:0'])
    expect(done({ ...base, fulfillment_status: 'canceled', canceled_at: daysAgo(1) })).toEqual(['placed:1', 'canceled:1'])
  })

  it('keeps the step labels in Title Case without claim words', () => {
    const labels = [
      ...orderTimeline(base),
      ...orderTimeline({ ...base, fulfillment_status: 'digital_ready' }),
      ...orderTimeline({ ...base, fulfillment_status: 'canceled' }),
    ].map((s) => s.label)
    for (const l of labels) expect(l).toMatch(/^([A-Z][a-z]*)( (and|[A-Z][a-z]*))*$/)
    expect(labels.join(' ')).not.toMatch(/\b(verified|confirmed|all|every|only)\b|—|\(|\)/i)
  })
})

describe('refund left', () => {
  it('counts items, shipping and tax, less what was refunded, never below zero', () => {
    expect(refundLeft({ items_cents: 2000, shipping_cents: 500, tax_cents: 200, refunded_cents: 700 })).toBe(2000)
    expect(refundLeft({ items_cents: 100, shipping_cents: 0, tax_cents: 0, refunded_cents: 500 })).toBe(0)
  })
})
