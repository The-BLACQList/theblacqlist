import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { Suspense } from 'react'

import { formatCartCents } from '@/lib/marketplace/cart/build'
import { formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { orderPath } from '@/lib/marketplace/orders/constants'
import { GUEST_TOKEN_PARAM, guestMayOpen } from '@/lib/marketplace/orders/guestLink'
import { PUBLIC_REF_PATTERN } from '@/lib/marketplace/orders/publicRef'
import { isShopSelling } from '@/lib/marketplace/purchasable'
import { autoCancelDate, carrierLabel, trackingUrl } from '@/lib/marketplace/fulfilment'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { DoneNotice } from '@/components/marketplace/orders/DoneNotice'
import { CancelForRefundForm, MarkDeliveredForm } from '@/components/marketplace/orders/PartForms'

import { ClearGuestCart } from './ClearGuestCart'
import { PendingRefresh } from './PendingRefresh'
import { PartProtection, type CaseRowView } from './Protection'

// Ticket 226. The order page (board R3-3, step 2): where Stripe sends the
// shopper after paying, and the link in the receipt email. Read with the
// shopper's own client, so RLS shows an order to its buyer and no one else.
// A guest order (no profile_id, guest checkout) opens with the ?t= link
// token instead (guestLink.ts) and is read with the service role. No
// referrer leaves this page, so the token never reaches a carrier's site.
// Ticket 227 adds tracking, the late notice with Cancel for a Full Refund,
// and Mark Delivered. Ticket 228 adds downloads, refunds and Ask for Help.

export const metadata: Metadata = {
  title: 'Your Order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export const dynamic = 'force-dynamic'

const CHIP: Record<string, { label: string; cls: string }> = {
  to_ship: { label: 'Preparing', cls: 'bg-amber/15 text-brand-black' },
  shipped: { label: 'Shipped', cls: 'bg-brand-black text-gold' },
  delivered: { label: 'Delivered', cls: 'bg-brand-black text-gold' },
  digital_ready: { label: 'Ready', cls: 'bg-brand-black text-gold' },
  canceled: { label: 'Canceled', cls: 'bg-hairline text-charcoal' },
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  if (!isShopSelling()) notFound()
  const [{ ref }, query] = await Promise.all([params, searchParams])
  if (!PUBLIC_REF_PATTERN.test(ref)) notFound()

  const own = await createClient()
  const {
    data: { user },
  } = await own.auth.getUser()

  // A guest order with a good token reads with the service role; anything
  // else is the shopper's own order under RLS, behind a sign-in.
  const token = typeof query[GUEST_TOKEN_PARAM] === 'string' ? query[GUEST_TOKEN_PARAM] : null
  let guestToken: string | undefined
  if (token) {
    const service = createServiceClient()
    const { data: head } = await service.from('orders').select('public_ref, profile_id').eq('public_ref', ref).maybeSingle()
    if (head && guestMayOpen(head, token)) guestToken = token
  }
  if (!guestToken && !user) {
    // Back from Stripe without a session or a working link (marketplace
    // vetting, piece 1): say thanks instead of a cold Sign In page. Shows no
    // order details, so it reads nothing and is safe on a made-up link.
    if (query.placed === '1') return <PlacedWithoutLink orderPath={orderPath(ref)} />
    redirect(`/sign-in?next=${encodeURIComponent(orderPath(ref))}`)
  }
  const supabase = guestToken ? createServiceClient() : own

  const { data: order } = await supabase
    .from('orders')
    .select('id, public_ref, email, status, items_cents, shipping_cents, tax_cents, total_cents, created_at, paid_at')
    .eq('public_ref', ref)
    .maybeSingle()
  if (!order) notFound()

  const [{ data: parts }, { data: items }] = await Promise.all([
    supabase
      .from('seller_orders')
      .select(
          'id, listing_id, shipping_cents, fulfillment_status, ship_by, revised_ship_by, delay_notice_sent_at, carrier, tracking_number, refunded_cents, shipped_at, delivered_at, listings(name, slug)'
        )
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('order_items')
      .select('id, seller_order_id, title, variant_label, unit_price_cents, quantity, product_kind')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
  ])

  // Ticket 228: downloads, refunds and requests for help, read under RLS.
  const [{ data: grants }, { data: refunds }, { data: cases }] = await Promise.all([
    supabase
      .from('download_grants')
      .select('id, seller_order_id, order_item_id, files, download_count, max_downloads, first_download_at')
      .eq('order_id', order.id),
    supabase
      .from('refunds')
      .select('id, seller_order_id, amount_cents, goods_cents, tax_cents, items, status, created_at')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('order_cases')
      .select('id, seller_order_id, kind, status, buyer_note, seller_note, respond_by, escalated_at, decision_note, buyer_photos, created_at')
      .eq('order_id', order.id)
      .order('created_at', { ascending: false }),
  ])
  const live = order.status === 'paid' || order.status === 'partially_refunded'
  const now = new Date()

  const pending = order.status === 'pending'
  const canceled = order.status === 'canceled'
  const placed = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' }).format(
    new Date(order.created_at)
  )

  return (
    <div className="min-h-screen bg-off-white">
      <div className="mx-auto max-w-3xl px-4 py-8 md:px-6 lg:px-8">
        {pending && <PendingRefresh />}
        {guestToken && query.placed === '1' && !canceled && <ClearGuestCart />}
        <Suspense fallback={null}>
          <div className="mb-4 empty:hidden">
            <DoneNotice />
          </div>
        </Suspense>
        <p className="font-subhead text-xs font-bold uppercase tracking-[0.12em] text-charcoal-soft">Order {order.public_ref}</p>
        <h1 className="mt-1 font-headline text-3xl text-brand-black">
          {pending ? 'Finishing Your Payment' : canceled ? 'This Order Was Canceled' : 'Thanks for Your Order'}
        </h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft" role="status">
          {pending
            ? 'Stripe is sending us your payment. This page updates by itself in a few seconds.'
            : canceled
              ? 'Checkout ended before payment, so nothing was charged. Your cart is still saved.'
              : `Placed ${placed}. We emailed your receipt to ${order.email}. Each shop ships its own part.`}
        </p>

        <div className="mt-6 space-y-4">
          {(parts ?? []).map((part) => {
            const shop = part.listings as { name: string; slug: string } | null
            const chip = CHIP[part.fulfillment_status] ?? CHIP.to_ship!
            const partItems = (items ?? []).filter((i) => i.seller_order_id === part.id)
            return (
              <section key={part.id} className="rounded-xl border border-hairline bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-headline text-lg text-brand-black">{shop?.name ?? 'A Shop'}</h2>
                  {!pending && (
                    <span className={`shrink-0 rounded-full px-3 py-1 font-subhead text-xs font-bold ${chip.cls}`}>{chip.label}</span>
                  )}
                </div>
                <ul className="mt-3 space-y-2 font-body text-sm">
                  {partItems.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3">
                      <span className="text-brand-black">
                        {i.quantity} × {i.title}
                        {i.variant_label && <span className="text-charcoal-soft"> · {i.variant_label}</span>}
                        {i.product_kind === 'digital' && <span className="text-charcoal-soft"> · Digital</span>}
                      </span>
                      <span className="shrink-0 font-semibold text-brand-black">{formatCartCents(i.unit_price_cents * i.quantity)}</span>
                    </li>
                  ))}
                  {part.shipping_cents > 0 && (
                    <li className="flex justify-between gap-3 text-charcoal">
                      <span>Shipping</span>
                      <span>{formatCartCents(part.shipping_cents)}</span>
                    </li>
                  )}
                </ul>
                {!pending && part.fulfillment_status === 'to_ship' && part.ship_by && !part.delay_notice_sent_at && (
                  <p className="mt-3 font-body text-xs text-charcoal-soft">Ships by {formatShipBy(part.ship_by)}</p>
                )}
                {!pending && part.fulfillment_status === 'to_ship' && part.ship_by && part.delay_notice_sent_at && (
                  <div className="mt-4 space-y-3 rounded-lg bg-amber-50 p-4" data-testid="order-part-late">
                    <p className="font-subhead text-sm font-bold text-brand-black">Running Late</p>
                    <p className="font-body text-sm text-charcoal">
                      {shop?.name ?? 'This shop'} hasn&apos;t shipped this part yet.{' '}
                      {part.revised_ship_by
                        ? `They now expect to ship it by ${formatShipBy(part.revised_ship_by)}.`
                        : "They haven't given us a new ship date."}{' '}
                      You can wait, or cancel this part for a full refund. If it hasn&apos;t shipped by{' '}
                      {formatShipBy(autoCancelDate(part.ship_by))}, we&apos;ll cancel it and refund you.
                    </p>
                    <CancelForRefundForm partId={part.id} guestToken={guestToken} />
                  </div>
                )}
                {(part.fulfillment_status === 'shipped' || part.fulfillment_status === 'delivered') && part.tracking_number && (
                  <TrackingLine carrier={part.carrier} tracking={part.tracking_number} />
                )}
                {part.fulfillment_status === 'shipped' && (
                  <div className="mt-3">
                    <MarkDeliveredForm partId={part.id} guestToken={guestToken} />
                  </div>
                )}
                {part.fulfillment_status === 'canceled' && part.refunded_cents > 0 && (
                  <p className="mt-3 font-body text-xs text-charcoal-soft">
                    Refunded {formatCartCents(part.refunded_cents)} to your card, including shipping and tax.
                  </p>
                )}
                {!pending && !canceled && (
                  <PartProtection
                    publicRef={order.public_ref}
                    partId={part.id}
                    timing={{
                      fulfillment_status: part.fulfillment_status,
                      shipped_at: part.shipped_at,
                      delivered_at: part.delivered_at,
                      paid_at: order.paid_at,
                    }}
                    live={live}
                    digitalLines={partItems.filter((i) => i.product_kind === 'digital')}
                    grants={(grants ?? []).filter((g) => g.seller_order_id === part.id)}
                    refunds={
                      part.fulfillment_status === 'canceled'
                        ? []
                        : (refunds ?? []).filter((r) => r.seller_order_id === part.id)
                    }
                    cases={(cases ?? []).filter((c) => c.seller_order_id === part.id) as CaseRowView[]}
                    now={now}
                    guestToken={guestToken}
                  />
                )}
              </section>
            )
          })}
        </div>

        <dl className="mt-6 space-y-2 rounded-xl border border-hairline bg-white p-5 font-body text-sm">
          <div className="flex justify-between">
            <dt className="text-charcoal">Items</dt>
            <dd className="text-brand-black">{formatCartCents(order.items_cents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-charcoal">Shipping</dt>
            <dd className="text-brand-black">{order.shipping_cents === 0 ? 'Free' : formatCartCents(order.shipping_cents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-charcoal">Tax</dt>
            <dd className="text-brand-black">{pending ? 'Being Added' : formatCartCents(order.tax_cents)}</dd>
          </div>
          <div className="flex justify-between border-t border-hairline pt-2">
            <dt className="font-subhead font-bold text-brand-black">{pending || canceled ? 'Total Before Tax' : 'Total Paid'}</dt>
            <dd className="font-subhead font-bold text-brand-black">{formatCartCents(order.total_cents)}</dd>
          </div>
        </dl>

        <p className="mt-6 font-body text-xs text-charcoal-soft">
          {!pending && !canceled && 'The charge on your statement reads BLACQLIST* SHOP. '}
          <Link href="/marketplace" className="font-semibold text-amber hover:underline">
            Keep Shopping
          </Link>
        </p>
      </div>
    </div>
  )
}

function TrackingLine({ carrier, tracking }: { carrier: string | null; tracking: string }) {
  const url = trackingUrl(carrier, tracking)
  return (
    <p className="mt-3 font-body text-xs text-charcoal-soft">
      {carrierLabel(carrier)} Tracking:{' '}
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-amber hover:underline">
          {tracking}
        </a>
      ) : (
        <span className="font-semibold text-brand-black">{tracking}</span>
      )}
    </p>
  )
}

function PlacedWithoutLink({ orderPath: path }: { orderPath: string }) {
  return (
    <div className="min-h-screen bg-off-white">
      <div className="mx-auto max-w-3xl px-4 py-8 md:px-6 lg:px-8" data-testid="order-placed-no-link">
        <ClearGuestCart />
        <h1 className="font-headline text-3xl text-brand-black">Thanks for Your Order</h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft" role="status">
          We are emailing your receipt with a link to this order. Open that link to see your order and its tracking.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Link
            href="/marketplace"
            className="inline-flex h-12 items-center justify-center rounded-lg bg-brand-black px-6 font-subhead text-sm font-bold text-gold hover:bg-brand-black/90"
          >
            Keep Shopping
          </Link>
          <Link href={`/sign-in?next=${encodeURIComponent(path)}`} className="font-body text-sm text-charcoal underline">
            Have an Account? Sign In
          </Link>
        </div>
      </div>
    </div>
  )
}
