import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { render } from '@react-email/components'

import { OwnerWeeklyEmail } from '@/lib/email/templates/habit-weekly'
import { SHOP_WEEK_NAMES, shopWeek, type ShopWeekProduct } from '@/lib/notify/ownerShopWeek'

// Shop round 2, 2c: the Your Shop part of the owner's Thursday note.

const NOW = new Date('2026-12-17T14:00:00Z') // a Thursday
const TODAY = '2026-12-17'
const link = (p: string) => `L:${p}`
const v = (quantity: number, over: Partial<{ stock_mode: string; low_stock_threshold: number | null; is_active: boolean }> = {}) => ({
  stock_mode: 'tracked',
  quantity,
  low_stock_threshold: 3,
  is_active: true,
  ...over,
})
const product = (id: string, name: string, variants: ShopWeekProduct['product_variants']): ShopWeekProduct => ({
  id,
  name,
  product_variants: variants,
})
const base = { toShip: [], sales: [], now: NOW, today: TODAY, link }

describe('shopWeek', () => {
  it('is null on a quiet week', () => {
    expect(shopWeek({ ...base, products: [product('a', 'Mug', [v(20)])] })).toBeNull()
    expect(shopWeek({ ...base, products: [product('a', 'Mug', [v(0, { stock_mode: 'unlimited' })])] })).toBeNull()
  })

  it('lists low stock fewest first and sold out by name', () => {
    const week = shopWeek({
      ...base,
      products: [
        product('a', 'Mug', [v(3)]),
        product('b', 'Bowl', [v(0)]),
        product('c', 'Apron', [v(1), v(10)]),
        product('d', 'Candle', [v(0), v(0)]),
      ],
    })!
    expect(week.low).toEqual([
      { name: 'Apron', left: 1, href: 'L:/dashboard/products/c' },
      { name: 'Mug', left: 3, href: 'L:/dashboard/products/a' },
    ])
    expect(week.soldOut.map((p) => p.name)).toEqual(['Bowl', 'Candle'])
    expect(week.lowHref).toBe('L:/dashboard/products?tab=low_stock')
  })

  it('names up to five of each and counts the rest', () => {
    const many = Array.from({ length: SHOP_WEEK_NAMES + 2 }, (_, i) => product(`p${i}`, `Item ${i}`, [v(1)]))
    const week = shopWeek({ ...base, products: many })!
    expect(week.low).toHaveLength(SHOP_WEEK_NAMES)
    expect(week.moreLow).toBe(2)
  })

  it('counts orders to ship with the first due, and the week of sales', () => {
    const week = shopWeek({
      ...base,
      products: [],
      toShip: [
        { ship_by: '2026-12-22', revised_ship_by: null },
        { ship_by: '2026-12-18', revised_ship_by: null },
      ],
      sales: [
        { items_cents: 2500, shipping_cents: 500, refunded_cents: 0, tax_cents: 0, paid_at: '2026-12-15T12:00:00Z' },
        { items_cents: 9900, shipping_cents: 0, refunded_cents: 0, tax_cents: 0, paid_at: '2026-12-01T12:00:00Z' },
      ],
    })!
    expect(week.toShip).toBe(2)
    expect(week.firstShip).toBe('Ship by Tomorrow')
    expect(week.sales).toEqual({ orders: 1, total: '$30.00' })
  })
})

describe('the Your Shop email part', () => {
  const data = {
    pageName: 'Clay Studio',
    stats: null,
    waiting: [],
    oneThing: { label: 'Post an Update', detail: 'Share something new.', href: 'https://x.test/p' },
  }
  const footer = { switchLabel: 'Your Weekly Business Note', unsubscribeUrl: 'https://x.test/u', manageUrl: 'https://x.test/m', postalAddress: 'x' }

  it('shows the shop sections when there is a shop week', async () => {
    const week = shopWeek({ ...base, products: [product('a', 'Mug', [v(2)]), product('b', 'Bowl', [v(0)])], toShip: [{ ship_by: '2026-12-18', revised_ship_by: null }] })!
    const text = await render(createElement(OwnerWeeklyEmail, { data: { ...data, shop: week }, buttonUrl: 'https://x.test', footer }), { plainText: true })
    expect(text).toMatch(/your shop/i)
    expect(text).toContain('1 Order to Ship')
    expect(text).toMatch(/running low/i)
    expect(text).toContain('2 left')
    expect(text).toMatch(/sold out/i)
  })

  it('leaves them out for a page that does not sell', async () => {
    const text = await render(createElement(OwnerWeeklyEmail, { data, buttonUrl: 'https://x.test', footer }), { plainText: true })
    expect(text).not.toMatch(/your shop|running low|sold out/i)
  })
})
