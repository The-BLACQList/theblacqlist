import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ShoppingBag } from 'lucide-react'

import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { orderPath } from '@/lib/marketplace/orders/constants'
import { isShopSelling } from '@/lib/marketplace/purchasable'
import { createClient } from '@/lib/supabase/server'
import { EmptyState } from '@/components/ui/empty-state'
import { MyOrdersView } from '@/components/signed-in/member/ShopperViews'
import { isFeatureEnabled } from '@/lib/env'

// Ticket 228. The shopper's Shop orders, newest first, each linking to its
// order page (downloads, tracking, refunds, Ask for Help). Read with the
// shopper's own client: RLS shows an order to its buyer and no one else.
// Unpaid checkouts (pending) stay off the list.

export const metadata: Metadata = { title: 'My Orders', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

const STATUS: Record<string, string> = {
  paid: 'Paid',
  partially_refunded: 'Part Refunded',
  refunded: 'Refunded',
  canceled: 'Canceled',
}

interface OrderListRow {
  id: string
  public_ref: string
  status: string
  total_cents: number
  paid_at: string | null
  created_at: string
  seller_orders: { fulfillment_status: string; listings: { name: string } | null }[]
  order_cases: { status: string }[]
}

export default async function MyOrdersPage() {
  if (!isShopSelling()) notFound()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in?next=/account/orders')

  const { data, error } = await supabase
    .from('orders')
    .select(
      'id, public_ref, status, total_cents, paid_at, created_at, seller_orders(fulfillment_status, listings(name)), order_cases(status)'
    )
    .eq('profile_id', user.id)
    .neq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(100)
  const orders = (data ?? []) as unknown as OrderListRow[]

  // Ticket 431: the new look. Off the flag, the page below is unchanged.
  if (isFeatureEnabled('signedInRefresh')) return <MyOrdersView orders={orders} failed={Boolean(error)} />

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-2 font-headline text-3xl text-brand-black">My Orders</h1>
      <p className="mb-6 font-body text-sm text-charcoal">
        What you bought in the Shop. Open an order for tracking, downloads, refunds, or to ask for help.
      </p>

      {error ? (
        <p role="alert" className="font-body text-sm text-red-700">
          Your orders didn&apos;t load. Refresh to try again.
        </p>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          heading="No Orders Yet"
          body="When you buy something in the Shop, it shows here."
          action={{ label: 'Visit the Shop', href: '/marketplace' }}
        />
      ) : (
        <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-white" data-testid="my-orders">
          {orders.map((o) => {
            const shops = [...new Set(o.seller_orders.map((p) => p.listings?.name).filter(Boolean))]
            const openCase = o.order_cases.some((c) => c.status === 'open' || c.status === 'seller_responded')
            const allShipped =
              o.seller_orders.length > 0 &&
              o.seller_orders.every((p) => p.fulfillment_status !== 'to_ship')
            return (
              <li key={o.id}>
                <Link
                  href={orderPath(o.public_ref)}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-off-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60"
                >
                  <div className="min-w-0">
                    <p className="font-subhead text-sm font-bold text-brand-black">{o.public_ref}</p>
                    <p className="truncate font-body text-sm text-charcoal">{shops.join(', ') || 'Shop Order'}</p>
                    <p className="font-body text-xs text-charcoal-soft">
                      {formatShipBy(easternDate(new Date(o.paid_at ?? o.created_at)))}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-subhead text-sm font-semibold text-brand-black">
                      {formatCartCents(o.total_cents)}
                    </span>
                    <span className="font-body text-xs text-charcoal">
                      {openCase
                        ? 'Request Open'
                        : o.status === 'paid'
                          ? allShipped
                            ? 'Sent'
                            : 'Preparing'
                          : (STATUS[o.status] ?? o.status)}
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
