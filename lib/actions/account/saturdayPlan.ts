'use server'

import { revalidatePath } from 'next/cache'

import { memberTimezone } from '@/lib/account/memberReads'
import { addDays, isSaturday, saturdayOf } from '@/lib/account/saturday'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'

export type SaturdayPlanState = { success: true } | { error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const WENT_WRONG = { error: 'Something went wrong. Please try again.' }
const FAILED = { error: "We couldn't save that. Please try again." }

/**
 * Plan Your Saturday (ticket 414): one private row per member per Saturday,
 * written through the member's own session so RLS keeps it to their own.
 *   plan:  Add to Saturday, with the place they picked
 *   skip:  Not This Week; the card stays hidden until next week
 *   clear: Change (a plan) or Undo (a skip): the row goes, the three places come back
 * Only this week's Saturday, give or take a day for the member's zone. Sends
 * nothing now; the Friday reminder is opt-in and capped (notifyJob).
 */
export async function saturdayPlanAction(input: {
  action: unknown
  saturday: unknown
  listingId?: unknown
}): Promise<SaturdayPlanState> {
  const { action, saturday, listingId } = input ?? {}
  if (action !== 'plan' && action !== 'skip' && action !== 'clear') return WENT_WRONG
  if (!isSaturday(saturday)) return WENT_WRONG
  if (action === 'plan' && (typeof listingId !== 'string' || !UUID.test(listingId))) return WENT_WRONG
  if (!isFeatureEnabled('accountRefresh')) return WENT_WRONG

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in again to do that.' }

  // The card's Saturday was worked out in the member's zone; allow a day either way.
  const timezone = await memberTimezone(supabase, user.id).catch(() => null)
  const current = saturdayOf(new Date(), timezone)
  if (saturday !== current && saturday !== addDays(current, 7) && saturday !== addDays(current, -7)) {
    return { error: 'That Saturday has passed.' }
  }

  const table = supabase.from('saturday_plans' as never)
  if (action === 'clear') {
    const { error } = await table.delete().eq('user_id', user.id).eq('saturday', saturday)
    if (error) return FAILED
  } else {
    // Not an upsert: PostgREST's ON CONFLICT DO UPDATE sets every column, and
    // members may only change status, listing_id and updated_at (the grant
    // that keeps a plan from moving to someone else or another week). So
    // change this Saturday's row if there is one, else add it; a second tab
    // adding it first (23505) means change it after all.
    const change = {
      status: action === 'plan' ? 'planned' : 'skipped',
      listing_id: action === 'plan' ? listingId : null,
      updated_at: new Date().toISOString(),
    }
    const update = () =>
      supabase
        .from('saturday_plans' as never)
        .update(change as never)
        .eq('user_id', user.id)
        .eq('saturday', saturday)
        .select('saturday')
    const first = await update()
    if (first.error) return FAILED
    if (!first.data || (first.data as unknown[]).length === 0) {
      const { error } = await supabase.from('saturday_plans' as never).insert({ user_id: user.id, saturday, ...change } as never)
      if (error?.code === '23505') {
        const again = await update()
        if (again.error || !again.data || (again.data as unknown[]).length === 0) return FAILED
      } else if (error) return FAILED
    }
  }

  // Not This Week is shown on the card itself (with Undo) until the next visit;
  // a fresh render now would take the card, and its Undo, away.
  if (action !== 'skip') revalidatePath('/account')
  return { success: true }
}
