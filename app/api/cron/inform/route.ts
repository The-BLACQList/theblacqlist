import { revalidatePath } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { isFeatureEnabled } from '@/lib/env'
import { runInformJob } from '@/lib/marketplace/informJob'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * =============================================================================
 * Nightly INFORM check (ticket 224)
 * =============================================================================
 *
 * Recounts each Shop seller's sales and moves its INFORM status on: details
 * needed at 200 sales and $5,000 in a year, sales paused 10 days later if they
 * haven't come, and a yearly re-check. The rules are in
 * lib/marketplace/inform.ts; the job is lib/marketplace/informJob.ts. This file
 * is auth and plumbing.
 *
 * Off while the cart is off: no seller can have sales then.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refused = refuseUnauthorizedCron(request, 'inform')
  if (refused) return refused

  const now = new Date()
  if (!isFeatureEnabled('cart')) {
    return NextResponse.json({ ranAt: now.toISOString(), skipped: 'cart feature flag is off' })
  }

  try {
    const summary = await runInformJob(createServiceClient(), now)
    if (summary.suspended > 0) revalidatePath('/marketplace', 'layout')
    return NextResponse.json({ ranAt: now.toISOString(), ...summary }, { status: summary.failed > 0 ? 500 : 200 })
  } catch (err) {
    console.error('[cron/inform] run failed:', err)
    return NextResponse.json(
      { ranAt: now.toISOString(), error: err instanceof Error ? err.message : 'unknown error' },
      { status: 500 }
    )
  }
}
