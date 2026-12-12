// /api/marketplace/my-stores (ticket 214).
//   GET            -> { data: { signedIn, stores } }. Signed out, stores is []
//                     (the browser keeps its own picks).
//   PUT { ids }    -> the signed-in shopper's stores become exactly `ids`.
//                     Answers { data: { stores } }. 401 signed out.
// 404 while the Shop is closed.

import { NextResponse } from 'next/server'

import { failed, openMyStoresRequest, readBody, signInRequired } from '@/lib/marketplace/myStores/api'
import { getMyStores, replaceMyStores } from '@/lib/marketplace/myStores/server'
import { MY_STORES_RATE_LIMIT } from '@/lib/marketplace/myStores/shared'

export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<NextResponse> {
  const ctx = await openMyStoresRequest(req.headers, 'my_stores', MY_STORES_RATE_LIMIT)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return NextResponse.json({ data: { signedIn: false, stores: [] } })
  try {
    return NextResponse.json({ data: { signedIn: true, stores: await getMyStores(ctx.supabase, ctx.userId) } })
  } catch {
    return failed()
  }
}

export async function PUT(req: Request): Promise<NextResponse> {
  const ctx = await openMyStoresRequest(req.headers, 'my_stores', MY_STORES_RATE_LIMIT)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return signInRequired()
  const { ids } = await readBody(req)
  try {
    return NextResponse.json({ data: { stores: await replaceMyStores(ctx.supabase, ctx.userId, ids) } })
  } catch {
    return failed()
  }
}
