import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { isFeatureEnabled } from '@/lib/env'
import { runNotifyJob } from '@/lib/notify/notifyJob'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * =============================================================================
 * Hourly habit emails (ticket 365, habit plan B4)
 * =============================================================================
 *
 * Reorder reminders, back in stock, new on your lists and new posts from saved
 * businesses, each only to a member who turned that switch on, in their local
 * morning or waking hours, under the 2-a-week alert cap. The job is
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
    const summary = await runNotifyJob(createServiceClient(), now)
    return NextResponse.json({ ranAt: now.toISOString(), ...summary }, { status: summary.failed > 0 ? 500 : 200 })
  } catch (err) {
    console.error('[cron/notify] run failed:', err)
    return NextResponse.json(
      { ranAt: now.toISOString(), error: err instanceof Error ? err.message : 'unknown error' },
      { status: 500 }
    )
  }
}
