import { randomUUID } from 'node:crypto'

import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { latestRevisedDate, payoutLabel, shipByCountdown, addCalendarDays } from '@/lib/marketplace/fulfilment'
import { casePhotoUrls } from '@/lib/marketplace/orders/casePhotos'
import {
  PAID_ORDER_STATUSES,
  matchesOrder,
  parseOrderQuery,
  refundLeft,
  shipToVisible,
} from '@/lib/marketplace/orders/sellerOrderView'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { DoneNotice } from '@/components/marketplace/orders/DoneNotice'
import { MarkShippedForm, RevisedShipByForm } from '@/components/marketplace/orders/PartForms'
import { SellerRefundForm } from '@/components/marketplace/orders/ProtectionForms'
import { OrdersView } from '@/components/signed-in/shop/OrdersView'
import { SellingClosed } from '@/components/signed-in/shop/ShopGate'
import { CARD_FEE_LABEL, Money, Tracking, feeHint, feeLabel } from '@/components/marketplace/orders/OrderBits'
import type { CaseKind } from '@/lib/email/templates/shop-buyer-protection'

import { CasesPanel, type SellerCase, type SellerDispute } from './Cases'

// =============================================================================
// Shop Orders (ticket 227, board R3-7)
// =============================================================================
// A seller's parts of Shop orders, in three tabs: To Ship (with the ship-by
// countdown, the ship-to address, Mark Shipped and Set a New Ship Date),
// Shipped (tracking and payout state), and Cases (ticket 228: the shopper's
// requests for help and card disputes). Ticket 228 also adds Refund on a
// shipped part, what was refunded and owed back, and the payout hold line.
//
// The owner check runs on the session client (the pages are the user's own).
// The parts are read with the service role for the order reference and date,
// which the seller can't read from orders under RLS; the ship-to address
// comes through seller_order_ship_to() on the session client, as in 226.
//
// Shop round 2, 2d: each order opens its own page (/dashboard/orders/[id]),
// ?q= searches the tab by order number, item or ship-to name, and To Ship
// prints every packing slip at once (/packing-slip/batch).
// =============================================================================

export const metadata: Metadata = { title: 'Shop Orders | Dashboard' }
export const dynamic = 'force-dynamic'

type Tab = 'to_ship' | 'shipped' | 'cases'
const TABS: { key: Tab; label: string }[] = [
  { key: 'to_ship', label: 'To Ship' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'cases', label: 'Cases' },
]

const CARD = 'rounded-xl border border-charcoal/10 bg-white p-5'
const FULFILMENT_CHIP: Record<string, string> = {
  shipped: 'Shipped',
  delivered: 'Delivered',
  canceled: 'Canceled',
  digital_ready: 'Digital',
}

interface PartRow {
  id: string
  listing_id: string
  items_cents: number
  shipping_cents: number
  fee_bps: number
  fee_cents: number
  stripe_fee_share_cents: number
  transfer_amount_cents: number
  transfer_status: string
  fulfillment_status: string
  ship_by: string | null
  revised_ship_by: string | null
  release_after: string | null
  transferred_at: string | null
  carrier: string | null
  tracking_number: string | null
  shipped_at: string | null
  delivered_at: string | null
  refunded_cents: number
  tax_cents: number
  order_id: string
  orders: { public_ref: string; paid_at: string | null; shipping_name?: string | null }
}

interface CaseQueryRow {
  id: string
  seller_order_id: string
  kind: CaseKind
  status: string
  buyer_note: string
  buyer_photos: string[]
  seller_note: string | null
  respond_by: string
  escalated_at: string | null
  seller_orders: {
    items_cents: number
    shipping_cents: number
    tax_cents: number
    refunded_cents: number
    orders: { public_ref: string }
  }
}

interface DisputeQueryRow {
  id: string
  order_id: string
  amount_cents: number
  reason: string | null
  evidence_due_by: string | null
  evidence_submitted_at: string | null
  orders: { public_ref: string; seller_orders: { listing_id: string }[] }
}

const leftOf = refundLeft

interface ItemRow {
  id: string
  seller_order_id: string
  title: string
  variant_label: string | null
  quantity: number
  unit_price_cents: number
  product_kind: string
}

interface Props {
  searchParams: Promise<{ listing?: string; tab?: string; q?: string }>
}

const placed = (at: string | null) =>
  at
    ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric' }).format(new Date(at))
    : ''

