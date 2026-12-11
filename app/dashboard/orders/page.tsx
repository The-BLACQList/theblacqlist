import type { Metadata } from 'next'
import Link from 'next/link'

import { requireOwner } from '@/lib/dashboard/guard'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { MARKETPLACE_FEE_BPS } from '@/lib/marketplace/fees'
import {
  carrierLabel,
  latestRevisedDate,
  payoutLabel,
  shipByCountdown,
  addCalendarDays,
  trackingUrl,
} from '@/lib/marketplace/fulfilment'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { MarkShippedForm, RevisedShipByForm } from '@/components/marketplace/orders/PartForms'

// =============================================================================
// Shop Orders (ticket 227, board R3-7)
// =============================================================================
// A seller's parts of Shop orders, in three tabs: To Ship (with the ship-by
// countdown, the ship-to address, Mark Shipped and Set a New Ship Date),
// Shipped (tracking and payout state), and Cases (ticket 228).
//
// The owner check runs on the session client (the pages are the user's own).
// The parts are read with the service role for the order reference and date,
// which the seller can't read from orders under RLS; the ship-to address
// comes through seller_order_ship_to() on the session client, as in 226.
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
const FEE_LABEL = `The BLACQList Fee (${MARKETPLACE_FEE_BPS / 100}%)`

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
  refunded_cents: number
  orders: { public_ref: string; paid_at: string | null }
}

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
  searchParams: Promise<{ listing?: string; tab?: string }>
}

const placed = (at: string | null) =>
  at
    ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric' }).format(new Date(at))
    : ''

export default async function ShopOrdersPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const { listing: wanted, tab: rawTab } = await searchParams
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : 'to_ship'

  if (!sellingOpen()) {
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
    'id, listing_id, items_cents, shipping_cents, fee_cents, stripe_fee_share_cents, transfer_amount_cents, transfer_status, fulfillment_status, ship_by, revised_ship_by, release_after, transferred_at, carrier, tracking_number, shipped_at, refunded_cents, orders!inner(public_ref, paid_at, status)'
  const base = () =>
    service
      .from('seller_orders')
      .select(cols)
      .eq('listing_id', chosen.id)
      // Unpaid checkouts are not orders yet.
      .in('orders.status', ['paid', 'partially_refunded', 'refunded', 'disputed'])
  const [toShipRes, doneRes] = await Promise.all([
    base().eq('fulfillment_status', 'to_ship').order('ship_by', { ascending: true }).limit(100),
    tab === 'shipped'
      ? base().neq('fulfillment_status', 'to_ship').order('created_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
  ])
  const toShip = (toShipRes.data ?? []) as unknown as PartRow[]
  const shown = tab === 'to_ship' ? toShip : tab === 'shipped' ? ((doneRes.data ?? []) as unknown as PartRow[]) : []

  const ids = shown.map((p) => p.id)
  const { data: itemRows } = ids.length
    ? await supabase
        .from('order_items')
        .select('id, seller_order_id, title, variant_label, quantity, unit_price_cents, product_kind')
        .in('seller_order_id', ids)
    : { data: [] }
  const items = (itemRows ?? []) as ItemRow[]

  const shipTo = new Map<string, { name: string; lines: string[] }>()
  if (tab === 'to_ship') {
    for (const p of toShip) {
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

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Shop Orders</h1>
        <p className="mt-1 font-body text-sm text-charcoal-soft">
          Ship each order by its date and add the tracking number. Your payout starts when it ships.
        </p>
      </div>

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
          </Link>
        ))}
      </nav>

      {tab === 'cases' && (
        <div className={CARD} data-testid="orders-cases-empty">
          <p className="font-subhead text-base font-bold text-brand-black">No Open Cases</p>
          <p className="mt-1 font-body text-sm text-charcoal-soft">
            When a shopper reports a problem with an order, it shows here for you to answer.
          </p>
        </div>
      )}

      {tab !== 'cases' && shown.length === 0 && (
        <div className={CARD} data-testid="orders-empty">
          <p className="font-subhead text-base font-bold text-brand-black">
            {tab === 'to_ship' ? 'Nothing to Ship Right Now' : 'No Shipped Orders Yet'}
          </p>
          <p className="mt-1 font-body text-sm text-charcoal-soft">New orders show here, and we email you when one comes in.</p>
        </div>
      )}

      <ul className="space-y-4">
        {shown.map((p) => {
          const partItems = items.filter((i) => i.seller_order_id === p.id)
          const address = shipTo.get(p.id)
          const late = p.ship_by && p.ship_by < today
          return (
            <li key={p.id} className={CARD} data-testid="order-part">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-subhead text-sm font-bold text-brand-black">Order {p.orders.public_ref}</p>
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
                <Money label={FEE_LABEL} cents={-p.fee_cents} />
                <Money label="Card Processing" cents={-p.stripe_fee_share_cents} />
                <Money label="Your Payout" cents={p.transfer_amount_cents} strong />
                <p className="pt-1 font-subhead text-xs font-semibold text-charcoal" data-testid="order-payout-state">
                  {payoutLabel(p, now)}
                </p>
              </dl>

              {p.tracking_number && <Tracking carrier={p.carrier} tracking={p.tracking_number} />}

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
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Money({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) {
  const cls = strong ? 'font-subhead font-bold text-brand-black' : 'text-charcoal'
  return (
    <div className="flex justify-between gap-3">
      <dt className={cls}>{label}</dt>
      <dd className={cls}>{cents < 0 ? `−${formatCartCents(-cents)}` : formatCartCents(cents)}</dd>
    </div>
  )
}

function Tracking({ carrier, tracking }: { carrier: string | null; tracking: string }) {
  const url = trackingUrl(carrier, tracking)
  return (
    <p className="mt-3 font-body text-sm text-charcoal">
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
