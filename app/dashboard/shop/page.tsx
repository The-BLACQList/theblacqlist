import type { Metadata } from 'next'
import Link from 'next/link'
import { CheckCircle2, ChevronRight, ExternalLink, Package, Palmtree, Plus, Settings, Truck, Wallet, TrendingUp } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate } from '@/lib/marketplace/orders/businessDays'
import { shipByCountdown } from '@/lib/marketplace/fulfilment'
import { openProofRequests } from '@/lib/marketplace/proofPhotos'
import { productStage } from '@/lib/marketplace/productReview'
import { sellingOpen, UPGRADE_TO_SELL } from '@/lib/marketplace/sellerAccess'
import { canSellFrom, loadSellerSetup, setupSteps, type StepKey } from '@/lib/marketplace/sellerSetup'
import {
  PAID_ORDER_STATUSES,
  PAYOUT_STATE_LABELS,
  UPCOMING_TRANSFER_STATUSES,
  attentionItems,
  payoutState,
  salesThisWeek,
  soonestToShip,
  stockState,
  type StockVariant,
} from '@/lib/marketplace/sellerShopHome'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { SeePayoutsForm } from '@/components/marketplace/sell/SellerStepForms'
import { CopyShopLink } from '@/components/marketplace/sell/CopyShopLink'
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

