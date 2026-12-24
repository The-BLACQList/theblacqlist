// Ticket 485: saves where a claim or a new page first came from.
//
// Reads the bl_ft cookie proxy.ts set on the person's first outside arrival in
// the last 30 days and writes one row to acquisition_sources, which only the
// service role can read. No cookie writes utm_source 'none', so a claim that
// came straight to us is told apart from one made before this shipped, which
// has no row at all.
//
// Best effort: a claim or a page must never fail because this did. Every
// problem is logged and swallowed.

import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'

import { FIRST_TOUCH_COOKIE, decodeFirstTouch, type FirstTouch } from './first-touch'

export type SourceTarget = { claim_id: string } | { listing_id: string }

interface SourceInsert extends Record<string, string | null | undefined> {
  claim_id?: string
  listing_id?: string
}

export function sourceRow(target: SourceTarget, touch: FirstTouch | null): SourceInsert {
  return {
    ...target,
    utm_source: touch?.utm_source ?? 'none',
    utm_medium: touch?.utm_medium ?? null,
    utm_campaign: touch?.utm_campaign ?? null,
    utm_content: touch?.utm_content ?? null,
    referrer_host: touch?.referrer ?? null,
  }
}

/** `service` must be a service-role client: nobody else can write the table. */
export async function recordSource(service: unknown, target: SourceTarget): Promise<void> {
  try {
    const touch = decodeFirstTouch((await cookies()).get(FIRST_TOUCH_COOKIE)?.value)
    // The generated types don't have acquisition_sources yet.
    const { error } = await (service as SupabaseClient)
      .from('acquisition_sources')
      .insert(sourceRow(target, touch))
    if (error) console.error('[recordSource] insert failed:', error.code, error.message)
  } catch (err) {
    console.error('[recordSource] failed:', err instanceof Error ? err.message : err)
  }
}
