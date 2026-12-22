import { randomUUID } from 'node:crypto'

import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Check, MessageCircle, Printer } from 'lucide-react'
import { Suspense } from 'react'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { addCalendarDays, latestRevisedDate, payoutLabel, shipByCountdown } from '@/lib/marketplace/fulfilment'
import { orderTimeline, refundLeft, shipToLines } from '@/lib/marketplace/orders/sellerOrderView'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { CARD_FEE_LABEL, Money, Tracking, feeHint, feeLabel } from '@/components/marketplace/orders/OrderBits'
import { DoneNotice } from '@/components/marketplace/orders/DoneNotice'
import { MarkShippedForm, RevisedShipByForm } from '@/components/marketplace/orders/PartForms'
import { SellerRefundForm } from '@/components/marketplace/orders/ProtectionForms'
import { OrderDetailView } from '@/components/signed-in/shop/OrderDetailView'

// =============================================================================
// One Shop order (Shop round 2, 2d)
// =============================================================================
// Everything about one seller's part of an order on one page: what was bought
// and for how much, where it ships, the steps so far, the money, and the same
// actions as the list (Mark Shipped, a new ship date, Refund, packing slip).
// Reads follow /dashboard/orders: the owner check on the session client, the
// part through the service role, the ship-to through seller_order_ship_to().
// =============================================================================

export const metadata: Metadata = { title: 'Order | Dashboard' }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CARD = 'rounded-xl border border-charcoal/10 bg-white p-5'
const H2 = 'font-subhead text-sm font-bold text-brand-black'
interface PartRow {
  id: string
  listing_id: string
  order_id: string
  items_cents: number
  shipping_cents: number
  tax_cents: number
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
  canceled_at: string | null
  refunded_cents: number
  orders: { public_ref: string; paid_at: string | null; status: string; profile_id: string | null }
}

interface ItemRow {
  id: string
  title: string
  variant_label: string | null
  quantity: number
  unit_price_cents: number
  product_kind: string
}

const longDate = (at: string | null) =>
  at
    ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric' }).format(new Date(at))
    : ''

const STATUS_CHIP: Record<string, string> = {
  shipped: 'Shipped',
  delivered: 'Delivered',
  canceled: 'Canceled',
  digital_ready: 'Digital',
}

interface Props {
  params: Promise<{ id: string }>
}

