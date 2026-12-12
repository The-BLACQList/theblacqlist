// POST /api/marketplace/stores/near { zip } (ticket 214): "Stores Near {zip}"
// for the My Stores sheet. A POST so the ZIP stays out of URLs and request
// logs; it is used for the lookup and never stored. Answers
// { data: { known, stores } }. Signed in or out; 404 while the Shop is closed.

import { NextResponse } from 'next/server'

import { openMyStoresRequest, readBody, storesJson } from '@/lib/marketplace/myStores/api'
import { storesNearZip } from '@/lib/marketplace/myStores/server'
import { NEAR_RATE_LIMIT } from '@/lib/marketplace/myStores/shared'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openMyStoresRequest(req.headers, 'stores_near', NEAR_RATE_LIMIT)
  if (ctx instanceof NextResponse) return ctx
  const { zip } = await readBody(req)
  const result = await storesNearZip(ctx.supabase, typeof zip === 'string' ? zip : '')
  if (!result.ok) return storesJson(400, result.error, 'INVALID')
  return NextResponse.json({ data: { known: result.known, stores: result.stores } })
}
