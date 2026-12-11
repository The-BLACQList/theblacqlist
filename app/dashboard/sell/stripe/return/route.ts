import { NextRequest, NextResponse } from 'next/server'

import { sellerListing } from '@/lib/marketplace/sellerAccess'
import { syncFromStripe } from '@/lib/marketplace/sellerStripe'
import { createServiceClient } from '@/lib/supabase/server'

// Ticket 224: Stripe sends the seller here after the Account Link. Coming
// back doesn't mean they finished, so read the account from Stripe now (the
// webhook does the same, later) and go back to /dashboard/sell.

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const listingId = request.nextUrl.searchParams.get('listing') ?? ''
  const back = new URL(`/dashboard/sell?listing=${encodeURIComponent(listingId)}&stripe=back`, request.nextUrl.origin)
  const access = await sellerListing(listingId)
  if (!access.ok) return NextResponse.redirect(new URL('/dashboard/sell', request.nextUrl.origin))

  const service = createServiceClient()
  const { data: row } = await service
    .from('seller_accounts')
    .select('stripe_account_id')
    .eq('listing_id', access.listing.id)
    .maybeSingle()
  if (row?.stripe_account_id) {
    try {
      await syncFromStripe(service, row.stripe_account_id)
    } catch (err) {
      // The webhook catches up; the page still loads.
      console.error('[sell] return sync failed:', err instanceof Error ? err.message : err)
    }
  }
  return NextResponse.redirect(back)
}
