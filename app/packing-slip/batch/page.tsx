import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'

import { formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { PAID_ORDER_STATUSES, shipToLines } from '@/lib/marketplace/orders/sellerOrderView'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { PackingSlip, slipDate, type SlipItem } from '@/components/marketplace/orders/PackingSlip'
import { PrintButton } from '@/components/marketplace/orders/PrintButton'

// =============================================================================
// Packing slips for every To Ship order on one page (Shop round 2, 2d)
// =============================================================================
// One slip per printed sheet, soonest ship-by first. The same owner check and
// reads as /packing-slip/[id]: the parts through the service role, the items
// and the ship-to on the session client under RLS.
// =============================================================================

export const metadata: Metadata = { title: 'Packing Slips', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** The orders page lists up to 100 To Ship orders; print the same set. */
const BATCH_MAX = 100

interface Props {
  searchParams: Promise<{ listing?: string }>
}

interface PartRow {
  id: string
  ship_by: string | null
  revised_ship_by: string | null
  orders: { public_ref: string; paid_at: string | null }
}

export default async function PackingSlipBatchPage({ searchParams }: Props) {
  const { listing: listingId } = await searchParams
  if (!listingId || !UUID.test(listingId) || !sellingOpen()) notFound()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/packing-slip/batch?listing=${listingId}`)}`)

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name')
    .eq('id', listingId)
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()

  const service = createServiceClient()
  const { data: partRows } = await service
    .from('seller_orders')
    .select('id, ship_by, revised_ship_by, orders!inner(public_ref, paid_at, status)')
    .eq('listing_id', listing.id)
    .eq('fulfillment_status', 'to_ship')
    .in('orders.status', [...PAID_ORDER_STATUSES])
    .order('ship_by', { ascending: true })
    .limit(BATCH_MAX)
  const parts = (partRows ?? []) as unknown as PartRow[]

  const ids = parts.map((p) => p.id)
  const [{ data: itemRows }, shipTos] = await Promise.all([
    ids.length
      ? supabase
          .from('order_items')
          .select('id, seller_order_id, title, variant_label, quantity, product_kind')
          .in('seller_order_id', ids)
      : Promise.resolve({ data: [] }),
    Promise.all(ids.map((id) => supabase.rpc('seller_order_ship_to', { p_seller_order_id: id }))),
  ])
  const items = (itemRows ?? []) as (SlipItem & { seller_order_id: string })[]

  return (
    <div className="mx-auto max-w-2xl bg-white p-5 text-brand-black sm:p-8 print:p-0" data-testid="packing-slips">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden" data-testid="slip-toolbar">
        <Link
          href={`/dashboard/orders?listing=${listing.id}`}
          className="inline-flex min-h-[44px] items-center gap-1 font-subhead text-sm font-semibold text-brand-black hover:text-amber-gold"
          data-testid="slip-back"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Back to Orders
        </Link>
        <p className="font-body text-sm text-charcoal" data-testid="packing-slips-count">
          {parts.length === 1 ? '1 Packing Slip' : `${parts.length} Packing Slips`}, One per Sheet
        </p>
        {parts.length > 0 && <PrintButton />}
      </div>
      {parts.length === 0 && (
        <p className="font-body text-sm text-charcoal">Nothing to Ship Right Now. New orders show on Shop Orders.</p>
      )}
      {parts.map((p, i) => {
        const to = shipTos[i]?.data?.[0]
        return (
          <div
            key={p.id}
            className="border-b border-charcoal/10 pb-10 mb-10 last:mb-0 last:border-0 print:mb-0 print:border-0 print:pb-0 print:break-after-page print:last:break-after-auto"
          >
            <PackingSlip
              shopName={listing.name}
              publicRef={p.orders.public_ref}
              placed={slipDate(p.orders.paid_at)}
              shipBy={p.ship_by ? formatShipBy(p.revised_ship_by ?? p.ship_by) : null}
              shipTo={to ? { name: to.shipping_name, lines: shipToLines(to.shipping_address) } : null}
              items={items.filter((it) => it.seller_order_id === p.id)}
            />
          </div>
        )
      })}
    </div>
  )
}
