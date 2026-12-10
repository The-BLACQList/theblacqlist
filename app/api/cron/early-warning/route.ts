import * as Sentry from '@sentry/nextjs'
import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { runCanary, type CanaryRule } from '@/lib/health/canary'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * Hourly early-warning cron (ticket 296): the silent-break canary.
 * Rules and thresholds live in `lib/health/canary.ts`.
 *
 * Wrapped in a Sentry cron monitor, `early-warning`. Sentry creates the monitor
 * on the first check-in and raises a "missed check-in" issue if an hour passes
 * with none, so a cron that stops running (or is blocked by the firewall) is
 * itself an alert. A tripped rule raises its own issue, one per rule.
 *
 * Ticket 357: withMonitor sends the "finished" check-in in the background. On
 * Vercel the function is frozen as soon as the response goes out, so that
 * check-in was often lost and Sentry logged a timeout on runs that had
 * returned 200. Flush before responding so the check-in (and any canary
 * issue) leaves first.
 */

/** How long to wait for Sentry to send before responding. */
const FLUSH_MS = 2000

export const dynamic = 'force-dynamic'

const MESSAGES: Record<CanaryRule, string> = {
  no_signups: 'Canary: no sign-ups in 2 hours while visitors came',
  problem_reports: 'Canary: 3 or more new problem reports in 1 hour',
  failed_webhooks: 'Canary: a Stripe webhook failed in the last hour',
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refused = refuseUnauthorizedCron(request, 'early-warning')
  if (refused) return refused

  try {
    const result = await Sentry.withMonitor(
      'early-warning',
      async () => {
        const out = await runCanary(
          createServiceClient(),
          new Date(),
          process.env.COMING_SOON_MODE === 'true'
        )
        for (const rule of out.tripped) {
          Sentry.captureMessage(MESSAGES[rule], {
            level: 'warning',
            fingerprint: ['canary', rule],
            tags: { canary: rule },
            extra: { counts: out.counts },
          })
        }
        return out
      },
      {
        schedule: { type: 'crontab', value: '0 * * * *' },
        checkinMargin: 10,
        maxRuntime: 5,
        timezone: 'Etc/UTC',
      }
    )
    return NextResponse.json({ ranAt: new Date().toISOString(), ...result })
  } catch (err) {
    console.error('[cron/early-warning] canary failed:', err)
    return NextResponse.json({ error: 'Canary failed.' }, { status: 500 })
  } finally {
    await Sentry.flush(FLUSH_MS)
  }
}
