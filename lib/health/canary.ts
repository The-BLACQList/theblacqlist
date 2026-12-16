import type { SupabaseClient } from '@supabase/supabase-js'

import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'

/**
 * Silent-break canary (ticket 296): the site answers, but nothing is happening.
 * Run hourly by /api/cron/early-warning, which raises one Sentry issue per rule
 * that trips.
 *
 * ── Thresholds (Software's pick, 2026-11-29; change them here) ──────────────
 *
 * 1. NO_SIGNUPS: 0 new accounts in the last 2 hours while at least
 *    50 visitors (distinct page-view sessions) came in the same 2 hours.
 *    50 is roughly where a normal day should have produced a sign-up. Below it,
 *    zero sign-ups is just a quiet hour. Skipped while COMING_SOON_MODE is on,
 *    because the public can't sign up then.
 *
 * 2. PROBLEM_REPORTS: 3 or more "Report a Problem" reports, still status "new",
 *    filed in the last hour. One is a person; three in an hour is a pattern.
 *
 * 3. FAILED_WEBHOOKS: 1 or more Stripe webhooks failed in the last hour and are
 *    still unresolved. Any one means a payment may not have reached a page.
 *
 * Counts only. Nothing here reads report text, emails or payloads.
 */

export const CANARY = {
  signupWindowHours: 2,
  minVisitorsForSignupRule: 50,
  problemReportWindowHours: 1,
  maxNewProblemReports: 3,
  failedWebhookWindowHours: 1,
  maxFailedWebhooks: 1,
} as const

export type CanaryRule = 'no_signups' | 'problem_reports' | 'failed_webhooks'

export interface CanaryResult {
  tripped: CanaryRule[]
  counts: {
    signups: number
    visitors: number
    newProblemReports: number
    failedWebhooks: number
  }
  signupRuleSkipped: boolean
}

function since(now: Date, hours: number): string {
  return new Date(now.getTime() - hours * 3_600_000).toISOString()
}

async function count(query: PromiseLike<{ count: number | null; error: unknown }>, what: string) {
  const { count: n, error } = await query
  if (error) throw new Error(`canary count failed: ${what}`)
  return n ?? 0
}

async function distinctVisitors(supabase: SupabaseClient, from: string): Promise<number> {
  // Distinct visit ids on page_visit (ticket 373). The listing page_view is
  // written on the server and has no visit id, so counting it here always gave
  // 0 and this rule could never fire. 5,000 rows is far above the 50 needed.
  const { data, error } = await supabase
    .from('analytics_events')
    .select('session_id')
    .eq('event_name', ANALYTICS_EVENTS.PAGE_VISIT)
    .gte('created_at', from)
    .not('session_id', 'is', null)
    .limit(5000)
  if (error) throw new Error('canary count failed: visitors')
  return new Set((data ?? []).map((r: { session_id: string | null }) => r.session_id)).size
}

/** Pure rule check, split out so the thresholds are unit-tested. */
export function tripRules(counts: CanaryResult['counts'], comingSoon: boolean): CanaryRule[] {
  const tripped: CanaryRule[] = []
  if (!comingSoon && counts.signups === 0 && counts.visitors >= CANARY.minVisitorsForSignupRule) {
    tripped.push('no_signups')
  }
  if (counts.newProblemReports >= CANARY.maxNewProblemReports) tripped.push('problem_reports')
  if (counts.failedWebhooks >= CANARY.maxFailedWebhooks) tripped.push('failed_webhooks')
  return tripped
}

export async function runCanary(
  supabase: SupabaseClient,
  now: Date,
  comingSoon: boolean
): Promise<CanaryResult> {
  const signupFrom = since(now, CANARY.signupWindowHours)
  const [signups, visitors, newProblemReports, failedWebhooks] = await Promise.all([
    count(
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', signupFrom),
      'signups'
    ),
    distinctVisitors(supabase, signupFrom),
    count(
      supabase
        .from('problem_reports')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'new')
        .gte('created_at', since(now, CANARY.problemReportWindowHours)),
      'problem reports'
    ),
    count(
      supabase
        .from('failed_webhooks')
        .select('id', { count: 'exact', head: true })
        .is('resolved_at', null)
        .gte('created_at', since(now, CANARY.failedWebhookWindowHours)),
      'failed webhooks'
    ),
  ])
  const counts = { signups, visitors, newProblemReports, failedWebhooks }
  return { tripped: tripRules(counts, comingSoon), counts, signupRuleSkipped: comingSoon }
}
