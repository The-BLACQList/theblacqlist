import type { Metadata } from 'next'
import { AdminEmpty } from '@/components/admin/AdminKit'
import { TAG_SHAPE } from '@/components/admin/adminClasses'
import {
  MK_BAD,
  MK_BODY,
  MK_CARD,
  MK_CARD_TITLE,
  MK_INNER_TITLE,
  MK_INSET,
  MK_META,
} from '@/components/admin/marketplace/look'
import { OrderSearch } from '@/components/admin/marketplace/OrderSearch'
import { AdminCancelPartForm, OrderHoldForm, SellerFreezeForm } from '@/components/admin/ShopOrderActions'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, statusWord } from '@/components/signed-in/kit/StatusPill'
import { requireAdmin } from '@/lib/admin/guard'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { TRANSFER_ALERT_AFTER, carrierLabel, payoutLabel } from '@/lib/marketplace/fulfilment'
import { PROBLEMS_TO_FREEZE } from '@/lib/marketplace/orders/fulfilmentJob'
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

/** A tag on the grey inset needs the white ground to show. */
const WHITE_TAG = 'bg-white!'

/** "tax_mismatch" is stored as a code; what an admin typed stays as typed (rule 35). */
const reasonWords = (reason: string) =>
  /^[a-z0-9]+(_[a-z0-9]+)+$/.test(reason) ? statusWord(reason) : reason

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

/** A calendar date, "Dec 3": it has no time, so no time zone either. */
function day(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  })
}

/** What this part is worth, one number to a line. */
function money(p: Part, held: { held_cents: number; status: string } | undefined): [string, number][] {
  return [
    ['Items', p.items_cents],
    ['Shipping', p.shipping_cents],
    ['Tax', p.tax_cents],
    ['Our Fee', p.fee_cents],
    ['Card Fee', p.stripe_fee_share_cents],
    ['Payout', p.transfer_amount_cents],
    ...(held
      ? [[held.status === 'held' ? 'Held Back' : 'Held Back, Released', held.held_cents] as [string, number]]
      : []),
    ...(p.refunded_cents > 0 ? [['Refunded', p.refunded_cents] as [string, number]] : []),
  ]
}

