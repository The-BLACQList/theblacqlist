import { randomUUID } from 'node:crypto'

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { requireOwner } from '@/lib/dashboard/guard'
import { refundLeft, shipToLines } from '@/lib/marketplace/orders/sellerOrderView'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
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
  const [
    { data: itemRows },
    { data: shipToRows },
    { data: caseRows },
    { data: disputeRows },
    { data: owedRows },
    { data: held },
    { data: thread },
  ] = await Promise.all([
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
      service
        .from('seller_holdbacks')
        .select('held_cents, recovered_cents, status')
        .eq('seller_order_id', part.id)
        .maybeSingle(),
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
  const toShip = part.fulfillment_status === 'to_ship'
  const left = refundLeft(part)
  const listHref = `/dashboard/orders?${new URLSearchParams({ listing: part.listing_id, tab: toShip ? 'to_ship' : 'shipped' })}`

  // Ticket 430: the same order in the Signed-In Refresh look.
  return (
    <OrderDetailView
      part={{ ...part, held_cents: held?.held_cents }}
      held={held ?? null}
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
