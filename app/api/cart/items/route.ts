// /api/cart/items (ticket 225). Used by Add to Cart (217, 218, 219) and the
// /cart page. 404 while the Shop is not selling; 'cart' rate limit.
//
//   POST   { variantId, quantity, current?, lineCount? }  add to a line.
//          Checks the variant can be bought and caps at stock and 20.
//          Signed in it writes the line and answers { quantity, lowered, count }.
//          Signed out nothing is written: the answer's quantity is what the
//          browser's cart should now hold (`current` is what it holds now).
//   PATCH  { variantId, quantity?, savedForLater? }  signed in. { view }
//   DELETE { variantId }                              signed in. { view }

import { NextResponse } from 'next/server'

import {
  addSchema,
  cartJson,
  deleteSchema,
  invalid,
  openCartRequest,
  patchSchema,
  readJson,
  signInRequired,
} from '@/lib/marketplace/cart/api'
import { addItem, removeItem, updateItem } from '@/lib/marketplace/cart/getCart'

export const dynamic = 'force-dynamic'

const REFUSED: Record<string, [string, string]> = {
  sold_out: ['This item is sold out.', 'SOLD_OUT'],
  unavailable: ['This item is not available.', 'UNAVAILABLE'],
  line_cap: ['Your cart is full. Remove an item to add this one.', 'CART_FULL'],
}

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  const parsed = addSchema.safeParse(await readJson(req))
  if (!parsed.success) return invalid(parsed.error)

  const result = await addItem({ supabase: ctx.supabase, userId: ctx.userId, ...parsed.data })
  if (!result.ok) {
    const [message, code] = REFUSED[result.reason]!
    return cartJson(409, message, code)
  }
  return NextResponse.json({
    data: { quantity: result.quantity, lowered: result.lowered, count: result.count ?? null },
  })
}

export async function PATCH(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return signInRequired()
  const parsed = patchSchema.safeParse(await readJson(req))
  if (!parsed.success) return invalid(parsed.error)
  const view = await updateItem({ supabase: ctx.supabase, userId: ctx.userId, ...parsed.data })
  return NextResponse.json({ data: { view } })
}

export async function DELETE(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.userId) return signInRequired()
  const parsed = deleteSchema.safeParse(await readJson(req))
  if (!parsed.success) return invalid(parsed.error)
  const view = await removeItem(ctx.supabase, ctx.userId, parsed.data.variantId)
  return NextResponse.json({ data: { view } })
}
