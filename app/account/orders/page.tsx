import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { isShopSelling } from '@/lib/marketplace/purchasable'
import { createClient } from '@/lib/supabase/server'
import { MyOrdersView } from '@/components/signed-in/member/ShopperViews'

// Ticket 228. The shopper's Shop orders, newest first, each linking to its
// order page (downloads, tracking, refunds, Ask for Help). Read with the
// shopper's own client: RLS shows an order to its buyer and no one else.
// Unpaid checkouts (pending) stay off the list.

export const metadata: Metadata = { title: 'My Orders', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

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

  return <MyOrdersView orders={orders} failed={Boolean(error)} />
}
