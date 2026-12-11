import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { isFeatureEnabled } from '@/lib/env'
import { runFulfilmentJob } from '@/lib/marketplace/orders/fulfilmentJob'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * =============================================================================
 * Shop transfers and the ship-by clock (ticket 227), every 15 minutes
 * =============================================================================
 *
 * Pays sellers whose parts are due (Stripe transfers), sends the ship-by
 * reminders and delay notices, cancels and refunds parts 7 days past their
 * ship-by date, and marks shipped parts delivered after 14 days. The job is
 * lib/marketplace/orders/fulfilmentJob.ts; this file is auth and plumbing.
 *
 * Off while the cart is off: there are no orders then.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refused = refuseUnauthorizedCron(request, 'marketplace-transfers')
  if (refused) return refused

  const now = new Date()
  if (!isFeatureEnabled('cart')) {
    return NextResponse.json({ ranAt: now.toISOString(), skipped: 'cart feature flag is off' })
  }

  try {
    const summary = await runFulfilmentJob(createServiceClient(), now)
    return NextResponse.json({ ranAt: now.toISOString(), ...summary }, { status: summary.failed > 0 ? 500 : 200 })
  } catch (err) {
    console.error('[cron/marketplace-transfers] run failed:', err)
    return NextResponse.json(
      { ranAt: now.toISOString(), error: err instanceof Error ? err.message : 'unknown error' },
      { status: 500 }
    )
  }
}
