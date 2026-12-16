// GET /api/email/go?to=/path&k=kind (ticket 369, habit plan B6): every link in
// a habit email passes through here so email_link_opened can be counted, then
// goes on to the page with its utm tags. `to` must be a path on this site, so
// this can never send anyone elsewhere. No sign-in needed; when there is a
// session the event carries the member, for Weekly Meaningfully Active Users.

import { NextResponse } from 'next/server'

import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import { trackServerEvent } from '@/lib/analytics/server'
import { getAppUrl } from '@/lib/env'
import { safePath } from '@/lib/notify/emailLink'
import { isSendKind } from '@/lib/notify/kinds'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url)
  const to = safePath(url.searchParams.get('to')) ?? '/'
  const kind = url.searchParams.get('k')

  if (isSendKind(kind)) {
    let userId: string | null = null
    try {
      const supabase = await createClient()
      userId = (await supabase.auth.getUser()).data.user?.id ?? null
    } catch {
      userId = null
    }
    trackServerEvent({ event_name: SERVER_ONLY_EVENTS.EMAIL_LINK_OPENED, user_id: userId, properties: { kind } })
  }

  return NextResponse.redirect(`${getAppUrl()}${to}`, 303)
}
