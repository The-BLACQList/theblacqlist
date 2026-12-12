import 'server-only'

import { createClient, createServiceClient } from '@/lib/supabase/server'

import { buyerMayAct } from './guestLink'

// Tickets 227/228. Who may press a button on one part of an order: the
// seller who owns the page the part belongs to, or the shopper who owns the
// order. Checked with the signed-in user; the writes then use the service
// role. Not a 'use server' file, so none of this is callable from a browser.
// Guest checkout: a guest order's shopper is the holder of its link token
// (guestLink.ts), passed in by the order page's forms.

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface OwnedPart {
  id: string
  listing_id: string
  ship_by: string | null
  revised_ship_by: string | null
  fulfillment_status: string
  /** Null for a guest who opened the order with its link token. */
  userId: string | null
  order: { id: string; public_ref: string; email: string; profile_id: string | null }
}

export async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

/** Whether the signed-in user owns the (live) page. Checked under RLS. */
export async function ownsListing(listingId: string, userId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id')
    .eq('id', listingId)
    .eq('owner_user_id', userId)
    .is('deleted_at', null)
    .maybeSingle()
  return !!listing
}

/**
 * The part, when the signed-in user owns its page ('seller') or its order
 * ('buyer'). A guest order's shopper passes the link token instead.
 */
export async function ownedPart(partId: string, as: 'seller' | 'buyer', guestToken?: string | null): Promise<OwnedPart | null> {
  if (!UUID.test(partId)) return null
  const userId = await signedInUserId()
  if (!userId && !(as === 'buyer' && guestToken)) return null
  const service = createServiceClient()
  const { data: part } = await service
    .from('seller_orders')
    .select('id, listing_id, ship_by, revised_ship_by, fulfillment_status, orders!inner(id, public_ref, email, profile_id)')
    .eq('id', partId)
    .maybeSingle()
  if (!part) return null
  const order = part.orders as unknown as OwnedPart['order']
  if (as === 'buyer') {
    if (!buyerMayAct(order, userId, guestToken)) return null
  } else if (!userId || !(await ownsListing(part.listing_id, userId))) {
    return null
  }
  return {
    id: part.id,
    listing_id: part.listing_id,
    ship_by: part.ship_by,
    revised_ship_by: part.revised_ship_by,
    fulfillment_status: part.fulfillment_status,
    userId,
    order,
  }
}
