import type { SupabaseClient } from '@supabase/supabase-js'
import { ownerPlanTier, type ReadResult } from '@/lib/stripe/jobPostings'

/** Pages created at `tier: 'free'` that no plan is ever copied onto. */
const FOLLOWS_OWNER = new Set(['event', 'job'])

/**
 * The plan AI help follows on a page (ticket 455).
 *
 * An event or a job is its own listing at `tier: 'free'`, and plans never cover
 * it, so reading its own tier told a Growth owner "AI help comes with Starter".
 * Both follow their owner's plan. Every other page follows its own.
 *
 * A failed read is an error, never Free: Free would tell an owner to buy what
 * they already pay for.
 */
export async function helpTier(
  supabase: unknown,
  userId: string,
  listing: { entity_type: string; tier: string | null }
): Promise<ReadResult<string | null>> {
  if (!FOLLOWS_OWNER.has(listing.entity_type)) return { ok: true, value: listing.tier }
  return ownerPlanTier(supabase as SupabaseClient, userId)
}
