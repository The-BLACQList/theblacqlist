// POST /api/marketplace/lists/[id]/shop (ticket 219): Shop This List Again.
// Marks the list shopped now, with a fresh snapshot for the next Since line,
// and answers { data: { list: { id, name, items } } }. The browser puts the
// lines in the working list and opens Shop My List, which runs the check
// against its own daily limit. No Cue call here.

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { badRequest, fromError, openSavedListsRequest } from '@/lib/marketplace/savedLists/api'
import { shopSavedList } from '@/lib/marketplace/savedLists/server'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function POST(_req: Request, { params }: Params): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  const id = z.string().uuid().safeParse((await params).id)
  if (!id.success) return badRequest()
  try {
    return NextResponse.json({ data: { list: await shopSavedList(ctx.supabase, ctx.userId, id.data) } })
  } catch (err) {
    return fromError(err)
  }
}
