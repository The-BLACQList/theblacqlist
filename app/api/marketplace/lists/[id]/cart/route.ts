// GET /api/marketplace/lists/[id]/cart (ticket 219): Add List to Cart.
// Answers { data: { variantIds, notAvailable } }: one variant per line whose
// chosen item is a seller item that can be bought now. A chosen item that
// can't is counted and skipped, never added. The browser then adds each
// variant through POST /api/cart/items, the same as everywhere else, so the
// cart's own checks (stock, holds, limits) still apply.

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { badRequest, fromError, openSavedListsRequest } from '@/lib/marketplace/savedLists/api'
import { savedListCart } from '@/lib/marketplace/savedLists/server'
import { trackListUse } from '@/lib/analytics/habits'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  const id = z.string().uuid().safeParse((await params).id)
  if (!id.success) return badRequest()
  try {
    const data = await savedListCart(ctx.supabase, ctx.userId, id.data)
    trackListUse(ctx.userId, id.data, 'cart')
    return NextResponse.json({ data })
  } catch (err) {
    return fromError(err)
  }
}
