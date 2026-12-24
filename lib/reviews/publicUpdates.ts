import type { SupabaseClient } from '@supabase/supabase-js'

import { noteReadError } from '@/lib/observability/readErrors'
import type { Database } from '@/lib/supabase/types'
import type { ReviewItemUpdate } from '@/types'

/** The table isn't there yet: Postgres' own code, and the API's. */
const NO_TABLE = new Set(['42P01', 'PGRST205'])

/**
 * Ticket 478: the live updates under these reviews, by review id, read as the
 * visitor. The database's own rule only hands back published updates of
 * published reviews, and only the columns named here.
 *
 * A failed read shows the reviews without updates. It is reported, except while
 * the table doesn't exist: the code can go out before its database change.
 */
export async function publicReviewUpdates(
  supabase: SupabaseClient<Database>,
  reviewIds: string[]
): Promise<Map<string, ReviewItemUpdate>> {
  const found = new Map<string, ReviewItemUpdate>()
  if (reviewIds.length === 0) return found
  try {
    const { data, error } = await supabase
      .from('review_updates')
      .select('id, review_id, body, owner_response, owner_responded_at, created_at')
      .eq('status', 'published')
      .in('review_id', reviewIds)
    if (error && !NO_TABLE.has(error.code)) noteReadError('review_updates', error)
    for (const { review_id, ...update } of data ?? []) found.set(review_id, update)
  } catch (err) {
    noteReadError('review_updates', err ?? { code: 'thrown' })
  }
  return found
}
