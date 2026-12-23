import type { SupabaseClient } from '@supabase/supabase-js'
import { ownerPlanTier, type ReadResult } from '@/lib/stripe/jobPostings'

/**
 * The plan whose photo and video limits a page follows (ticket 453).
 *
 * An event is a listing created at `tier: 'free'` and plans never cover it, so
 * its own tier would hold a Growth owner's event to three photos and no video.
 * An event follows its owner's plan instead. Every other page follows its own.
 *
 * A failed read is an error, never Free: Free would tell an owner to buy what
 * they already pay for.
 */
export async function mediaTier(
  supabase: unknown,
  userId: string,
  listing: { entity_type: string; tier: string | null }
): Promise<ReadResult<string | null>> {
  if (listing.entity_type !== 'event') return { ok: true, value: listing.tier }
  return ownerPlanTier(supabase as SupabaseClient, userId)
}
