// GET /api/marketplace/keep-shopping (ticket 404): the signed-in shopper's
// Keep Shopping row on the Shop home, their saved and ordered items newest
// first. The home page is cached for everyone, so the row is read here, in the
// browser, once a session is present.
//   200 { signedIn, items }. 404 while the Shop is closed.

import { NextResponse } from 'next/server'

import { isFeatureEnabled } from '@/lib/env'
import { loadKeepShopping } from '@/lib/marketplace/keepShoppingServer'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store' }

export async function GET(): Promise<NextResponse> {
  if (!isFeatureEnabled('marketplaceOpen')) {
    return NextResponse.json({ error: 'Not found.', code: 'NOT_FOUND' }, { status: 404, headers: noStore })
  }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ signedIn: false, items: [] }, { headers: noStore })
  try {
    return NextResponse.json({ signedIn: true, items: await loadKeepShopping(supabase, user.id) }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'Couldn’t read Keep Shopping.', code: 'SERVER_ERROR' }, { status: 500, headers: noStore })
  }
}
