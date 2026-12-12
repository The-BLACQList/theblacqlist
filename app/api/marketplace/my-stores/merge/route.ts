// POST /api/marketplace/my-stores/merge { ids } (ticket 214): after sign-in,
// the stores picked on this device join the account's. Nothing is removed.
// Answers { data: { stores } }; the browser then clears its copy. Signed in
// only; 404 while the Shop is closed.

import { NextResponse } from 'next/server'

import { failed, openMyStoresRequest, readBody, signInRequired } from '@/lib/marketplace/myStores/api'
import { mergeMyStores } from '@/lib/marketplace/myStores/server'
import { MY_STORES_RATE_LIMIT } from '@/lib/marketplace/myStores/shared'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openMyStoresRequest(req.headers, 'my_stores', MY_STORES_RATE_LIMIT)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return signInRequired()
  const { ids } = await readBody(req)
  try {
    return NextResponse.json({ data: { stores: await mergeMyStores(ctx.supabase, ctx.userId, ids) } })
  } catch {
    return failed()
  }
}
