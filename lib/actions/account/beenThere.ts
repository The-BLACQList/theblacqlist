'use server'

import { revalidatePath } from 'next/cache'

import { memberTimezone } from '@/lib/account/memberReads'
import { pickWeekOf } from '@/lib/account/picks'
import { stampDate } from '@/lib/account/yourMonth'
import { readShowProgress } from '@/lib/account/yourMonthData'
import { createClient } from '@/lib/supabase/server'

export type BeenThereState = { success: true; stamp: string | null } | { error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const WEEK = /^\d{4}-W\d{2}$/

/**
 * Been There (ticket 413, G1): stamps one of the member's weekly picks, or
 * takes the stamp off again. Writes through the member's own session, so RLS
 * keeps it to their own rows and to tapped_at. This week's pick gets its row
 * here if the page hadn't kept it yet; an earlier week's must already be on
 * their record. Sends nothing, now or later (R2).
 */
export async function beenThereAction(input: { listingId: unknown; pickWeek: unknown; on: unknown }): Promise<BeenThereState> {
  const { listingId, pickWeek, on } = input ?? {}
  if (typeof listingId !== 'string' || !UUID.test(listingId) || typeof pickWeek !== 'string' || !WEEK.test(pickWeek) || typeof on !== 'boolean') {
    return { error: 'Something went wrong. Please try again.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in again to do that.' }

  const progress = await readShowProgress(supabase, user.id)
  if (!progress?.show) return { error: 'Progress and Stamps are off in Settings.' }

  const now = new Date()
  const timezone = await memberTimezone(supabase, user.id).catch(() => null)
  const tappedAt = on ? now.toISOString() : null
  const failed = { error: "We couldn't save that. Please try again." }

  const { data, error } = await supabase
    .from('pick_visits' as never)
    .update({ tapped_at: tappedAt } as never)
    .eq('user_id', user.id)
    .eq('listing_id', listingId)
    .eq('pick_week', pickWeek)
    .select('listing_id')
  if (error) return failed

  if (!data || data.length === 0) {
    if (on && pickWeek !== pickWeekOf(now, timezone)) return { error: 'That pick has closed.' }
    if (on) {
      const { error: insertErr } = await supabase
        .from('pick_visits' as never)
        .insert({ user_id: user.id, listing_id: listingId, pick_week: pickWeek, tapped_at: tappedAt } as never)
      // The page kept the pick in the same moment: stamp that row instead.
      if (insertErr?.code === '23505') {
        const { error: retryErr } = await supabase
          .from('pick_visits' as never)
          .update({ tapped_at: tappedAt } as never)
          .eq('user_id', user.id)
          .eq('listing_id', listingId)
          .eq('pick_week', pickWeek)
        if (retryErr) return failed
      } else if (insertErr) return failed
    }
  }

  revalidatePath('/account')
  return { success: true, stamp: tappedAt ? stampDate(tappedAt, timezone) : null }
}