/** Where the money and the parcel are, in words (rule 35). */
function facts(p: Part): string[] {
  const shipBy = p.revised_ship_by ?? p.ship_by
  return [
    `Transfer ${statusWord(p.transfer_status)}`,
    shipBy ? `${p.revised_ship_by ? 'New Ship Date' : 'Ship by'} ${day(shipBy)}` : '',
    p.release_after ? `Release ${when(p.release_after)}` : '',
    p.transferred_at ? `Sent ${when(p.transferred_at)}` : '',
    p.tracking_number ? `${carrierLabel(p.carrier)} ${p.tracking_number}` : '',
  ].filter(Boolean)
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
  const partIds = orders.flatMap((o) => o.seller_orders.map((p) => p.id))
  const [{ data: statusRows }, { data: newRows }, { data: problemRows }, { data: heldRows }] = listingIds.length
    ? await Promise.all([
        service.from('seller_status').select('listing_id, transfers_frozen_at, late_count').in('listing_id', listingIds),
        service.rpc('sellers_new', { p_listing_ids: listingIds }),
        service.rpc('seller_open_problems', { p_listing_ids: listingIds }),
        service.from('seller_holdbacks').select('seller_order_id, held_cents, status').in('seller_order_id', partIds),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }]
  const newSellers = new Set((newRows ?? []).map((s) => s.listing_id))
  // Two or more cases or card disputes open at once stop a seller's payouts.
  const autoFrozen = new Set(
    (problemRows ?? []).filter((o) => o.open_count >= PROBLEMS_TO_FREEZE).map((o) => o.listing_id)
  )
  const heldBack = new Map((heldRows ?? []).map((h) => [h.seller_order_id, h]))
  const sellerStatus = new Map((statusRows ?? []).map((s) => [s.listing_id, s]))
  const now = new Date()

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Shop Orders"
        sub={`Paid orders, each seller’s part, and their payouts. Payouts that fail ${TRANSFER_ALERT_AFTER} times email the admins.`}
        back={{ href: '/admin/marketplace', label: 'Marketplace' }}
      />

      <OrderSearch
        q={rawQ ?? ''}
        clearHref="/admin/marketplace/orders"
      />

      {orders.length === 0 && (
        <AdminEmpty
          title={q ? 'No Order Found' : 'No Shop Orders Yet'}
          body={
            q
              ? 'Check the reference in the shopper’s email. It starts with BQ.'
              : 'Paid Shop orders show here.'
          }
        />
      )}

      <ul className="space-y-4">
        {orders.map((o) => (
          <li
            key={o.id}
            className={`border bg-white p-5 ${MK_CARD}`}
            data-testid="admin-order"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  className={MK_CARD_TITLE}
                >
                  {o.public_ref}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusPill
                    status={o.status}
                    label={STATUS_LABELS[o.status] ?? statusWord(o.status)}
                    kind={o.status === 'disputed' ? 'waiting' : undefined}
                  />
                  {o.needs_review && <StatusPill status="held" label="Payouts Held" />}
                  <span className={TAG_SHAPE}>{formatCartCents(o.total_cents)} Total</span>
                </div>
                <p
                  className={`mt-2 [overflow-wrap:anywhere] ${MK_META}`}
                >
                  {!o.paid_at ? 'Not Paid' : `Paid ${when(o.paid_at)}`} · {o.email}
                </p>
                {o.needs_review && (o.review_reason) && (
                  <p
                    className={`mt-1 font-body font-normal ${MK_BODY}`}
                  >
                    {`Why It’s Held: ${reasonWords(o.review_reason!)}`}
                  </p>
                )}
              </div>
              <div className="w-full">
                <Disclosure label="Order Options" item={o.public_ref}>
                  <OrderHoldForm orderId={o.id} held={o.needs_review} item={o.public_ref} />
                </Disclosure>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {o.seller_orders.map((p) => {
                const s = sellerStatus.get(p.listing_id)
                const shop = p.listings?.name ?? 'Seller'
                const canCancel = p.fulfillment_status === 'to_ship' && p.transfer_status !== 'paid'
                const item = `${shop}, ${o.public_ref}`
                return (
                  <li
                    key={p.id}
                    className={`font-body ${MK_INSET}`}
                    data-testid="admin-order-part"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <h3
                        className={`font-subhead ${MK_INNER_TITLE}`}
                      >
                        {shop}
                      </h3>
                      <p className="font-semibold text-ink">
                        {payoutLabel(p, now)}
                      </p>
                    </div>
                    <>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusPill
                          status={p.fulfillment_status}
                          label={
                            FULFILMENT_LABELS[p.fulfillment_status] ??
                            statusWord(p.fulfillment_status)
                          }
                          kind={p.fulfillment_status === 'to_ship' ? 'waiting' : undefined}
                        />
                        {s?.transfers_frozen_at && (
                          <StatusPill status="held" label="Seller Frozen" />
                        )}
                        {autoFrozen.has(p.listing_id) && (
                          <StatusPill status="held" label="Payouts Stopped: 2 or More Open Cases" />
                        )}
                        {newSellers.has(p.listing_id) && (
                          <span className={`${TAG_SHAPE} ${WHITE_TAG}`}>New Seller</span>
                        )}
                        {(s?.late_count ?? 0) > 0 && (
                          <span className={`${TAG_SHAPE} ${WHITE_TAG}`}>
                            {s?.late_count === 1 ? 'Late Once' : `Late ${s?.late_count} Times`}
                          </span>
                        )}
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                        {money(p, heldBack.get(p.id)).map(([label, cents]) => (
                          <div key={label}>
                            <dt className={MK_META}>{label}</dt>
                            <dd className="font-semibold tabular-nums">
                              {formatCartCents(cents)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <p className={`mt-3 [overflow-wrap:anywhere] ${MK_META}`}>
                        {facts(p).join(' · ')}
                      </p>
                    </>
                    {p.transfer_attempts > 0 && (
                      <p className={`mt-1 ${MK_BAD}`}>
                        {p.transfer_attempts} Failed Payout Attempt
                        {p.transfer_attempts === 1 ? '' : 's'}
                        {p.transfer_error && `: ${p.transfer_error}`}
                      </p>
                    )}
                    <div className="mt-2">
                      <Disclosure label="Seller Options" item={item}>
                        <SellerFreezeForm
                          listingId={p.listing_id}
                          frozen={!!s?.transfers_frozen_at}
                          item={item}
                        />
                        {canCancel && <AdminCancelPartForm partId={p.id} item={item} />}
                      </Disclosure>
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
