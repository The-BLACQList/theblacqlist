import { NextRequest, NextResponse } from 'next/server'

import { sellerListing } from '@/lib/marketplace/sellerAccess'
import { onboardingLink } from '@/lib/marketplace/sellerStripe'
import { startPayoutsAllowed } from '@/lib/stripe/connect'
import { createServiceClient } from '@/lib/supabase/server'

// Ticket 224: an Account Link works once and expires in minutes. Stripe sends
// the seller here when theirs has; make a fresh one and send them back.

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const listingId = request.nextUrl.searchParams.get('listing') ?? ''
  const sell = new URL(`/dashboard/sell?listing=${encodeURIComponent(listingId)}`, request.nextUrl.origin)
  const access = await sellerListing(listingId)
  if (!access.ok || !startPayoutsAllowed()) return NextResponse.redirect(sell)

  const { data: row } = await createServiceClient()
    .from('seller_accounts')
    .select('stripe_account_id, deauthorized_at')
    .eq('listing_id', access.listing.id)
    .maybeSingle()
  if (!row?.stripe_account_id || row.deauthorized_at) return NextResponse.redirect(sell)
  try {
    return NextResponse.redirect(await onboardingLink(row.stripe_account_id, access.listing.id))
  } catch (err) {
    console.error('[sell] refresh link failed:', err instanceof Error ? err.message : err)
    return NextResponse.redirect(sell)
  }
}
