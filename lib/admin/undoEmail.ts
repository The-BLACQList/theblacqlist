import 'server-only'

import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// The email about a decision, held while the decision can be undone (428)
// =============================================================================
// Approve and Reject on claims, receipts and reviews each email someone. With
// Undo on the screen, an email that leaves at once would tell a person about a
// decision that was taken back a moment later. So while the new look is on the
// email waits past the toast, then reads the row again and goes only if that
// same decision still stands. Run it inside after(): the admin never waits.
// =============================================================================

type ServiceClient = ReturnType<typeof createServiceClient>

/** Longer than the toast's 10 seconds, well inside the pages' 60s limit. */
export const UNDO_EMAIL_DELAY_MS = 30_000

export interface DecisionRef {
  table: 'claims' | 'receipt_uploads' | 'reviews'
  id: string
  status: string
  /** The `reviewed_at` this decision wrote. A later decision has another one. */
  reviewedAt: string
}

/** Postgres writes "+00:00" where JavaScript writes "Z", so compare instants. */
export function sameInstant(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && new Date(a).getTime() === new Date(b).getTime()
}

/** Has the email about a decision made at `reviewedAt` already left? */
export function emailHasLeft(reviewedAt: string | null | undefined, now = Date.now()): boolean {
  return !!reviewedAt && now - new Date(reviewedAt).getTime() >= UNDO_EMAIL_DELAY_MS
}

export async function sendUnlessUndone(
  serviceClient: ServiceClient,
  decision: DecisionRef,
  send: () => Promise<unknown>,
  delayMs: number = UNDO_EMAIL_DELAY_MS
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, delayMs))
  const { data: row } = await serviceClient
    .from(decision.table)
    .select('status, reviewed_at')
    .eq('id', decision.id)
    .maybeSingle()
  if (row?.status !== decision.status || !sameInstant(row.reviewed_at, decision.reviewedAt)) return
  await send()
}
