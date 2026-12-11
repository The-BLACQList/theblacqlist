// POST /api/cart/merge { lines } (ticket 225): the signed-out cart joins the
// signed-in one after sign-in. For a variant in both, the larger quantity
// wins; nothing goes above stock or 20. Answers { view }. The browser then
// clears its copy. Signed in only; 404 while the Shop is not selling.

import { NextResponse } from 'next/server'

import { invalid, linesSchema, openCartRequest, readJson, signInRequired } from '@/lib/marketplace/cart/api'
import { mergeIntoUserCart } from '@/lib/marketplace/cart/getCart'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return signInRequired()
  const parsed = linesSchema.safeParse(await readJson(req))
  if (!parsed.success) return invalid(parsed.error)
  const view = await mergeIntoUserCart(ctx.supabase, ctx.userId, parsed.data.lines)
  return NextResponse.json({ data: { view } })
}
