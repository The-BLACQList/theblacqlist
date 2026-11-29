import * as Sentry from '@sentry/nextjs'
import { NextRequest, NextResponse } from 'next/server'

import { IS_PRODUCTION } from '@/lib/env'
import {
  failedChecks,
  parseForcedCheck,
  runFlowChecks,
  type FlowResults,
} from '@/lib/health/flowChecks'

/**
 * GET /api/health/flows (ticket 296): the five visitor flows, checked in-process.
 * See `lib/health/flowChecks.ts` for what each check does.
 *
 * 200 when every flow passes, 503 when any fails, so the Sentry Uptime monitor
 * pointed here turns red on a broken flow, not only on a dead site. Each failed
 * check also raises its own Sentry issue (one issue per check, by fingerprint),
 * which the "new issue" alert sends to the founder's phone.
 *
 * Public on purpose: Sentry Uptime can't send a secret. It answers with
 * pass/fail and timings only. A result is reused for 60 seconds per instance so
 * hammering this URL can't turn into a load on the database or Stripe.
 *
 * `?force=<check>` fails one check on purpose to prove the alert path. It is
 * ignored in production.
 */

export const dynamic = 'force-dynamic'

const CACHE_MS = 60_000
let cached: { at: number; results: Promise<FlowResults> } | null = null

function report(results: FlowResults) {
  for (const name of failedChecks(results)) {
    Sentry.captureMessage(`Flow check failed: ${name}`, {
      level: 'error',
      fingerprint: ['flow-check', name],
      tags: { flow_check: name },
      extra: { detail: results[name].detail, ms: results[name].ms },
    })
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const force = IS_PRODUCTION ? null : parseForcedCheck(request.nextUrl.searchParams.get('force'))

  let results: FlowResults
  if (force) {
    results = await runFlowChecks(force)
    report(results)
  } else {
    const now = Date.now()
    if (!cached || now - cached.at > CACHE_MS) {
      const run = runFlowChecks()
      cached = { at: now, results: run }
      run.then(report, () => {
        cached = null
      })
    }
    results = await cached.results
  }

  const failed = failedChecks(results)
  return NextResponse.json(
    {
      status: failed.length ? 'failing' : 'ok',
      failed,
      checks: results,
      checkedAt: new Date().toISOString(),
    },
    { status: failed.length ? 503 : 200, headers: { 'cache-control': 'no-store' } }
  )
}
