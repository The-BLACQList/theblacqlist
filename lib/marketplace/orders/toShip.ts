import 'server-only'

import { createServiceClient } from '@/lib/supabase/server'
import { PAID_ORDER_STATUSES } from '@/lib/marketplace/sellerShopHome'

// Shop round 2, track 2a: the To Ship badge on Orders in the menu and the
// "Ship Orders" line on Home. The order status sits on orders, which a
// seller can't read under RLS, so the count uses the service client. Always
// scoped to listing ids the owner's own client returned.

/** Paid orders waiting to ship on these pages. 0 on a failed read: a badge is a nicety. */
export async function countOrdersToShip(listingIds: string[]): Promise<number> {
  if (listingIds.length === 0) return 0
  const { count, error } = await createServiceClient()
    .from('seller_orders')
    .select('id, orders!inner(status)', { count: 'exact', head: true })
    .in('listing_id', listingIds)
    .eq('fulfillment_status', 'to_ship')
    .in('orders.status', [...PAID_ORDER_STATUSES])
  return error ? 0 : (count ?? 0)
}
