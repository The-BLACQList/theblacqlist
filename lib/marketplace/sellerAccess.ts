// Ticket 224: who may set up selling for a page. The page must be the
// signed-in owner's own (not deleted), and on Growth or up, because only
// those plans sell in the Shop (ticket 105). Every onboarding action and the
// /dashboard/sell page go through sellerListing(), so nobody can start
// payouts or sign the agreement for someone else's page.

import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { isFeatureEnabled } from '@/lib/env'
import { draftTermsBlockSelling } from '@/lib/marketplace/purchasable'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { createClient } from '@/lib/supabase/server'

export interface SellerListing {
  id: string
  name: string
  slug: string
  tier: string | null
}

export type SellerAccess =
  | { ok: true; listing: SellerListing; userId: string; email: string | null }
  | { ok: false; error: string; upgrade?: true }

export const NOT_YOUR_PAGE = 'Page not found or you do not have permission.'
export const UPGRADE_TO_SELL = 'Selling in the Shop Starts on Growth. Upgrade This Page to Start.'

/** The decision on its own, for the tests. */
export function decideSellerAccess(listing: { tier: string | null } | null): { ok: true } | { ok: false; error: string; upgrade?: true } {
  if (!listing) return { ok: false, error: NOT_YOUR_PAGE }
  if (!sellsPublicly(listing.tier)) return { ok: false, error: UPGRADE_TO_SELL, upgrade: true }
  return { ok: true }
}

/**
 * The Shop and the cart both have to be on before anything here runs, and in
 * production the Seller Agreement has to be final (draftTermsBlockSelling).
 */
export function sellingOpen(): boolean {
  return isFeatureEnabled('marketplaceOpen') && isFeatureEnabled('cart') && !draftTermsBlockSelling()
}

export async function sellerListing(listingId: string): Promise<SellerAccess> {
  if (!sellingOpen()) return { ok: false, error: SHOP_CLOSED_MESSAGE }
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return { ok: false, error: NOT_YOUR_PAGE }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }
  // The session client: RLS and the owner check both have to pass.
  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, slug, tier')
    .eq('id', listingId)
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()
  const decision = decideSellerAccess(listing)
  if (!decision.ok) return decision
  return { ok: true, listing: listing!, userId: user.id, email: user.email ?? null }
}
