// GET /api/cart (ticket 225): the signed-in cart, normalized.
// { data: { view } }. Signed out, 401: the browser prices its own cart
// through POST /api/cart/quote. 404 while the Shop is not selling.

import { NextResponse } from 'next/server'

import { openCartRequest, signInRequired } from '@/lib/marketplace/cart/api'
import { getCartForUser } from '@/lib/marketplace/cart/getCart'

export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return signInRequired()
  const view = await getCartForUser(ctx.supabase, ctx.userId)
  return NextResponse.json({ data: { view } }, { headers: { 'Cache-Control': 'no-store' } })
}
