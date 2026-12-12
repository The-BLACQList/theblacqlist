// POST /api/marketplace/stores/lookup { ids } (ticket 214): names and
// addresses for store ids the browser holds (signed-out picks), so the chip
// and the sheet can show them. Ids that can't be picked are left out.
// Answers { data: { stores } }. 404 while the Shop is closed.

import { NextResponse } from 'next/server'

import { openMyStoresRequest, readBody } from '@/lib/marketplace/myStores/api'
import { pickableStores } from '@/lib/marketplace/myStores/server'
import { MY_STORES_RATE_LIMIT } from '@/lib/marketplace/myStores/shared'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openMyStoresRequest(req.headers, 'my_stores', MY_STORES_RATE_LIMIT)
  if (ctx instanceof NextResponse) return ctx
  const { ids } = await readBody(req)
  return NextResponse.json({ data: { stores: await pickableStores(ctx.supabase, ids) } })
}
