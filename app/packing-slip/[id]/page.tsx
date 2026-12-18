import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'

import { formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { PackingSlip, slipDate } from '@/components/marketplace/orders/PackingSlip'
import { PrintButton } from '@/components/marketplace/orders/PrintButton'
import { shipToLines } from '@/lib/marketplace/orders/sellerOrderView'

// =============================================================================
// Packing slip (ticket 227)
// =============================================================================
// One part of a Shop order, printable, with no prices: the slip goes in the
// box (the slip itself is PackingSlip.tsx, shared with /packing-slip/batch).
// A bare page on purpose (outside the dashboard frame) so the printout
// carries only the slip. The seller must own the page the part belongs to.
// =============================================================================

export const metadata: Metadata = { title: 'Packing Slip', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Props {
  params: Promise<{ id: string }>
}

export default async function PackingSlipPage({ params }: Props) {
  const { id } = await params
  if (!UUID.test(id) || !sellingOpen()) notFound()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/sign-in?next=/packing-slip/${id}`)

  const service = createServiceClient()
  const { data: part } = await service
    .from('seller_orders')
    .select('id, listing_id, ship_by, revised_ship_by, orders!inner(public_ref, paid_at)')
    .eq('id', id)
    .maybeSingle()
  if (!part) notFound()
  // The owner check runs on the session client, under RLS.
  const { data: listing } = await supabase
    .from('listings')
    .select('id, name')
    .eq('id', part.listing_id)
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()

  const order = part.orders as unknown as { public_ref: string; paid_at: string | null }
  const [{ data: items }, { data: shipTo }] = await Promise.all([
    supabase
      .from('order_items')
      .select('id, title, variant_label, quantity, product_kind')
      .eq('seller_order_id', part.id),
    supabase.rpc('seller_order_ship_to', { p_seller_order_id: part.id }),
  ])
  const to = shipTo?.[0]

  return (
    <div className="mx-auto max-w-2xl bg-white p-5 text-brand-black sm:p-8 print:p-0" data-testid="packing-slip">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden" data-testid="slip-toolbar">
        <Link
          href={`/dashboard/orders/${part.id}`}
          className="inline-flex min-h-[44px] items-center gap-1 font-subhead text-sm font-semibold text-brand-black hover:text-amber-gold"
          data-testid="slip-back"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Back to Order
        </Link>
        <PrintButton />
      </div>
      <PackingSlip
        shopName={listing.name}
        publicRef={order.public_ref}
        placed={slipDate(order.paid_at)}
        shipBy={part.ship_by ? formatShipBy(part.revised_ship_by ?? part.ship_by) : null}
        shipTo={to ? { name: to.shipping_name, lines: shipToLines(to.shipping_address) } : null}
        items={items ?? []}
      />
    </div>
  )
}
