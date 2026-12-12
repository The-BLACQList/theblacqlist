// /api/marketplace/lists (ticket 219): the signed-in shopper's saved lists.
//   GET                  -> { data: { lists: [{ id, name, itemCount }] } }
//   POST { name, items } -> { data: { list: { id, name, itemCount } } }.
//                           409 FULL at SAVED_LISTS_MAX lists.
// 401 signed out, 404 while the Shop is closed. RLS keeps each shopper to
// their own lists.

import { NextResponse } from 'next/server'

import { badRequest, fromError, openSavedListsRequest, readJson } from '@/lib/marketplace/savedLists/api'
import { createSavedList, getSavedListBriefs } from '@/lib/marketplace/savedLists/server'
import { createListSchema } from '@/lib/marketplace/savedLists/shared'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  try {
    return NextResponse.json({ data: { lists: await getSavedListBriefs(ctx.supabase, ctx.userId) } })
  } catch (err) {
    return fromError(err)
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  const parsed = createListSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest()
  try {
    return NextResponse.json({ data: { list: await createSavedList(ctx.supabase, ctx.userId, parsed.data) } })
  } catch (err) {
    return fromError(err)
  }
}
