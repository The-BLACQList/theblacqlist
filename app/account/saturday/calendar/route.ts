import { NextResponse } from 'next/server'

import { saturdayCalendar } from '@/lib/account/saturdayCalendar'
import { loadSaturdayDay } from '@/lib/account/saturdayData'
import { retime } from '@/lib/account/saturdayPlanner'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => new NextResponse('Not Found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })

/**
 * Ticket 414: Add to Calendar. The signed-in member's own saved plan for this
 * Saturday as an .ics file; nothing for anyone else's, and nothing before
 * it's saved.
 */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin
  if (!isFeatureEnabled('accountRefresh')) return NOT_FOUND()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/sign-in?next=/account/saturday', origin))

  const day = await loadSaturdayDay(supabase, user.id, { cover: null, more: [] })
  if (!day || day.status !== 'planned' || day.stops.length === 0) return NOT_FOUND()
  const places = new Map(day.pool.map((p) => [p.id, p]))
  const timed = retime(day.stops, places, { start: day.start, mode: day.mode })
  if (timed.length === 0) return NOT_FOUND()

  const body = saturdayCalendar({
    saturday: day.saturday,
    tz: day.timezone,
    timed,
    site: origin,
  })
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="saturday-${day.saturday}.ics"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
