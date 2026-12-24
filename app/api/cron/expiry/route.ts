import { NextRequest, NextResponse } from 'next/server'

import { refuseUnauthorizedCron } from '@/lib/cron/auth'
import { isFeatureEnabled } from '@/lib/env'
import { purgeOldOwnershipDocuments } from '@/lib/services/expiry/ownershipDocuments'
import { purgeOldReceiptPhotos } from '@/lib/services/expiry/receiptPhotos'
import {
  closeExpiredJobs,
  expireStaleSuggestions,
  unpublishExpiredJobPostings,
  purgePastHoursOverrides,
  unpublishPastEvents,
} from '@/lib/services/expiry/sweeps'
import { stripe } from '@/lib/stripe/client'
import { createServiceClient } from '@/lib/supabase/server'
import { sendFreeMonthReminders } from '@/lib/tour/upgradeReminder'

/**
 * =============================================================================
 * Daily expiry cron — the scheduled half of eight time-based rules
 * =============================================================================
 *
 * The rules themselves live in `lib/services/expiry/sweeps.ts` and, for the
 * tester free-month reminder (ticket 136), `lib/tour/upgradeReminder.ts`.
 * That is where the tests are. This file is auth and plumbing on purpose.
 *
 * ── Auth ────────────────────────────────────────────────────────────────────
 * The CRON_SECRET check is shared with the other cron routes and fails closed.
 * See `lib/cron/auth.ts`.
 *
 * ── Why every sweep runs even if one fails ──────────────────────────────────
 * They share nothing. Letting a failing suggestion sweep silently cancel the
 * job sweep would hide a listing staying published past its paid window behind
 * an unrelated error. Each is caught separately, both always attempted, and the
 * response is a 500 if either failed so the run shows up red rather than
 * reporting a partial success as success.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refused = refuseUnauthorizedCron(request, 'expiry')
  if (refused) return refused

  const supabase = createServiceClient()
  const now = new Date()
  const results: Record<string, unknown> = {}
  const failures: string[] = []

  try {
    results.suggestions = await expireStaleSuggestions(supabase, now)
  } catch (err) {
    failures.push('suggestions')
    results.suggestions = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] suggestion sweep failed:', err)
  }

  // Gated because `job_posting_purchases` does not exist in the database until
  // the E-2 migration is applied — querying it before then would fail every run.
  // Nothing is lost by waiting: no posting can expire until 30 days after the
  // first one is bought, and the flag has to be on for one to be bought at all.
  if (isFeatureEnabled('paidPostings')) {
    try {
      results.jobPostings = await unpublishExpiredJobPostings(supabase, now)
    } catch (err) {
      failures.push('jobPostings')
      results.jobPostings = { error: err instanceof Error ? err.message : 'unknown error' }
      console.error('[cron/expiry] job posting sweep failed:', err)
    }
  } else {
    results.jobPostings = { skipped: 'paidPostings feature flag is off' }
  }

  // Not gated: closing a role on its own closing date is not a payment concern
  // (ticket 155). Runs after the ledger sweep, so a role closed by either one
  // is closed once. A row that failed to update is a failure for the run; the
  // rest are still closed and the next run retries it.
  try {
    const closed = await closeExpiredJobs(supabase, now)
    results.closedJobs = closed
    if (closed.failed > 0) failures.push('closedJobs')
  } catch (err) {
    failures.push('closedJobs')
    results.closedJobs = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] closed job sweep failed:', err)
  }

  // Not gated: an event that is over should leave the public lists whether or
  // not paid postings are on (ticket 106).
  try {
    results.pastEvents = await unpublishPastEvents(supabase, now)
  } catch (err) {
    failures.push('pastEvents')
    results.pastEvents = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] past event sweep failed:', err)
  }

  // Holiday and special hours that have passed (ticket 196).
  try {
    results.pastHoursOverrides = await purgePastHoursOverrides(supabase, now)
  } catch (err) {
    failures.push('pastHoursOverrides')
    results.pastHoursOverrides = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] past special hours purge failed:', err)
  }

  // Receipt photos, 12 months after the receipt was reviewed (ticket 483).
  try {
    results.receiptPhotos = await purgeOldReceiptPhotos(supabase, now)
  } catch (err) {
    failures.push('receiptPhotos')
    results.receiptPhotos = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] old receipt photo purge failed:', err)
  }

  // Claim and verification documents, 12 months after the decision (ticket 492).
  try {
    results.ownershipDocuments = await purgeOldOwnershipDocuments(supabase, now)
  } catch (err) {
    failures.push('ownershipDocuments')
    results.ownershipDocuments = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] old ownership document purge failed:', err)
  }

  // Not flag-gated: the free month outlives the tour (founder, 2026-10-10).
  try {
    results.freeMonthReminders = await sendFreeMonthReminders(supabase, stripe, now)
  } catch (err) {
    failures.push('freeMonthReminders')
    results.freeMonthReminders = { error: err instanceof Error ? err.message : 'unknown error' }
    console.error('[cron/expiry] free-month reminder sweep failed:', err)
  }

  return NextResponse.json(
    { ranAt: now.toISOString(), ...results },
    { status: failures.length > 0 ? 500 : 200 }
  )
}