export default async function ShopOrderPage({ params }: Props) {
  const owner = await requireOwner()
  const { id } = await params
  if (!UUID.test(id) || !sellingOpen()) notFound()

  const service = createServiceClient()
  const { data: partData } = await service
    .from('seller_orders')
    .select(
      'id, listing_id, order_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents, stripe_fee_share_cents, transfer_amount_cents, transfer_status, fulfillment_status, ship_by, revised_ship_by, release_after, transferred_at, carrier, tracking_number, shipped_at, delivered_at, canceled_at, refunded_cents, orders!inner(public_ref, paid_at, status, profile_id)'
    )
    .eq('id', id)
    .neq('orders.status', 'pending')
    .maybeSingle()
  const part = partData as unknown as PartRow | null
  if (!part) notFound()

  // The owner check runs on the session client, under RLS.
  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id, name')
    .eq('id', part.listing_id)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()

  const order = part.orders
  const [{ data: itemRows }, { data: shipToRows }, { data: caseRows }, { data: disputeRows }, { data: owedRows }, { data: thread }] =
    await Promise.all([
      supabase
        .from('order_items')
        .select('id, title, variant_label, quantity, unit_price_cents, product_kind')
        .eq('seller_order_id', part.id)
        .order('created_at'),
      supabase.rpc('seller_order_ship_to', { p_seller_order_id: part.id }),
      service.from('order_cases').select('id').eq('seller_order_id', part.id).in('status', ['open', 'seller_responded']).limit(1),
      service.from('order_disputes').select('id').eq('order_id', part.order_id).is('closed_at', null).limit(1),
      service
        .from('refunds')
        .select('owed_cents, recovered_cents')
        .eq('seller_order_id', part.id)
        .eq('status', 'succeeded')
        .gt('owed_cents', 0),
      // A signed-in shopper who has messaged this page: link the thread.
      order.profile_id
        ? service
            .from('conversations')
            .select('id')
            .eq('listing_id', part.listing_id)
            .eq('customer_user_id', order.profile_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])
  const items = (itemRows ?? []) as ItemRow[]
  const shipTo = shipToRows?.[0] ?? null
  const openCase = (caseRows ?? []).length > 0
  const openDispute = (disputeRows ?? []).length > 0
  const owed = (owedRows ?? []).reduce((sum, r) => sum + r.owed_cents - r.recovered_cents, 0)

  const now = new Date()
  const today = easternDate(now)
  const toShip = part.fulfillment_status === 'to_ship'
  const late = toShip && !!part.ship_by && (part.revised_ship_by ?? part.ship_by) < today
  const left = refundLeft(part)
  const steps = orderTimeline({ ...part, paid_at: order.paid_at })
  const listHref = `/dashboard/orders?${new URLSearchParams({ listing: part.listing_id, tab: toShip ? 'to_ship' : 'shipped' })}`

  // Ticket 430: the same order in the Signed-In Refresh look.
  if (isFeatureEnabled('signedInRefresh')) {
    return (
      <OrderDetailView
        part={part}
        publicRef={order.public_ref}
        paidAt={order.paid_at}
        items={items}
        shipTo={shipTo ? { name: shipTo.shipping_name, lines: shipToLines(shipTo.shipping_address) } : null}
        openCase={openCase}
        openDispute={openDispute}
        owedCents={owed}
        threadHref={thread ? `/dashboard/messages/${thread.id}` : null}
        casesHref={`/dashboard/orders?${new URLSearchParams({ listing: part.listing_id, tab: 'cases' })}`}
        listHref={listHref}
        leftCents={left}
        requestKey={randomUUID()}
        now={now}
      />
    )
  }

  return (
    <div className="max-w-4xl space-y-5 pb-24" data-testid="order-detail">
      <Link
        href={listHref}
        className="inline-flex min-h-[44px] items-center gap-2 font-subhead text-sm font-semibold text-charcoal hover:text-brand-black"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Shop Orders
      </Link>

      <Suspense fallback={null}>
        <DoneNotice />
      </Suspense>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl text-brand-black" data-testid="order-ref">
            Order {order.public_ref}
          </h1>
          <p className="mt-1 font-body text-sm text-charcoal-soft">
            {listing.name} · Placed {longDate(order.paid_at)}
          </p>
        </div>
        {toShip && part.ship_by ? (
          <span
            className={`rounded-full px-3 py-1 font-subhead text-xs font-bold ${
              late ? 'bg-red-100 text-red-800' : 'bg-amber-gold/30 text-brand-black'
            }`}
            data-testid="order-status"
          >
            {shipByCountdown({ ship_by: part.ship_by, revised_ship_by: part.revised_ship_by }, today)}
          </span>
        ) : (
          <span className="rounded-full bg-brand-black px-3 py-1 font-subhead text-xs font-bold text-gold" data-testid="order-status">
            {STATUS_CHIP[part.fulfillment_status] ?? 'Open'}
          </span>
        )}
      </div>

      {(openCase || openDispute) && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 font-body text-sm text-red-900" data-testid="order-hold">
          <p className="font-subhead font-bold">
            {openCase ? 'The Shopper Asked for Help With This Order' : 'This Order Has an Open Card Dispute'}
          </p>
          <p className="mt-1">
            The payout waits until it is settled.{' '}
            <Link
              href={`/dashboard/orders?${new URLSearchParams({ listing: part.listing_id, tab: 'cases' })}`}
              className="font-semibold underline"
            >
              Open Cases
            </Link>
          </p>
        </div>
      )}

      <ol className={`${CARD} grid gap-3 sm:grid-cols-4`} aria-label="Order Steps" data-testid="order-timeline">
        {steps.map((s) => (
          <li key={s.key} className="flex items-start gap-2" data-step={s.key} data-done={s.done ? 'true' : 'false'}>
            <span
              className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${
                s.done ? 'bg-amber-gold text-brand-black' : 'border border-charcoal/25 bg-white'
              }`}
              aria-hidden="true"
            >
              {s.done && <Check className="size-3" />}
            </span>
            <span>
              <span className={`block font-subhead text-sm font-semibold ${s.done ? 'text-brand-black' : 'text-charcoal-soft'}`}>
                {s.label}
              </span>
              {s.done && s.at && <span className="block font-body text-xs text-charcoal-soft">{longDate(s.at)}</span>}
            </span>
          </li>
        ))}
      </ol>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          <section className={CARD} aria-labelledby="order-items">
            <h2 id="order-items" className={H2}>
              Items
            </h2>
            <ul className="mt-3 divide-y divide-charcoal/10 font-body text-sm" data-testid="order-items">
              {items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2">
                  <span className="text-brand-black">
                    {i.quantity} × {i.title}
                    {i.variant_label && <span className="text-charcoal-soft"> · {i.variant_label}</span>}
                    {i.product_kind === 'digital' && <span className="text-charcoal-soft"> · Digital</span>}
                  </span>
                  <span className="shrink-0 text-charcoal">{formatCartCents(i.unit_price_cents * i.quantity)}</span>
                </li>
              ))}
            </ul>
          </section>

          {toShip && (
            <section className={`${CARD} space-y-4`} aria-labelledby="order-ship">
              <h2 id="order-ship" className={H2}>
                Ship This Order
              </h2>
              {part.ship_by && (
                <p className="font-body text-sm text-charcoal">
                  Ship by {formatShipBy(part.revised_ship_by ?? part.ship_by)}
                  {part.revised_ship_by && <span className="text-charcoal-soft">. New Date; We Told the Shopper.</span>}
                </p>
              )}
              <MarkShippedForm partId={part.id} />
              {part.ship_by && !part.revised_ship_by && today <= part.ship_by && (
                <RevisedShipByForm partId={part.id} min={addCalendarDays(part.ship_by, 1)} max={latestRevisedDate(part.ship_by)} />
              )}
            </section>
          )}

          {part.tracking_number && (
            <section className={CARD} aria-labelledby="order-tracking">
              <h2 id="order-tracking" className={H2}>
                Tracking
              </h2>
              <Tracking carrier={part.carrier} tracking={part.tracking_number} />
            </section>
          )}

          {['shipped', 'delivered', 'digital_ready'].includes(part.fulfillment_status) && left > 0 && (
            <details className={CARD} data-testid="seller-refund">
              <summary className="cursor-pointer font-subhead text-sm font-semibold text-brand-black">Refund the Shopper</summary>
              <div className="mt-3">
                <SellerRefundForm partId={part.id} leftCents={left} requestKey={randomUUID()} />
              </div>
            </details>
          )}
        </div>

        <aside className="space-y-5">
          {shipTo && (
            <section className={CARD} aria-labelledby="order-ship-to" data-testid="order-ship-to">
              <h2 id="order-ship-to" className={H2}>
                Ship To
              </h2>
              <div className="mt-2 font-body text-sm text-brand-black">
                <p>{shipTo.shipping_name}</p>
                {shipToLines(shipTo.shipping_address).map((l) => (
                  <p key={l}>{l}</p>
                ))}
              </div>
            </section>
          )}

          <section className={CARD} aria-labelledby="order-money">
            <h2 id="order-money" className={H2}>
              Your Money
            </h2>
            <dl className="mt-3 space-y-1 font-body text-sm" data-testid="order-money">
              <Money label="Items" cents={part.items_cents} />
              {part.shipping_cents > 0 && <Money label="Shipping Paid" cents={part.shipping_cents} />}
              <Money label={feeLabel(part.fee_bps, part.items_cents, part.shipping_cents)} cents={-part.fee_cents} />
              <Money label={CARD_FEE_LABEL} cents={-part.stripe_fee_share_cents} />
              <Money label="Your Payout" cents={part.transfer_amount_cents} strong />
              {part.refunded_cents > 0 && <Money label="Refunded to the Shopper" cents={part.refunded_cents} />}
            </dl>
            {owed > 0 && (
              <p className="mt-2 font-body text-xs text-charcoal" data-testid="order-owed">
                Owed Back: {formatCartCents(owed)}, taken from your next payout.
              </p>
            )}
            <p className="mt-2 font-body text-xs text-charcoal" data-testid="order-fee-hint">
              {feeHint(part.fee_bps)}
            </p>
            <p className="mt-2 font-subhead text-xs font-semibold text-charcoal" data-testid="order-payout-state">
              {openCase || openDispute ? `On Hold: Open ${openCase ? 'Request' : 'Card Dispute'}` : payoutLabel(part, now)}
            </p>
          </section>

          <section className={`${CARD} space-y-1`} aria-label="More for This Order">
            {toShip && (
              <Link
                href={`/packing-slip/${part.id}`}
                target="_blank"
                className="flex min-h-[44px] items-center gap-2 font-subhead text-sm font-semibold text-amber hover:underline"
                data-testid="order-slip"
              >
                <Printer className="size-4" aria-hidden="true" />
                Print Packing Slip
              </Link>
            )}
            {thread ? (
              <Link
                href={`/dashboard/messages/${thread.id}`}
                className="flex min-h-[44px] items-center gap-2 font-subhead text-sm font-semibold text-amber hover:underline"
                data-testid="order-message"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                Messages with This Shopper
              </Link>
            ) : (
              <p className="font-body text-xs text-charcoal-soft" data-testid="order-no-thread">
                Questions from the shopper about this order come through Ask for Help and show under Cases.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
