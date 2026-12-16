// =============================================================================
// The seller's Shop Home (Shop round 2, track 2a; founder 2026-12-15)
// =============================================================================
// "Shop should be as easy to manage as a Shopify or an Etsy. Ease of use is
// paramount." Shop Home (/dashboard/shop) is the seller's one page for their
// shop: orders to ship, sales this week, payouts, and what needs attention.
// The pure helpers live here so the tests pin them; the page does the reads.
// (lib/marketplace/shopHome.ts is the shopper's Shop home, ticket 215.)
// =============================================================================

import { currentShipBy } from '@/lib/marketplace/fulfilment'
import { payoutsReady, type SellerAccountRow } from '@/lib/marketplace/sellerSetup'

/** An order that isn't paid yet is a checkout, not an order. */
export const PAID_ORDER_STATUSES = ['paid', 'partially_refunded', 'refunded', 'disputed'] as const

/** Money still coming to the seller. Paid, reversed and frozen parts are not. */
export const UPCOMING_TRANSFER_STATUSES = ['held', 'eligible'] as const

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// ─── Stock ───────────────────────────────────────────────────────────────────

export interface StockVariant {
  stock_mode: string
  quantity: number
  low_stock_threshold: number | null
  is_active: boolean
}

export type StockState = 'sold_out' | 'low' | 'ok'

/**
 * A product is sold out when it has sizes for sale and none has stock left.
 * It runs low when one size is out, or at or under the seller's low stock
 * number. Unlimited stock never runs out.
 */
export function stockState(variants: readonly StockVariant[]): StockState {
  const active = variants.filter((v) => v.is_active)
  if (active.length === 0) return 'ok'
  const tracked = active.filter((v) => v.stock_mode === 'tracked')
  if (tracked.length === active.length && tracked.every((v) => v.quantity <= 0)) return 'sold_out'
  const low = tracked.some(
    (v) => v.quantity <= 0 || (v.low_stock_threshold !== null && v.quantity <= v.low_stock_threshold)
  )
  return low ? 'low' : 'ok'
}

// ─── Needs Attention ─────────────────────────────────────────────────────────

export interface AttentionInput {
  drafts: number
  notApproved: number
  proofsDue: number
  soldOut: number
  lowStock: number
}

export interface AttentionItem {
  key: 'proofs' | 'not_approved' | 'sold_out' | 'low_stock' | 'drafts'
  label: string
  detail: string
  href: string
  count: number
}

/** What to fix in the shop, most urgent first. Empty means nothing waits. */
export function attentionItems(input: AttentionInput): AttentionItem[] {
  const items: AttentionItem[] = []
  if (input.proofsDue > 0)
    items.push({
      key: 'proofs',
      label: `Add ${plural(input.proofsDue, 'Proof Photo', 'Proof Photos')}`,
      detail: 'We asked for a photo of the real item. It keeps the product in the Shop.',
      href: '/dashboard/products',
      count: input.proofsDue,
    })
  if (input.notApproved > 0)
    items.push({
      key: 'not_approved',
      label: `Fix ${plural(input.notApproved, 'Product', 'Products')}`,
      detail: 'We asked for changes before it can go live.',
      href: '/dashboard/products?tab=needs_changes',
      count: input.notApproved,
    })
  if (input.soldOut > 0)
    items.push({
      key: 'sold_out',
      label: `Restock ${plural(input.soldOut, 'Product', 'Products')}`,
      detail: 'Sold out products stay on your page, but shoppers can’t buy them.',
      href: '/dashboard/products?tab=sold_out',
      count: input.soldOut,
    })
  if (input.lowStock > 0)
    items.push({
      key: 'low_stock',
      label: `${plural(input.lowStock, 'Product Is', 'Products Are')} Running Low`,
      detail: 'A size is out, or stock is at your low stock number.',
      href: '/dashboard/products?tab=low_stock',
      count: input.lowStock,
    })
  if (input.drafts > 0)
    items.push({
      key: 'drafts',
      label: `Finish ${plural(input.drafts, 'Draft', 'Drafts')}`,
      detail: 'Drafts stay out of the Shop until you send them to review.',
      href: '/dashboard/products?tab=drafts',
      count: input.drafts,
    })
  return items
}

// ─── Orders and money ────────────────────────────────────────────────────────

export interface ShipPart {
  ship_by: string | null
  revised_ship_by: string | null
}

const shipDate = (p: ShipPart) => (p.ship_by ? currentShipBy({ ship_by: p.ship_by, revised_ship_by: p.revised_ship_by }) : null)

/** The part to ship first, or null when none has a ship-by date. */
export function soonestToShip<T extends ShipPart>(parts: readonly T[]): T | null {
  let best: T | null = null
  let bestDate: string | null = null
  for (const p of parts) {
    const date = shipDate(p)
    if (date && (!bestDate || date < bestDate)) {
      best = p
      bestDate = date
    }
  }
  return best
}

export interface SalePart {
  items_cents: number
  shipping_cents: number
  refunded_cents: number
  tax_cents: number
  paid_at: string | null
}

/**
 * Sales in the last 7 days: items and shipping on orders paid in that time,
 * less what was refunded of them. Tax isn't the seller's, so it is left out.
 */
export function salesThisWeek(parts: readonly SalePart[], now: Date): { cents: number; orders: number } {
  const since = now.getTime() - 7 * 24 * 60 * 60 * 1000
  let cents = 0
  let orders = 0
  for (const p of parts) {
    if (!p.paid_at || new Date(p.paid_at).getTime() < since) continue
    orders++
    const refundedOfSale = Math.max(0, p.refunded_cents - p.tax_cents)
    cents += Math.max(0, p.items_cents + p.shipping_cents - refundedOfSale)
  }
  return { cents, orders }
}

export type PayoutState = 'on' | 'checking' | 'disconnected' | 'not_set_up'

export function payoutState(account: SellerAccountRow | null): PayoutState {
  if (account?.deauthorized_at) return 'disconnected'
  if (payoutsReady(account)) return 'on'
  if (account?.stripe_account_id && account.details_submitted) return 'checking'
  return 'not_set_up'
}

export const PAYOUT_STATE_LABELS: Record<PayoutState, string> = {
  on: 'Payouts On',
  checking: 'Stripe Is Checking',
  disconnected: 'Stripe Disconnected',
  not_set_up: 'Payouts Not Set Up',
}
