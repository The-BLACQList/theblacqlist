import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { isFeatureEnabled } from '@/lib/env'
import { runFileScans, type FileScanSummary } from '@/lib/marketplace/fileScan'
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
 * The cart flag does not gate it: turning the cart off (a rollback) stops new
 * orders, but sellers already owed still get paid, late parts still cancel
 * and refund, and shipped parts still close. With the cart off it runs only
 * when an order part is still open, so a database without the Shop tables
 * (production before go-live) is left alone. SHOP_PAYOUTS_PAUSED=true pauses
 * just the transfers; see payoutsPaused().
 *
 * It also runs the digital file scan sweep (lib/marketplace/fileScan.ts),
 * whatever the cart flag, while SCANII_KEY and SCANII_SECRET are set. A
 * sweep that fails is logged and doesn't stop the rest.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refused = refuseUnauthorizedCron(request, 'marketplace-transfers')
  if (refused) return refused

  const now = new Date()
  const service = createServiceClient()
  const fileScans: FileScanSummary | { error: string } = await runFileScans(service, now).catch((err: unknown) => {
    console.error('[cron/marketplace-transfers] file scans failed:', err)
    return { error: err instanceof Error ? err.message : 'unknown error' }
  })
  if (!isFeatureEnabled('cart') && !(await hasOpenParts(service))) {
    return NextResponse.json({ ranAt: now.toISOString(), fileScans, skipped: 'cart feature flag is off and no order is open' })
  }

  try {
    const summary = await runFulfilmentJob(service, now)
    return NextResponse.json({ ranAt: now.toISOString(), fileScans, ...summary }, { status: summary.failed > 0 ? 500 : 200 })
  } catch (err) {
    console.error('[cron/marketplace-transfers] run failed:', err)
    return NextResponse.json(
      { ranAt: now.toISOString(), error: err instanceof Error ? err.message : 'unknown error' },
      { status: 500 }
    )
  }
}

// An order part that still needs the job: not yet paid out, or not yet
// closed; or a seller's held-back money. A read error (no Shop tables yet)
// counts as none.
async function hasOpenParts(service: ReturnType<typeof createServiceClient>): Promise<boolean> {
  const { data, error } = await service
    .from('seller_orders')
    .select('id')
    .or('transfer_status.in.(held,eligible),fulfillment_status.in.(to_ship,shipped)')
    .limit(1)
  if (error) return false
  if ((data ?? []).length > 0) return true
  const held = await service.from('seller_holdbacks').select('id').eq('status', 'held').limit(1)
  return !held.error && (held.data ?? []).length > 0
}
