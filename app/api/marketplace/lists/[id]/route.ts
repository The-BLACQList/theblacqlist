// /api/marketplace/lists/[id] (ticket 219): one saved list.
//   PATCH { name?, repeatDay?, items?, remind?, timezone? } -> { data: { list: { id, name, itemCount } } }
//   DELETE                              -> { data: { deleted: true } }
// Another shopper's list answers 404, as if it weren't there.
//
// Ticket 364: remind (Remind Me) needs the habits flag. Turning it on also
// turns on the member's Reorder Reminders email, with the browser's time zone:
// the switch on the list is the opt-in. Turning it off leaves that email on
// for their other lists; the Notifications page turns it off everywhere.

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { isFeatureEnabled } from '@/lib/env'
import { badRequest, fromError, openSavedListsRequest, readJson } from '@/lib/marketplace/savedLists/api'
import { deleteSavedList, updateSavedList } from '@/lib/marketplace/savedLists/server'
import { updateListSchema } from '@/lib/marketplace/savedLists/shared'
import { cleanTimezone } from '@/lib/notify/timezone'

export const dynamic = 'force-dynamic'

const idSchema = z.string().uuid()

type Params = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, { params }: Params): Promise<NextResponse> {
  const ctx = await openSavedListsRequest()
  if (ctx instanceof NextResponse) return ctx
  const id = idSchema.safeParse((await params).id)
  const parsed = updateListSchema.safeParse(await readJson(req))
  if (!id.success || !parsed.success) return badRequest()
  const { timezone, ...patch } = parsed.data
  if (patch.remind !== undefined && !isFeatureEnabled('habits')) return badRequest()
  try {
    const list = await updateSavedList(ctx.supabase, ctx.userId, id.data, patch)
    if (patch.remind === true) {
      const tz = cleanTimezone(timezone)
      const { error } = await ctx.supabase
        .from('notification_prefs')
        .upsert(
          { user_id: ctx.userId, reorder: true, ...(tz ? { timezone: tz } : {}), updated_at: new Date().toISOString() },
          { onConflict: 'user_id' }
        )
      if (error) {
        // The list keeps Remind Me; the switch on the Notifications page is the
        // one left to flip. Say so rather than claim it worked.
        console.error(`[lists] reorder switch save failed for user ${ctx.userId} (${error.code})`)
        return NextResponse.json({ data: { list, remindEmail: false } })
      }
    }
    return NextResponse.json({ data: { list } })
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
