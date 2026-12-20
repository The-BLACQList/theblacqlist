'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { memberTimezone } from '@/lib/account/memberReads'
import { addDays, isSaturday, saturdayOf } from '@/lib/account/saturday'
import { loadPlannerPlaces } from '@/lib/account/saturdayData'
import { MAX_MINUTES, MAX_STOPS, MIN_MINUTES, retime, toHHMM } from '@/lib/account/saturdayPlanner'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'

export type SaturdayPlanState = { success: true } | { error: string }
export type SaveSaturdayState = { success: true; saved: number; dropped: number } | { error: string }

const WENT_WRONG = { error: 'Something went wrong. Please try again.' }
const FAILED = { error: "We couldn't save that. Please try again." }
const SIGN_IN = { error: 'Please sign in again to do that.' }
const PASSED = { error: 'That Saturday has passed.' }

type Client = Awaited<ReturnType<typeof createClient>>

// Plan Your Saturday (ticket 414): one private row per member per Saturday,
// written through the member's own session so RLS keeps it to their own.
// Only this week's Saturday, give or take a week for the member's zone. Sends
// nothing now; the Friday reminder is opt-in and capped (notifyJob).
//
// Not an upsert: PostgREST's ON CONFLICT DO UPDATE sets every column, and
// members may only change status, start_time, travel_mode, stops and
// updated_at (the grant that keeps a plan from moving to someone else or
// another week). So change this Saturday's row if there is one, else add it;
// a second tab adding it first (23505) means change it after all.

/** Signed in, flag on, and a Saturday the member may plan. */
async function member(saturday: string): Promise<{ supabase: Client; userId: string; timezone: string | null } | { error: string }> {
  if (!isFeatureEnabled('accountRefresh')) return WENT_WRONG
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return SIGN_IN
  // The page's Saturday was worked out in the member's zone; allow a week either way.
  const timezone = await memberTimezone(supabase, user.id).catch(() => null)
  const current = saturdayOf(new Date(), timezone)
  if (saturday !== current && saturday !== addDays(current, 7) && saturday !== addDays(current, -7)) return PASSED
  return { supabase, userId: user.id, timezone }
}

async function writeRow(supabase: Client, userId: string, saturday: string, change: Record<string, unknown>): Promise<boolean> {
  const update = () =>
    supabase
      .from('saturday_plans' as never)
      .update(change as never)
      .eq('user_id', userId)
      .eq('saturday', saturday)
      .select('saturday')
  const first = await update()
  if (first.error) return false
  if (first.data && (first.data as unknown[]).length > 0) return true
  const { error } = await supabase.from('saturday_plans' as never).insert({ user_id: userId, saturday, ...change } as never)
  if (!error) return true
  if (error.code !== '23505') return false
  const again = await update()
  return !again.error && !!again.data && (again.data as unknown[]).length > 0
}

/**
 * Not This Week (skip) hides the card until the next Saturday's week; Clear
 * Plan and Undo (clear) remove the row, so the card offers to build again.
 */
export async function saturdayPlanAction(input: { action: unknown; saturday: unknown }): Promise<SaturdayPlanState> {
  const { action, saturday } = input ?? {}
  if (action !== 'skip' && action !== 'clear') return WENT_WRONG
  if (!isSaturday(saturday)) return WENT_WRONG
  const m = await member(saturday)
  if ('error' in m) return m

  if (action === 'clear') {
    const { error } = await m.supabase.from('saturday_plans' as never).delete().eq('user_id', m.userId).eq('saturday', saturday)
    if (error) return FAILED
  } else {
    const ok = await writeRow(m.supabase, m.userId, saturday, { status: 'skipped', stops: [], updated_at: new Date().toISOString() })
    if (!ok) return FAILED
  }

  // Not This Week is shown on the card itself (with Undo) until the next visit;
  // a fresh render now would take the card, and its Undo, away.
  if (action !== 'skip') {
    revalidatePath('/account')
    revalidatePath('/account/saturday')
  }
  return { success: true }
}

const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/
const toMinutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5))

const SaveInput = z.object({
  saturday: z.string().refine(isSaturday),
  start: z.string().regex(HHMM),
  mode: z.enum(['drive', 'walk']),
  stops: z
    .array(
      z.object({
        // Any 8-4-4-4-12 id: seeded listings (version 0) fail z.uuid().
        id: z.guid(),
        minutes: z.number().int().min(MIN_MINUTES).max(MAX_MINUTES),
        at: z.string().regex(HHMM).optional(),
      })
    )
    .min(1)
    .max(MAX_STOPS),
})

/**
 * Save Plan: the day as the member left it. The times are worked out again
 * here from the places as they are now (never taken from the browser), and a
 * place no longer listed is dropped. Nothing is sent.
 */
export async function saveSaturdayAction(input: unknown): Promise<SaveSaturdayState> {
  const parsed = SaveInput.safeParse(input)
  if (!parsed.success) return WENT_WRONG
  const { saturday, start, mode, stops } = parsed.data
  if (new Set(stops.map((s) => s.id)).size !== stops.length) return WENT_WRONG
  const m = await member(saturday)
  if ('error' in m) return m

  const places = await loadPlannerPlaces(
    m.supabase,
    stops.map((s) => s.id),
    { saturday, timezone: m.timezone }
  ).catch(() => null)
  if (!places) return FAILED
  const timed = retime(
    stops.map((s) => ({ id: s.id, minutes: s.minutes, ...(s.at ? { at: toMinutes(s.at) } : {}) })),
    places,
    { start: toMinutes(start), mode }
  )
  if (timed.length === 0) return { error: 'Those places are no longer listed. Build your day again.' }

  const ok = await writeRow(m.supabase, m.userId, saturday, {
    status: 'planned',
    start_time: start,
    travel_mode: mode,
    stops: timed.map((t) => ({
      listing_id: t.place.id,
      starts: toHHMM(t.starts),
      minutes: t.minutes,
      kind: t.place.event ? 'event' : 'place',
    })),
    updated_at: new Date().toISOString(),
  })
  if (!ok) return FAILED
  revalidatePath('/account')
  revalidatePath('/account/saturday')
  return { success: true, saved: timed.length, dropped: stops.length - timed.length }
}
