import type { Metadata } from 'next'
import Link from 'next/link'

import { AdminCancelPartForm, OrderHoldForm, SellerFreezeForm } from '@/components/admin/ShopOrderActions'
import { requireAdmin } from '@/lib/admin/guard'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { TRANSFER_ALERT_AFTER, carrierLabel, payoutLabel } from '@/lib/marketplace/fulfilment'
import { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Shop orders, admin (ticket 227)
// =============================================================================
// The latest paid Shop orders, or one found by its reference, with each
// seller's part: the money split, ship and payout state, failed payout
// attempts. From here an admin holds an order's payouts, freezes a seller's
// payouts, or cancels an unshipped part with a refund.
// =============================================================================

export const metadata: Metadata = { title: 'Shop Orders' }
export const dynamic = 'force-dynamic'

const REF = /^[A-Z0-9-]{4,24}$/

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  paid: 'Paid',
  partially_refunded: 'Partly Refunded',
  refunded: 'Refunded',
  disputed: 'Disputed',
  canceled: 'Canceled',
  expired: 'Expired',
}

const FULFILMENT_LABELS: Record<string, string> = {
  to_ship: 'To Ship',
  shipped: 'Shipped',
  delivered: 'Delivered',
  canceled: 'Canceled',
  digital_ready: 'Digital',
}

interface Part {
  id: string
  listing_id: string
  items_cents: number
  shipping_cents: number
  tax_cents: number
  fee_cents: number
  stripe_fee_share_cents: number
  transfer_amount_cents: number
  transfer_status: string
  fulfillment_status: string
  ship_by: string | null
  revised_ship_by: string | null
  release_after: string | null
  transferred_at: string | null
  transfer_attempts: number
  transfer_error: string | null
  carrier: string | null
  tracking_number: string | null
  refunded_cents: number
  listings: { name: string } | null
}

interface Order {
  id: string
  public_ref: string
  email: string
  status: string
  needs_review: boolean
  review_reason: string | null
  paid_at: string | null
  total_cents: number
  seller_orders: Part[]
}

interface Props {
  searchParams: Promise<{ q?: string }>
}