export default async function ShopOrdersPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const { listing: wanted, tab: rawTab, q: rawQ } = await searchParams
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : 'to_ship'
  const q = tab === 'cases' ? '' : parseOrderQuery(rawQ)

  const newLook = isFeatureEnabled('signedInRefresh')

  if (!sellingOpen()) {
    if (newLook) return <SellingClosed title="Shop Orders" />
    return (
      <div className="max-w-3xl">
        <h1 className="font-headline text-2xl text-brand-black">Shop Orders</h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft">Selling in the Shop is not open yet. We will email you when it is.</p>
      </div>
    )
  }

  const supabase = await createClient()
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name')
  const pages = listings ?? []
  const chosen = pages.find((l) => l.id === wanted) ?? pages[0] ?? null
  if (!chosen) return null

  const service = createServiceClient()
  const cols =
    `id, listing_id, items_cents, shipping_cents, fee_bps, fee_cents, stripe_fee_share_cents, transfer_amount_cents, transfer_status, fulfillment_status, ship_by, revised_ship_by, release_after, transferred_at, carrier, tracking_number, shipped_at, delivered_at, refunded_cents, tax_cents, order_id, orders!inner(public_ref, paid_at, status${q ? ', shipping_name' : ''})`
  const base = () =>
    service
      .from('seller_orders')
      .select(cols)
      .eq('listing_id', chosen.id)
      // Unpaid checkouts are not orders yet.
      .in('orders.status', [...PAID_ORDER_STATUSES])
  const [toShipRes, doneRes] = await Promise.all([
    base().eq('fulfillment_status', 'to_ship').order('ship_by', { ascending: true }).limit(100),
    tab === 'shipped'
      ? base()
          .neq('fulfillment_status', 'to_ship')
          .order('created_at', { ascending: false })
          .limit(q ? 200 : 50)
      : Promise.resolve({ data: [] }),
  ])
  const toShip = (toShipRes.data ?? []) as unknown as PartRow[]
  const shown = tab === 'to_ship' ? toShip : tab === 'shipped' ? ((doneRes.data ?? []) as unknown as PartRow[]) : []

  const ids = shown.map((p) => p.id)
  const [{ data: itemRows }, { data: caseRows }, { data: disputeRows }, { data: owedRows }] = await Promise.all([
    ids.length
      ? supabase
          .from('order_items')
          .select('id, seller_order_id, title, variant_label, quantity, unit_price_cents, product_kind')
          .in('seller_order_id', ids)
      : Promise.resolve({ data: [] }),
    // Ticket 228: open requests for help on this page's orders.
    service
      .from('order_cases')
      .select(
        'id, seller_order_id, kind, status, buyer_note, buyer_photos, seller_note, respond_by, escalated_at, seller_orders!inner(listing_id, items_cents, shipping_cents, tax_cents, refunded_cents, orders(public_ref))'
      )
      .eq('seller_orders.listing_id', chosen.id)
      .in('status', ['open', 'seller_responded'])
      .order('respond_by', { ascending: true })
      .limit(100),
    // Open card disputes are few; keep the ones on an order with this page in it.
    service
      .from('order_disputes')
      .select('id, order_id, amount_cents, reason, evidence_due_by, evidence_submitted_at, orders(public_ref, seller_orders(listing_id))')
      .is('closed_at', null)
      .limit(200),
    ids.length
      ? service
          .from('refunds')
          .select('seller_order_id, owed_cents, recovered_cents')
          .in('seller_order_id', ids)
          .eq('status', 'succeeded')
          .gt('owed_cents', 0)
      : Promise.resolve({ data: [] }),
  ])
  const items = (itemRows ?? []) as ItemRow[]
  // ?q=: the name only finds an order whose ship-to the seller can see.
  const searchNow = new Date()
  const listed = q
    ? shown.filter((p) => {
        const partItems = items.filter((i) => i.seller_order_id === p.id)
        const physical = partItems.some((i) => i.product_kind === 'physical')
        return matchesOrder(
          {
            ref: p.orders.public_ref,
            titles: partItems.map((i) => i.title),
            name: shipToVisible(p, physical, searchNow) ? (p.orders.shipping_name ?? null) : null,
          },
          q
        )
      })
    : shown
  const openCases = (caseRows ?? []) as unknown as CaseQueryRow[]
  const openDisputes = ((disputeRows ?? []) as unknown as DisputeQueryRow[]).filter((d) =>
    d.orders?.seller_orders.some((so) => so.listing_id === chosen.id)
  )
  const owedBack = new Map<string, number>()
  for (const r of (owedRows ?? []) as { seller_order_id: string; owed_cents: number; recovered_cents: number }[]) {
    owedBack.set(r.seller_order_id, (owedBack.get(r.seller_order_id) ?? 0) + r.owed_cents - r.recovered_cents)
  }
  const casePartIds = new Set(openCases.map((c) => c.seller_order_id))
  const disputedOrders = new Set(openDisputes.map((d) => d.order_id))

  let sellerCases: SellerCase[] = []
  let sellerDisputes: SellerDispute[] = []
  if (tab === 'cases') {
    sellerCases = await Promise.all(
      openCases.map(async (c) => ({
        id: c.id,
        kind: c.kind,
        status: c.status,
        buyer_note: c.buyer_note,
        seller_note: c.seller_note,
        respond_by: c.respond_by,
        escalated_at: c.escalated_at,
        photoUrls: await casePhotoUrls(service, c.buyer_photos),
        publicRef: c.seller_orders.orders.public_ref,
        leftCents: leftOf(c.seller_orders),
      }))
    )
    const { data: notes } = openDisputes.length
      ? await service
          .from('order_dispute_notes')
          .select('dispute_id, note')
          .eq('listing_id', chosen.id)
          .in(
            'dispute_id',
            openDisputes.map((d) => d.id)
          )
      : { data: [] }
    sellerDisputes = openDisputes.map((d) => ({
      id: d.id,
      publicRef: d.orders.public_ref,
      amountCents: d.amount_cents,
      reason: d.reason,
      evidenceDueBy: d.evidence_due_by,
      submitted: !!d.evidence_submitted_at,
      note: (notes ?? []).find((n) => n.dispute_id === d.id)?.note ?? null,
    }))
  }
  const caseCount = openCases.length + openDisputes.filter((d) => !d.evidence_submitted_at).length

  const shipTo = new Map<string, { name: string; lines: string[] }>()
  if (tab === 'to_ship') {
    for (const p of listed) {
      const { data } = await supabase.rpc('seller_order_ship_to', { p_seller_order_id: p.id })
      const row = data?.[0]
      if (!row) continue
      const a = (row.shipping_address ?? {}) as Record<string, string | null>
      shipTo.set(p.id, {
        name: row.shipping_name,
        lines: [a.line1, a.line2, [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(
          (l): l is string => !!l
        ),
      })
    }
  }

  const now = new Date()
  const today = easternDate(now)
  const href = (t: Tab) => `/dashboard/orders?${new URLSearchParams({ listing: chosen.id, tab: t })}`
  const slipsLabel = toShip.length === 1 ? 'Print 1 Packing Slip' : `Print ${toShip.length} Packing Slips`

  // Ticket 430: the same orders in the Signed-In Refresh look.
  if (newLook) {
    return (
      <OrdersView
        pages={pages}
        chosen={chosen}
        tab={tab}
        q={q}
        toShipCount={toShip.length}
        caseCount={caseCount}
        slips={
          tab === 'to_ship' && toShip.length > 0
            ? { href: `/packing-slip/batch?${new URLSearchParams({ listing: chosen.id })}`, label: slipsLabel }
            : null
        }
        entries={listed.map((p) => ({
          part: p,
          publicRef: p.orders.public_ref,
          paidAt: p.orders.paid_at,
          items: items.filter((i) => i.seller_order_id === p.id),
          shipTo: shipTo.get(p.id) ?? null,
          hold: casePartIds.has(p.id) ? 'Request' : disputedOrders.has(p.order_id) ? 'Card Dispute' : null,
          owedCents: owedBack.get(p.id) ?? 0,
          leftCents: leftOf(p),
          requestKey: randomUUID(),
        }))}
        cases={sellerCases}
        disputes={sellerDisputes}
        href={href}
        now={now}
      />
    )
  }

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Shop Orders</h1>
        <p className="mt-1 font-body text-sm text-charcoal-soft">
          Ship each order by its date and add the tracking number. Your payout starts when it ships.
        </p>
      </div>

      <Suspense fallback={null}>
        <DoneNotice />
      </Suspense>

      {pages.length > 1 && (
        <nav aria-label="Choose a Page" className="flex flex-wrap gap-2">
          {pages.map((l) => (
            <Link
              key={l.id}
              href={`/dashboard/orders?listing=${l.id}`}
              aria-current={l.id === chosen.id ? 'page' : undefined}
              className={`inline-flex min-h-[36px] items-center rounded-full border px-4 font-subhead text-xs font-semibold ${
                l.id === chosen.id ? 'border-amber-gold bg-amber-50 text-brand-black' : 'border-charcoal/15 bg-white text-charcoal'
              }`}
            >
              {l.name}
            </Link>
          ))}
        </nav>
      )}

      <nav aria-label="Order Tabs" className="flex gap-1 border-b border-charcoal/10" data-testid="orders-tabs">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key)}
            aria-current={t.key === tab ? 'page' : undefined}
            className={`-mb-px inline-flex min-h-[44px] items-center border-b-2 px-4 font-subhead text-sm font-semibold ${
              t.key === tab ? 'border-amber-gold text-brand-black' : 'border-transparent text-charcoal-soft hover:text-brand-black'
            }`}
          >
            {t.label}
            {t.key === 'to_ship' && toShip.length > 0 && (
              <span className="ml-2 rounded-full bg-amber-gold px-2 py-0.5 text-xs text-brand-black">{toShip.length}</span>
            )}
            {t.key === 'cases' && caseCount > 0 && (
              <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800" data-testid="cases-count">
                {caseCount}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {tab !== 'cases' && (
        <div className="flex flex-wrap items-center gap-3">
          <form method="get" role="search" className="flex min-w-0 flex-1 items-center gap-2" data-testid="orders-search">
            <input type="hidden" name="listing" value={chosen.id} />
            <input type="hidden" name="tab" value={tab} />
            <label htmlFor="orders-q" className="sr-only">
              Search Orders
            </label>
            <input
              id="orders-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Order number, item or name"
              className="h-11 min-w-0 flex-1 rounded-full border border-charcoal/15 bg-white px-4 font-body text-sm text-brand-black"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center rounded-full border border-charcoal/20 bg-white px-4 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold"
            >
              Search
            </button>
          </form>
          {tab === 'to_ship' && toShip.length > 0 && (
            <Link
              href={`/packing-slip/batch?${new URLSearchParams({ listing: chosen.id })}`}
              target="_blank"
              className="inline-flex min-h-[44px] items-center rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold"
              data-testid="orders-print-slips"
            >
              {slipsLabel}
            </Link>
          )}
        </div>
      )}

      {q && (
        <p className="font-body text-sm text-charcoal" data-testid="orders-search-note">
          {listed.length === 1 ? '1 Order Matches' : `${listed.length} Orders Match`} “{q}”.{' '}
          <Link href={href(tab)} className="font-semibold text-amber hover:underline">
            Clear Search
          </Link>
        </p>
      )}

      {tab === 'cases' && <CasesPanel listingId={chosen.id} cases={sellerCases} disputes={sellerDisputes} />}

      {tab !== 'cases' && listed.length === 0 && (
        <div className={CARD} data-testid="orders-empty">
          <p className="font-subhead text-base font-bold text-brand-black">
            {q ? 'No Orders Match That Search' : tab === 'to_ship' ? 'Nothing to Ship Right Now' : 'No Shipped Orders Yet'}
          </p>
          <p className="mt-1 font-body text-sm text-charcoal-soft">New orders show here, and we email you when one comes in.</p>
        </div>
      )}

      <ul className="space-y-4">
        {listed.map((p) => {
          const partItems = items.filter((i) => i.seller_order_id === p.id)
          const address = shipTo.get(p.id)
          const late = p.ship_by && p.ship_by < today
          return (
            <li key={p.id} className={CARD} data-testid="order-part">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/dashboard/orders/${p.id}`}
                    className="font-subhead text-sm font-bold text-brand-black hover:text-amber hover:underline"
                    data-testid="order-open"
                  >
                    Order {p.orders.public_ref}
                  </Link>
                  <p className="font-body text-xs text-charcoal-soft">Placed {placed(p.orders.paid_at)}</p>
                </div>
                {p.fulfillment_status === 'to_ship' && p.ship_by ? (
                  <span
                    className={`rounded-full px-3 py-1 font-subhead text-xs font-bold ${
                      late ? 'bg-red-100 text-red-800' : 'bg-amber-gold/30 text-brand-black'
                    }`}
                  >
                    {shipByCountdown({ ship_by: p.ship_by, revised_ship_by: p.revised_ship_by }, today)}
                  </span>
                ) : (
                  <span className="rounded-full bg-brand-black px-3 py-1 font-subhead text-xs font-bold text-gold">
                    {FULFILMENT_CHIP[p.fulfillment_status] ?? 'Open'}
                  </span>
                )}
              </div>

              {p.fulfillment_status === 'to_ship' && p.ship_by && (
                <p className="mt-2 font-body text-sm text-charcoal">
                  Ship by {formatShipBy(p.revised_ship_by ?? p.ship_by)}
                  {p.revised_ship_by && <span className="text-charcoal-soft"> (New Date; We Told the Shopper)</span>}
                </p>
              )}

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <ul className="space-y-1 font-body text-sm">
                  {partItems.map((i) => (
                    <li key={i.id} className="text-brand-black">
                      {i.quantity} × {i.title}
                      {i.variant_label && <span className="text-charcoal-soft"> · {i.variant_label}</span>}
                      {i.product_kind === 'digital' && <span className="text-charcoal-soft"> · Digital</span>}
                    </li>
                  ))}
                </ul>
                {address && (
                  <div className="rounded-lg bg-off-white p-3 font-body text-sm text-brand-black" data-testid="order-ship-to">
                    <p className="font-subhead text-xs font-semibold text-charcoal">Ship To</p>
                    <p>{address.name}</p>
                    {address.lines.map((l) => (
                      <p key={l}>{l}</p>
                    ))}
                  </div>
                )}
              </div>

              <dl className="mt-4 space-y-1 border-t border-charcoal/10 pt-3 font-body text-sm">
                <Money label="Items" cents={p.items_cents} />
                {p.shipping_cents > 0 && <Money label="Shipping Paid" cents={p.shipping_cents} />}
                <Money label={feeLabel(p.fee_bps, p.items_cents, p.shipping_cents)} cents={-p.fee_cents} />
                <Money label={CARD_FEE_LABEL} cents={-p.stripe_fee_share_cents} />
                <Money label="Your Payout" cents={p.transfer_amount_cents} strong />
                {p.refunded_cents > 0 && <Money label="Refunded to the Shopper" cents={p.refunded_cents} />}
                {(owedBack.get(p.id) ?? 0) > 0 && (
                  <p className="font-body text-xs text-charcoal" data-testid="order-owed">
                    Owed Back: {formatCartCents(owedBack.get(p.id) ?? 0)}, taken from your next payout.
                  </p>
                )}
                <p className="pt-1 font-body text-xs text-charcoal" data-testid="order-fee-hint">
                  {feeHint(p.fee_bps)}
                </p>
                <p className="pt-1 font-subhead text-xs font-semibold text-charcoal" data-testid="order-payout-state">
                  {casePartIds.has(p.id) || disputedOrders.has(p.order_id)
                    ? `On Hold: Open ${casePartIds.has(p.id) ? 'Request' : 'Card Dispute'}`
                    : payoutLabel(p, now)}
                </p>
              </dl>

              {p.tracking_number && <Tracking carrier={p.carrier} tracking={p.tracking_number} />}

              {['shipped', 'delivered', 'digital_ready'].includes(p.fulfillment_status) && leftOf(p) > 0 && (
                <details className="mt-4 border-t border-charcoal/10 pt-4" data-testid="seller-refund">
                  <summary className="cursor-pointer font-subhead text-sm font-semibold text-brand-black">
                    Refund the Shopper
                  </summary>
                  <div className="mt-3">
                    <SellerRefundForm partId={p.id} leftCents={leftOf(p)} requestKey={randomUUID()} />
                  </div>
                </details>
              )}

              {p.fulfillment_status === 'to_ship' && (
                <div className="mt-4 space-y-4 border-t border-charcoal/10 pt-4">
                  <MarkShippedForm partId={p.id} />
                  {p.ship_by && !p.revised_ship_by && today <= p.ship_by && (
                    <RevisedShipByForm
                      partId={p.id}
                      min={addCalendarDays(p.ship_by, 1)}
                      max={latestRevisedDate(p.ship_by)}
                    />
                  )}
                  <Link
                    href={`/packing-slip/${p.id}`}
                    target="_blank"
                    className="inline-block font-subhead text-sm font-semibold text-amber hover:underline"
                  >
                    Print Packing Slip
                  </Link>
                </div>
              )}

              <Link
                href={`/dashboard/orders/${p.id}`}
                className="mt-4 inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-amber hover:underline"
              >
                View Order
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
