// Shop round 2, 2c: the Your Shop part of the owner's Thursday note. One
// weekly email, not a new one: a seller who turned on Your Weekly Business
// Note reads orders to ship, the week's sales and what is running low or sold
// out beside their page numbers. Pure, so tests/owner-shop-week.test.ts pins
// it; lib/notify/weeklyJob.tsx reads the rows.

import { formatCartCents } from '@/lib/marketplace/cart/build'
import { shipByCountdown } from '@/lib/marketplace/fulfilment'
import { salesThisWeek, soonestToShip, stockState, type SalePart, type ShipPart, type StockVariant } from '@/lib/marketplace/sellerShopHome'
import type { OwnerShopWeek } from '@/lib/email/templates/habit-weekly'

/** At most this many products by name in each stock list; the rest are a count. */
export const SHOP_WEEK_NAMES = 5

export interface ShopWeekProduct {
  id: string
  name: string
  product_variants: StockVariant[] | null
}

/** The fewest left of any size still for sale and counted. */
function leftOf(variants: readonly StockVariant[]): number {
  const counted = variants.filter((v) => v.is_active && v.stock_mode === 'tracked')
  return counted.length ? Math.max(0, Math.min(...counted.map((v) => v.quantity))) : 0
}

/**
 * The shop's week, or null when there is nothing to say: no order to ship, no
 * sale, nothing low or sold out. `link` wraps each dashboard path for the
 * email (habitLink) and `today` is the Eastern date the ship-by count uses.
 */
export function shopWeek(f: {
  products: readonly ShopWeekProduct[]
  toShip: readonly ShipPart[]
  sales: readonly SalePart[]
  now: Date
  today: string
  link: (path: string) => string
}): OwnerShopWeek | null {
  const low: OwnerShopWeek['low'] = []
  const soldOut: OwnerShopWeek['soldOut'] = []
  const byName = [...f.products].sort((a, b) => a.name.localeCompare(b.name))
  for (const p of byName) {
    const variants = p.product_variants ?? []
    const state = stockState(variants)
    const href = f.link(`/dashboard/products/${p.id}`)
    if (state === 'sold_out') soldOut.push({ name: p.name, href })
    else if (state === 'low') low.push({ name: p.name, left: leftOf(variants), href })
  }
  low.sort((a, b) => a.left - b.left)

  const first = soonestToShip(f.toShip)
  const sales = salesThisWeek(f.sales, f.now)
  if (f.toShip.length === 0 && sales.orders === 0 && low.length === 0 && soldOut.length === 0) return null

  return {
    toShip: f.toShip.length,
    firstShip: first?.ship_by ? shipByCountdown({ ship_by: first.ship_by, revised_ship_by: first.revised_ship_by }, f.today) : null,
    sales: { orders: sales.orders, total: formatCartCents(sales.cents) },
    low: low.slice(0, SHOP_WEEK_NAMES),
    moreLow: Math.max(0, low.length - SHOP_WEEK_NAMES),
    soldOut: soldOut.slice(0, SHOP_WEEK_NAMES),
    moreSoldOut: Math.max(0, soldOut.length - SHOP_WEEK_NAMES),
    ordersHref: f.link('/dashboard/orders'),
    lowHref: f.link('/dashboard/products?tab=low_stock'),
    soldOutHref: f.link('/dashboard/products?tab=sold_out'),
  }
}