function when(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default async function AdminShopOrdersPage({ searchParams }: Props) {
  await requireAdmin()
  const { q: rawQ } = await searchParams
  const q = rawQ?.trim().toUpperCase() ?? ''
  const service = createServiceClient()

  let query = service
    .from('orders')
    .select(
      'id, public_ref, email, status, needs_review, review_reason, paid_at, total_cents, seller_orders(id, listing_id, items_cents, shipping_cents, tax_cents, fee_cents, stripe_fee_share_cents, transfer_amount_cents, transfer_status, fulfillment_status, ship_by, revised_ship_by, release_after, transferred_at, transfer_attempts, transfer_error, carrier, tracking_number, refunded_cents, listings(name))'
    )
    .neq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(q ? 5 : 30)
  if (q && REF.test(q)) query = query.eq('public_ref', q)
  const { data } = q && !REF.test(q) ? { data: [] } : await query
  const orders = (data ?? []) as unknown as Order[]

  const listingIds = [...new Set(orders.flatMap((o) => o.seller_orders.map((p) => p.listing_id)))]
  const { data: statusRows } = listingIds.length
    ? await service.from('seller_status').select('listing_id, trust, transfers_frozen_at, late_count').in('listing_id', listingIds)
    : { data: [] }
  const sellerStatus = new Map((statusRows ?? []).map((s) => [s.listing_id, s]))
  const now = new Date()

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <Link href="/admin/marketplace" className="font-subhead text-sm font-semibold text-amber hover:text-light-gold">
          ← Marketplace
        </Link>
        <h1 className="mt-1 font-headline text-2xl text-brand-black">Shop Orders</h1>
        <p className="mt-0.5 font-body text-sm text-charcoal-soft">
          Paid orders, each seller’s part, and their payouts. Payouts that fail {TRANSFER_ALERT_AFTER} times email the
          admins.
        </p>
      </div>

      <form className="flex gap-2" role="search">
        <input
          name="q"
          defaultValue={rawQ ?? ''}
          placeholder="Order Reference"
          aria-label="Order Reference"
          className="h-10 w-64 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm uppercase focus:border-amber-gold focus:outline-none"
        />
        <button
          type="submit"
          className="h-10 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold"
        >
          Find
        </button>
        {q && (
          <Link href="/admin/marketplace/orders" className="self-center font-subhead text-sm text-charcoal hover:underline">
            Clear
          </Link>
        )}
      </form>

      {orders.length === 0 && (
        <p className="rounded-xl border border-charcoal/10 bg-white p-5 font-body text-sm text-charcoal-soft">
          {q ? 'No order with that reference.' : 'No Shop orders yet.'}
        </p>
      )}

      <ul className="space-y-4">
        {orders.map((o) => (
          <li key={o.id} className="rounded-xl border border-charcoal/10 bg-white p-5" data-testid="admin-order">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-subhead text-sm font-bold text-brand-black">
                  {o.public_ref} · {STATUS_LABELS[o.status] ?? o.status} · {formatCartCents(o.total_cents)}
                </p>
                <p className="font-body text-xs text-charcoal-soft">
                  Paid {when(o.paid_at)} · {o.email}
                </p>
                {o.needs_review && (
                  <p className="mt-1 font-body text-xs font-semibold text-red-700">
                    Payouts Held{o.review_reason ? `: ${o.review_reason}` : ''}
                  </p>
                )}
              </div>
              <OrderHoldForm orderId={o.id} held={o.needs_review} />
            </div>

            <ul className="mt-4 space-y-3">
              {o.seller_orders.map((p) => {
                const s = sellerStatus.get(p.listing_id)
                return (
                  <li key={p.id} className="rounded-lg bg-off-white p-4 font-body text-xs text-charcoal" data-testid="admin-order-part">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-subhead text-sm font-semibold text-brand-black">
                        {p.listings?.name ?? 'Seller'} · {FULFILMENT_LABELS[p.fulfillment_status] ?? p.fulfillment_status}
                        {s?.trust === 'new' && <span className="text-charcoal-soft"> · New Seller</span>}
                        {s?.transfers_frozen_at && <span className="text-red-700"> · Frozen</span>}
                        {(s?.late_count ?? 0) > 0 && <span className="text-charcoal-soft"> · Late {s?.late_count}×</span>}
                      </p>
                      <p className="font-semibold text-brand-black">{payoutLabel(p, now)}</p>
                    </div>
                    <p className="mt-1">
                      Items {formatCartCents(p.items_cents)} · Shipping {formatCartCents(p.shipping_cents)} · Tax{' '}
                      {formatCartCents(p.tax_cents)} · Fee {formatCartCents(p.fee_cents)} · Card{' '}
                      {formatCartCents(p.stripe_fee_share_cents)} · Payout {formatCartCents(p.transfer_amount_cents)}
                      {p.refunded_cents > 0 && <> · Refunded {formatCartCents(p.refunded_cents)}</>}
                    </p>
                    <p className="mt-1">
                      Transfer {p.transfer_status}
                      {p.ship_by && <> · Ship by {p.revised_ship_by ?? p.ship_by}{p.revised_ship_by && ' (New Date)'}</>}
                      {p.release_after && <> · Release {when(p.release_after)}</>}
                      {p.transferred_at && <> · Sent {when(p.transferred_at)}</>}
                      {p.tracking_number && (
                        <>
                          {' '}
                          · {carrierLabel(p.carrier)} {p.tracking_number}
                        </>
                      )}
                    </p>
                    {p.transfer_attempts > 0 && (
                      <p className="mt-1 text-red-700">
                        {p.transfer_attempts} Failed Payout Attempt{p.transfer_attempts === 1 ? '' : 's'}
                        {p.transfer_error && `: ${p.transfer_error}`}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-4">
                      <SellerFreezeForm listingId={p.listing_id} frozen={!!s?.transfers_frozen_at} />
                      {p.fulfillment_status === 'to_ship' && p.transfer_status !== 'paid' && (
                        <AdminCancelPartForm partId={p.id} />
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}
