import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { PrintButton } from '@/components/marketplace/orders/PrintButton'

// =============================================================================
// Packing slip (ticket 227)
// =============================================================================
// One part of a Shop order, printable, with no prices: the slip goes in the
// box. A bare page on purpose (outside the dashboard frame) so the printout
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
  const a = (to?.shipping_address ?? {}) as Record<string, string | null>
  const lines = [a.line1, a.line2, [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(
    (l): l is string => !!l
  )
  const placed = order.paid_at
    ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' }).format(
        new Date(order.paid_at)
      )
    : ''

  return (
    <main className="mx-auto max-w-2xl bg-white p-8 text-brand-black print:p-0" data-testid="packing-slip">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal">Packing Slip</p>
          <h1 className="font-headline text-2xl">{listing.name}</h1>
          <p className="font-body text-sm text-charcoal">Sold on The BLACQList</p>
        </div>
        <PrintButton />
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4 font-body text-sm">
        <div>
          <dt className="font-subhead text-xs font-semibold text-charcoal">Order</dt>
          <dd className="font-semibold">{order.public_ref}</dd>
        </div>
        <div>
          <dt className="font-subhead text-xs font-semibold text-charcoal">Placed</dt>
          <dd>{placed}</dd>
        </div>
        {part.ship_by && (
          <div>
            <dt className="font-subhead text-xs font-semibold text-charcoal">Ship By</dt>
            <dd>{formatShipBy(part.revised_ship_by ?? part.ship_by)}</dd>
          </div>
        )}
        {to && (
          <div>
            <dt className="font-subhead text-xs font-semibold text-charcoal">Ship To</dt>
            <dd>
              <p>{to.shipping_name}</p>
              {lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </dd>
          </div>
        )}
      </dl>

      <table className="mt-8 w-full border-collapse font-body text-sm">
        <thead>
          <tr className="border-b border-charcoal/30 text-left">
            <th className="py-2 font-subhead text-xs font-semibold text-charcoal">Item</th>
            <th className="py-2 text-right font-subhead text-xs font-semibold text-charcoal">Qty</th>
          </tr>
        </thead>
        <tbody>
          {(items ?? []).map((i) => (
            <tr key={i.id} className="border-b border-charcoal/10">
              <td className="py-2">
                {i.title}
                {i.variant_label && <span className="text-charcoal"> · {i.variant_label}</span>}
                {i.product_kind === 'digital' && <span className="text-charcoal"> · Digital</span>}
              </td>
              <td className="py-2 text-right">{i.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-8 font-body text-sm text-charcoal">
        Thank you for shopping with {listing.name}. Questions about this order? Reply to your order email.
      </p>
    </main>
  )
}
