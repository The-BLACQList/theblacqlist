import type { createServiceClient } from '@/lib/supabase/server'
import { readAllRows, type ReadAllResult } from '@/lib/supabase/read-all'

export interface CountedSpendRow {
  id: string
  amount_cents: number
  listing_id: string | null
  city_id: string | null
  created_at: string
  /**
   * Which person this receipt came from, as a number that means nothing outside
   * this one read: enough to count different people, never an account id.
   * `DELETED_PERSON` for a receipt whose account is gone.
   */
  person: number
}

/** Receipts from deleted accounts can't be told apart, so they count as one person. */
export const DELETED_PERSON = 0

/**
 * Every receipt that counts toward a community figure, however many there are
 * (ticket 278). The one public read of spend_events: every page and API that
 * publishes a community total starts from these rows, so they can't disagree
 * about what counts, or about how many people are behind it (ticket 493).
 *
 * Service client only. The table has no SELECT policy for anyone else.
 */
export async function readCountedSpend(
  serviceClient: ReturnType<typeof createServiceClient>
): Promise<ReadAllResult<CountedSpendRow>> {
  const { data, error } = await readAllRows((afterId, limit) =>
    serviceClient
      .from('spend_events')
      .select('id, amount_cents, listing_id, city_id, created_at, receipt_uploads(user_id)', {
        count: 'exact',
      })
      .eq('aggregate_opt_out', false)
      // Only businesses on The BLACQList count (ticket 183).
      .not('listing_id', 'is', null)
      .gt('id', afterId)
      .order('id', { ascending: true })
      .limit(limit)
  )
  if (error) return { data: [], error }

  // The account id stops here. Only a running number goes any further.
  const numbers = new Map<string, number>()
  return {
    data: data.map(({ receipt_uploads: receipt, ...row }) => {
      const userId = receipt?.user_id
      if (!userId) return { ...row, person: DELETED_PERSON }
      const person = numbers.get(userId) ?? numbers.size + 1
      numbers.set(userId, person)
      return { ...row, person }
    }),
    error: null,
  }
}
