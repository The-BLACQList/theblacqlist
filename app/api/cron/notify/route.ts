import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { isFeatureEnabled } from '@/lib/env'
import { runNotifyJob } from '@/lib/notify/notifyJob'
import { runWeeklyJob } from '@/lib/notify/weeklyJob'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * =============================================================================
 * Hourly habit emails (tickets 365, 378 and 384, habit plan B4 and B5)
 * =============================================================================
 *
 * Reorder reminders, back in stock, new on your lists and new posts from saved
 * businesses, each only to a member who turned that switch on, in their local
 * morning or waking hours, under the 2-a-week alert cap. On Thursday at 8:00
 * local, the Weekly Edit and the owner weekly note (tickets 368 and 384,
 * lib/notify/weeklyJob.tsx). The alert job is
 * lib/notify/notifyJob.tsx; the gates are lib/notify/send.ts. This file is
 * auth and plumbing.
 *
 * Off while FEATURE_HABITS is off: nothing is read or sent.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refused = refuseUnauthorizedCron(request, 'notify')
  if (refused) return refused

  const now = new Date()
  if (!isFeatureEnabled('habits')) {
    return NextResponse.json({ ranAt: now.toISOString(), skipped: 'habits feature flag is off' })
  }

  try {
    const service = createServiceClient()
    const summary = await runNotifyJob(service, now)
    // The weekly pass runs even when an alert send failed above.
    const weekly = await runWeeklyJob(service, now).catch((err: unknown) => {
      console.error('[cron/notify] weekly run failed:', err)
      return { failed: 1, error: err instanceof Error ? err.message : 'unknown error' }
    })
    const failed = summary.failed + weekly.failed
    return NextResponse.json({ ranAt: now.toISOString(), ...summary, weekly }, { status: failed > 0 ? 500 : 200 })
  } catch (err) {
    console.error('[cron/notify] run failed:', err)
    return NextResponse.json(
      { ranAt: now.toISOString(), error: err instanceof Error ? err.message : 'unknown error' },
      { status: 500 }
    )
  }
}
