import { NextResponse } from 'next/server'

import { dayCalendar } from '@/lib/account/dayCalendar'
import { loadPlanDay } from '@/lib/account/dayPlanData'
import { retime } from '@/lib/account/dayPlanner'
import { isDateKey } from '@/lib/account/planDay'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => new NextResponse('Not Found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })

/**
 * Ticket 414: Add to Calendar. The signed-in member's own saved plan for
 * `?date=` as an .ics file; nothing for anyone else's, and nothing before
 * it's saved. `?busy=1` (Include Busy Times) adds each Busy time as "Busy".
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = url.origin
  if (!isFeatureEnabled('accountRefresh')) return NOT_FOUND()
  const date = url.searchParams.get('date')
  if (!isDateKey(date)) return NOT_FOUND()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(`/account/plan?date=${date}`)}`, origin))

  const day = await loadPlanDay(supabase, user.id, { date, cover: null, more: [] })
  if (!day || day.date !== date || !day.saved || day.stops.length === 0) return NOT_FOUND()
  const places = new Map(day.pool.map((p) => [p.id, p]))
  const timed = retime(day.stops, places, { start: day.start, until: day.until, busy: day.busy, mode: day.mode })
  if (timed.length === 0) return NOT_FOUND()

  const body = dayCalendar({
    date: day.date,
    tz: day.timezone,
    timed,
    busy: url.searchParams.get('busy') === '1' ? day.busy : [],
    site: origin,
  })
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="plan-${day.date}.ics"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
