// /api/marketplace/lists/[id] (ticket 219): one saved list.
//   PATCH { name?, repeatDay?, items? } -> { data: { list: { id, name, itemCount } } }
//   DELETE                              -> { data: { deleted: true } }
// Another shopper's list answers 404, as if it weren't there.

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { badRequest, fromError, openSavedListsRequest, readJson } from '@/lib/marketplace/savedLists/api'
import { deleteSavedList, updateSavedList } from '@/lib/marketplace/savedLists/server'
import { updateListSchema } from '@/lib/marketplace/savedLists/shared'

export const dynamic = 'force-dynamic'

const idSchema = z.string().uuid()

type Params = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, { params }: Params): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  const id = idSchema.safeParse((await params).id)
  const parsed = updateListSchema.safeParse(await readJson(req))
  if (!id.success || !parsed.success) return badRequest()
  try {
    return NextResponse.json({ data: { list: await updateSavedList(ctx.supabase, ctx.userId, id.data, parsed.data) } })
  } catch (err) {
    return fromError(err)
  }
}

export async function DELETE(_req: Request, { params }: Params): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  const id = idSchema.safeParse((await params).id)
  if (!id.success) return badRequest()
  try {
    await deleteSavedList(ctx.supabase, ctx.userId, id.data)
    return NextResponse.json({ data: { deleted: true } })
  } catch (err) {
    return fromError(err)
  }
}