const CARD = 'rounded-2xl border border-charcoal/10 bg-white'
const GOLD_BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold'
const QUIET_BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/15 bg-white px-5 font-subhead text-sm font-semibold text-brand-black hover:bg-off-white'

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
  // Ticket 430: the new look, behind FEATURE_SIGNED_IN_REFRESH.
  const newLook = isFeatureEnabled('signedInRefresh')

  if (!sellingOpen()) {
    if (newLook) return <SellingClosed title="Shop Home" />
    return (
      <div className="max-w-3xl">
        <h1 className="font-headline text-2xl text-brand-black">Shop Home</h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft">Selling in the Shop is not open yet. We will email you when it is.</p>
      </div>
    )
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

  const chooser =
    pages.length > 1 ? (
      <nav aria-label="Choose a Page" className="flex flex-wrap gap-2" data-testid="shop-page-chooser">
        {pages.map((l) => (
          <Link
            key={l.id}
            href={`/dashboard/shop?listing=${l.id}`}
            aria-current={l.id === chosen.id ? 'page' : undefined}
            className={`inline-flex min-h-[36px] items-center rounded-full border px-4 font-subhead text-xs font-semibold ${
              l.id === chosen.id ? 'border-amber-gold bg-amber-50 text-brand-black' : 'border-charcoal/15 bg-white text-charcoal'
            }`}
          >
            {l.name}
          </Link>
        ))}
      </nav>
    ) : null

  if (!canSellFrom(chosen)) {
    if (newLook)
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
    return (
      <div className="max-w-3xl space-y-5" data-testid="shop-home">
        <h1 className="font-headline text-2xl text-brand-black">Shop Home</h1>
        {chooser}
        <div className={`${CARD} p-5`} data-testid="shop-upgrade">
          <p className="font-subhead text-base font-bold text-brand-black">{UPGRADE_TO_SELL}</p>
          <p className="mt-1 font-body text-sm text-charcoal-soft">
            Growth and Premium pages get a storefront and can sell in the Shop with one cart.
          </p>
          <Link href={`/dashboard/upgrade?page=${chosen.id}`} className={`${GOLD_BUTTON} mt-4`}>
            See Plans
          </Link>
        </div>
      </div>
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

  if (newLook)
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

  return (
    <div className="max-w-5xl space-y-6" data-testid="shop-home">
      {/* Founder walk 2026-12-17: the storefront link sat at the bottom of the
          page, so it was a hunt. It now leads, beside Add Product. */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-headline text-2xl text-brand-black">Shop Home</h1>
          <p className="mt-0.5 font-body text-sm text-charcoal-soft">{chosen.name}</p>
          {!(shopOpen && storefront) && (
            <p className="mt-1 font-body text-sm text-charcoal-soft" data-testid="shop-storefront-waits">
              Your storefront goes live when the Shop opens to shoppers. Approved products show there first.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2" data-testid="shop-header-actions">
          {shopOpen && storefront && (
            <>
              <Link href={storefront} target="_blank" rel="noopener noreferrer" className={QUIET_BUTTON} data-testid="shop-view-storefront">
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                View Your Shop
              </Link>
              <CopyShopLink path={storefront} className={QUIET_BUTTON} />
            </>
          )}
          <Link href={`/dashboard/products/new?listing=${chosen.id}`} className={GOLD_BUTTON} data-testid="shop-add-product">
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            Add Product
          </Link>
        </div>
      </div>
      {chooser}

      {facts.account?.vacation_mode && (
        <section
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-gold/60 bg-amber-50 p-5"
          data-testid="shop-vacation-card"
          aria-labelledby="shop-vacation-heading"
        >
          <div className="flex min-w-0 items-start gap-3">
            <Palmtree className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden="true" />
            <div>
              <h2 id="shop-vacation-heading" className="font-subhead text-base font-bold text-brand-black">
                Vacation Mode Is On
              </h2>
              <p className="mt-0.5 font-body text-sm text-charcoal">Shoppers can&apos;t buy your items until you turn it off.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {shopOpen && storefront && (
              <Link
                href={storefront}
                target="_blank"
                rel="noopener noreferrer"
                className={QUIET_BUTTON}
                data-testid="shop-vacation-see-shop"
              >
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                See Your Shop
              </Link>
            )}
            <Link href={`/dashboard/shop/settings?listing=${chosen.id}#vacation`} className={QUIET_BUTTON}>
              Turn It Off
            </Link>
          </div>
        </section>
      )}

      {!setupDone && (
        <section className="rounded-2xl border border-amber-gold/60 bg-white p-5 shadow-sm" data-testid="shop-setup-card" aria-labelledby="shop-setup-heading">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 id="shop-setup-heading" className="font-subhead text-base font-bold text-brand-black">
                Finish Your Shop Setup
              </h2>
              <p className="mt-0.5 font-body text-sm text-charcoal-soft">
                {doneCount} of {steps.length} Done
                {nextStep ? ` · Next: ${STEP_TITLES[nextStep.key]}` : ''}
              </p>
            </div>
            <Link href={`/dashboard/sell?listing=${chosen.id}`} className={GOLD_BUTTON}>
              Continue Setup
            </Link>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-charcoal/10" aria-hidden="true">
            <div className="h-full rounded-full bg-amber-gold" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href={`/dashboard/orders?listing=${chosen.id}`}
          className={`${CARD} group flex flex-col gap-2 p-5 transition-colors hover:border-amber-gold/60`}
          data-testid="shop-tile-to-ship"
        >
          <span className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal-soft">
            <Truck className="size-4 text-amber" aria-hidden="true" />
            Orders to Ship
          </span>
          <span className="font-headline text-3xl text-brand-black" data-count={toShip.length}>
            {toShip.length}
          </span>
          <span className="font-body text-sm text-charcoal-soft">
            {shipLine ?? 'Nothing to Ship Right Now'}
          </span>
        </Link>

        <Link
          href={`/dashboard/orders?listing=${chosen.id}&tab=shipped`}
          className={`${CARD} flex flex-col gap-2 p-5 transition-colors hover:border-amber-gold/60`}
          data-testid="shop-tile-sales"
        >
          <span className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal-soft">
            <TrendingUp className="size-4 text-amber" aria-hidden="true" />
            Sales This Week
          </span>
          <span className="font-headline text-3xl text-brand-black">{formatCartCents(sales.cents)}</span>
          <span className="font-body text-sm text-charcoal-soft">
            {sales.orders} {sales.orders === 1 ? 'Order' : 'Orders'} in the Last 7 Days
          </span>
        </Link>

        <div className={`${CARD} flex flex-col gap-2 p-5`} data-testid="shop-tile-payouts" data-payout-state={payout}>
          <span className="flex items-center gap-2 font-subhead text-sm font-semibold text-charcoal-soft">
            <Wallet className="size-4 text-amber" aria-hidden="true" />
            Payouts
          </span>
          <span className="font-headline text-xl text-brand-black">{PAYOUT_STATE_LABELS[payout]}</span>
          <span className="font-body text-sm text-charcoal-soft">
            {payout === 'on'
              ? `${formatCartCents(upcomingCents)} Coming to You · Weekly, on Mondays`
              : payout === 'checking'
                ? 'This usually takes a few minutes.'
                : 'Set up payouts in Shop Setup.'}
          </span>
          {payout === 'on' ? (
            <SeePayoutsForm listingId={chosen.id} />
          ) : (
            <Link href={`/dashboard/sell?listing=${chosen.id}`} className="font-subhead text-sm font-semibold text-brand-black underline">
              Go to Shop Setup
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <section className={CARD} aria-labelledby="shop-attention-heading" data-testid="shop-attention">
          <h2 id="shop-attention-heading" className="border-b border-charcoal/8 px-5 py-4 font-headline text-lg text-brand-black">
            Needs Attention
          </h2>
          {attention.length === 0 ? (
            <div className="flex items-start gap-3 px-5 py-5">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden="true" />
              <div>
                <p className="font-subhead text-base font-semibold text-brand-black">Nothing Needs You Right Now</p>
                <p className="mt-0.5 font-body text-sm text-charcoal-soft">
                  Stock, drafts and review notes show here when there is something to do.
                </p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-charcoal/8">
              {attention.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    data-testid={`shop-attention-${item.key}`}
                    className="flex min-h-[64px] items-center gap-4 px-5 py-4 transition-colors hover:bg-off-white focus-visible:bg-off-white focus-visible:outline-none"
                  >
                    <span className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full bg-brand-black px-2 font-headline text-base text-gold">
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-subhead text-base font-semibold text-brand-black">{item.label}</span>
                      <span className="block font-body text-sm text-charcoal-soft">{item.detail}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-charcoal-soft" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <section className={`${CARD} p-5`} aria-labelledby="shop-products-heading" data-testid="shop-products-summary">
            <h2 id="shop-products-heading" className="flex items-center gap-2 font-subhead text-base font-bold text-brand-black">
              <Package className="size-4 text-amber" aria-hidden="true" />
              Your Products
            </h2>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                ['Live', stageCount('live')],
                ['In Review', stageCount('in_review')],
                ['Drafts', stageCount('draft')],
              ].map(([label, n]) => (
                <div key={label} className="rounded-xl bg-off-white px-2 py-3">
                  <dt className="font-body text-xs text-charcoal-soft">{label}</dt>
                  <dd className="font-headline text-xl text-brand-black">{n}</dd>
                </div>
              ))}
            </dl>
            <Link href="/dashboard/products" className="mt-3 inline-flex font-subhead text-sm font-semibold text-brand-black underline">
              See Products
            </Link>
          </section>

          <Link
            href={`/dashboard/shop/settings?listing=${chosen.id}`}
            className={`${CARD} flex min-h-[64px] items-center gap-3 p-5 transition-colors hover:border-amber-gold/60`}
            data-testid="shop-settings-link"
          >
            <Settings className="size-4 shrink-0 text-amber" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-subhead text-base font-bold text-brand-black">Shop Settings</span>
              <span className="block font-body text-sm text-charcoal-soft">Shipping, returns, logo and Vacation Mode</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-charcoal-soft" aria-hidden="true" />
          </Link>
        </aside>
      </div>
    </div>
  )
}
