import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { easternDate } from '@/lib/marketplace/orders/businessDays'
import { shipByCountdown } from '@/lib/marketplace/fulfilment'
import { openProofRequests } from '@/lib/marketplace/proofPhotos'
import { productStage } from '@/lib/marketplace/productReview'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { canSellFrom, loadSellerSetup, setupSteps, type StepKey } from '@/lib/marketplace/sellerSetup'
import {
  PAID_ORDER_STATUSES,
  UPCOMING_TRANSFER_STATUSES,
  attentionItems,
  payoutState,
  salesThisWeek,
  soonestToShip,
  stockState,
  type StockVariant,
} from '@/lib/marketplace/sellerShopHome'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { SellingClosed, SellUpgrade } from '@/components/signed-in/shop/ShopGate'
import { ShopHomeView } from '@/components/signed-in/shop/ShopHomeView'

// =============================================================================
// Shop Home (Shop round 2, track 2a; founder 2026-12-15)
// =============================================================================
// "Shop should be as easy to manage as a Shopify or an Etsy. Ease of use is
// paramount." The seller's first stop: what to ship, how sales are going,
// whether payouts are on, and what to fix, with the next step one tap away.
// While setup isn't done, a card on top says what is left and links to it.
//
// Reads: the page list and products under the owner's own client (RLS); the
// setup facts and order parts with the service role, scoped to the page the
// owner's client returned (orders are not readable by the seller under RLS).
// =============================================================================

export const metadata: Metadata = { title: 'Shop Home | Dashboard' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ listing?: string }>
}

const STEP_TITLES: Record<StepKey, string> = {
  agreement: 'Seller Agreement',
  payouts: 'Payouts With Stripe',
  shipping: 'Shipping',
  returns: 'Return Policy',
  product: 'Your First Product',
}

interface ProductRow {
  id: string
  status: string
  review_status: string | null
  hidden_at: string | null
  product_variants: StockVariant[]
}

interface PartRow {
  ship_by: string | null
  revised_ship_by: string | null
}

interface SaleRow {
  items_cents: number
  shipping_cents: number
  refunded_cents: number
  tax_cents: number
  transfer_amount_cents: number
  transfer_status: string
  orders: { paid_at: string | null }
}

export default async function ShopHomePage({ searchParams }: Props) {
  const owner = await requireOwner()
  const { listing: wanted } = await searchParams

  if (!sellingOpen()) {
    return <SellingClosed title="Shop Home" />
  }

  const supabase = await createClient()
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier, slug')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name')
  const pages = listings ?? []
  const chosen = pages.find((l) => l.id === wanted) ?? pages.find((l) => canSellFrom(l)) ?? pages[0] ?? null
  if (!chosen) return null

  if (!canSellFrom(chosen)) {
    return (
      <SellUpgrade
        title="Shop Home"
        pages={pages}
        pageId={chosen.id}
        hrefFor={(id) => `/dashboard/shop?listing=${id}`}
        testId="shop-home"
        cardTestId="shop-upgrade"
        chooserTestId="shop-page-chooser"
      />
    )
  }

  const service = createServiceClient()
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const paid = [...PAID_ORDER_STATUSES]

  const [facts, productsRes, toShipRes, weekRes, upcomingRes] = await Promise.all([
    loadSellerSetup(service, chosen.id),
    supabase
      .from('marketplace_products')
      .select('id, status, review_status, hidden_at, product_variants(stock_mode, quantity, low_stock_threshold, is_active)')
      .eq('listing_id', chosen.id)
      .neq('status', 'archived'),
    service
      .from('seller_orders')
      .select('ship_by, revised_ship_by, orders!inner(status)')
      .eq('listing_id', chosen.id)
      .eq('fulfillment_status', 'to_ship')
      .in('orders.status', paid)
      .limit(500),
    service
      .from('seller_orders')
      .select('items_cents, shipping_cents, refunded_cents, tax_cents, transfer_amount_cents, transfer_status, orders!inner(status, paid_at)')
      .eq('listing_id', chosen.id)
      .in('orders.status', paid)
      .gte('orders.paid_at', weekAgo)
      .limit(1000),
    service
      .from('seller_orders')
      .select('transfer_amount_cents, orders!inner(status)')
      .eq('listing_id', chosen.id)
      .in('transfer_status', [...UPCOMING_TRANSFER_STATUSES])
      .in('orders.status', paid)
      .limit(1000),
  ])

  const steps = setupSteps(facts)
  const doneCount = steps.filter((s) => s.state === 'done').length
  const nextStep = steps.find((s) => s.state === 'next' || s.state === 'waiting') ?? null
  const setupDone = doneCount === steps.length

  const products = (productsRes.data ?? []) as unknown as ProductRow[]
  const stages = products.map((p) => productStage(p.status, p.review_status, p.hidden_at))
  const stageCount = (s: string) => stages.filter((x) => x === s).length
  const selling = products.filter((p) => p.status === 'active')
  const stock = selling.map((p) => stockState(p.product_variants ?? []))
  const proofs = await openProofRequests(
    service,
    products.map((p) => p.id)
  )

  const attention = attentionItems({
    proofsDue: proofs.filter((r) => r.status === 'requested').length,
    notApproved: stageCount('not_approved'),
    soldOut: stock.filter((s) => s === 'sold_out').length,
    lowStock: stock.filter((s) => s === 'low').length,
    drafts: stageCount('draft'),
  })

  const toShip = (toShipRes.data ?? []) as unknown as PartRow[]
  const first = soonestToShip(toShip)
  const today = easternDate(now)
  const sales = salesThisWeek(
    ((weekRes.data ?? []) as unknown as SaleRow[]).map((r) => ({ ...r, paid_at: r.orders.paid_at })),
    now
  )
  const upcomingCents = ((upcomingRes.data ?? []) as unknown as { transfer_amount_cents: number }[]).reduce(
    (sum, r) => sum + r.transfer_amount_cents,
    0
  )
  const payout = payoutState(facts.account)

  const shopOpen = isFeatureEnabled('marketplaceOpen')
  const storefront = chosen.slug ? `/vendors/${encodeURIComponent(chosen.slug)}` : null
  const shipLine = first?.ship_by
    ? shipByCountdown({ ship_by: first.ship_by, revised_ship_by: first.revised_ship_by }, today)
    : null

  return (
    <ShopHomeView
      chosen={chosen}
      pages={pages}
      setup={
        setupDone
          ? null
          : { done: doneCount, total: steps.length, next: nextStep ? STEP_TITLES[nextStep.key] : null }
      }
      vacation={Boolean(facts.account?.vacation_mode)}
      storefront={shopOpen ? storefront : null}
      toShip={toShip.length}
      shipLine={shipLine}
      sales={sales}
      payout={payout}
      upcomingCents={upcomingCents}
      attention={attention}
      products={{ live: stageCount('live'), inReview: stageCount('in_review'), drafts: stageCount('draft') }}
    />
  )
}
