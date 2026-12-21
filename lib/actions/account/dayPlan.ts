'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { memberTimezone } from '@/lib/account/memberReads'
import { addDays, isDateKey, isPlanDate, todayOf } from '@/lib/account/planDay'
import { loadPlannerPlaces } from '@/lib/account/dayPlanData'
import {
  MAX_BUSY,
  MAX_MINUTES,
  MAX_STOPS,
  MIDNIGHT,
  MIN_MINUTES,
  retime,
  scheduleError,
  toHHMM,
  untilHHMM,
} from '@/lib/account/dayPlanner'
import { PLAN_HIDE_COOKIE } from '@/lib/account/planHide'
import { nearValue, PLAN_NEAR_COOKIE, PLAN_NEAR_MAX_AGE, PLAN_NEAR_PATH } from '@/lib/account/planNear'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'

export type DayPlanState = { success: true } | { error: string }
export type SaveDayState = { success: true; saved: number; dropped: number } | { error: string }

const WENT_WRONG = { error: 'Something went wrong. Please try again.' }
const FAILED = { error: "We couldn't save that. Please try again." }
const SIGN_IN = { error: 'Please sign in again to do that.' }
const PASSED = { error: 'That Day Has Passed.' }
const NOT_OPEN = { error: 'Too Far Ahead · Plans Open 30 Days Ahead.' }

type Client = Awaited<ReturnType<typeof createClient>>

// Plan Your Day (ticket 414, founder 12-20): one private row per member per
// date, Today to Today + 30 in the member's zone, written through the
// member's own session so RLS keeps it to their own. Sends nothing now; the
// evening-before reminder is opt-in and capped (notifyJob).
//
// Not an upsert: PostgREST's ON CONFLICT DO UPDATE sets every column, and
// members may only change start_time, end_time, busy, travel_mode, stops and
// updated_at (the grant that keeps a plan from moving to someone else or
// another date). So change that date's row if there is one, else add it; a
// second tab adding it first (23505) means change it after all.

/** Signed in, flag on, and a date the member may plan. */
async function member(date: string): Promise<{ supabase: Client; userId: string; timezone: string | null } | { error: string }> {
  if (!isFeatureEnabled('accountRefresh')) return WENT_WRONG
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return SIGN_IN
  const timezone = await memberTimezone(supabase, user.id).catch(() => null)
  const now = new Date()
  if (!isPlanDate(date, now, timezone)) return (date as string) < todayOf(now, timezone) ? PASSED : NOT_OPEN
  return { supabase, userId: user.id, timezone }
}

async function writeRow(supabase: Client, userId: string, date: string, change: Record<string, unknown>): Promise<boolean> {
  const update = () =>
    supabase
      .from('day_plans' as never)
      .update(change as never)
      .eq('user_id', userId)
      .eq('plan_date', date)
      .select('plan_date')
  const first = await update()
  if (first.error) return false
  if (first.data && (first.data as unknown[]).length > 0) return true
  const { error } = await supabase.from('day_plans' as never).insert({ user_id: userId, plan_date: date, ...change } as never)
  if (!error) return true
  if (error.code !== '23505') return false
  const again = await update()
  return !again.error && !!again.data && (again.data as unknown[]).length > 0
}

function revalidate() {
  revalidatePath('/account')
  revalidatePath('/account/plan')
}

/** Clear Plan / Start Over: the date's plan is removed. A past date may be cleared too. */
export async function clearDayPlanAction(input: { date: unknown }): Promise<DayPlanState> {
  const date = input?.date
  if (!isDateKey(date)) return WENT_WRONG
  if (!isFeatureEnabled('accountRefresh')) return WENT_WRONG
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return SIGN_IN
  const { error } = await supabase.from('day_plans' as never).delete().eq('user_id', user.id).eq('plan_date', date)
  if (error) return FAILED
  revalidate()
  return { success: true }
}

/**
 * Hide This Card: a cookie on this browser that keeps the card off My
 * Account through the date it showed ("It comes back after {Sat, Dec 26}"),
 * the same as round 3's off switches. Undo (`date` null) brings it back.
 * Nothing is written to the database.
 */
export async function hideDayCardAction(input: { date: unknown }): Promise<DayPlanState> {
  const date = input?.date
  if (date !== null && !isDateKey(date)) return WENT_WRONG
  const jar = await cookies()
  if (date === null) {
    jar.delete(PLAN_HIDE_COOKIE)
  } else {
    // Never longer than the 30 days a plan can be ahead.
    const last = addDays(new Date().toISOString().slice(0, 10), 31)
    jar.set(PLAN_HIDE_COOKIE, date > last ? last : date, {
      path: '/',
      maxAge: 60 * 60 * 24 * 32,
      sameSite: 'lax',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
    })
  }
  return { success: true }
}

/**
 * Start From (founder 12-20): where the member is, from their browser, so the
 * planner finds places near them and ranks the first stop from there. The
 * point is rounded to about half a mile and kept in a 2-hour cookie on this
 * browser only; never written to the database. `null` goes back to their area.
 */
export async function setPlanNearAction(input: { lat: unknown; lng: unknown } | null): Promise<DayPlanState> {
  const jar = await cookies()
  if (input === null) {
    jar.delete({ name: PLAN_NEAR_COOKIE, path: PLAN_NEAR_PATH })
    return { success: true }
  }
  const value = nearValue(input)
  if (!value) return WENT_WRONG
  jar.set(PLAN_NEAR_COOKIE, value, {
    path: PLAN_NEAR_PATH,
    maxAge: PLAN_NEAR_MAX_AGE,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  })
  return { success: true }
}

const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/
const UNTIL = /^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/
const toMinutes = (v: string) => (v === '24:00' ? MIDNIGHT : Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)))

const SaveInput = z.object({
  date: z.string().refine(isDateKey),
  start: z.string().regex(HHMM),
  until: z.string().regex(UNTIL),
  busy: z
    .array(z.object({ starts: z.string().regex(HHMM), ends: z.string().regex(UNTIL) }).strict())
    .max(MAX_BUSY),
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
export async function saveDayPlanAction(input: unknown): Promise<SaveDayState> {
  const parsed = SaveInput.safeParse(input)
  if (!parsed.success) return WENT_WRONG
  const { date, mode, stops } = parsed.data
  if (new Set(stops.map((s) => s.id)).size !== stops.length) return WENT_WRONG
  const start = toMinutes(parsed.data.start)
  const until = toMinutes(parsed.data.until)
  const busy = parsed.data.busy.map((b) => ({ starts: toMinutes(b.starts), ends: toMinutes(b.ends) }))
  const problem = scheduleError(start, until, busy)
  if (problem) return { error: problem }
  const schedule = { start, until, busy }
  const m = await member(date)
  if ('error' in m) return m

  const places = await loadPlannerPlaces(
    m.supabase,
    stops.map((s) => s.id),
    { date, timezone: m.timezone }
  ).catch(() => null)
  if (!places) return FAILED
  const timed = retime(
    stops.map((s) => ({ id: s.id, minutes: s.minutes, ...(s.at ? { at: toMinutes(s.at) } : {}) })),
    places,
    { ...schedule, mode }
  )
  if (timed.length === 0) return { error: 'Those places are no longer listed. Build your day again.' }

  const ok = await writeRow(m.supabase, m.userId, date, {
    start_time: toHHMM(schedule.start),
    end_time: untilHHMM(schedule.until),
    // Busy is only ever times: no label is taken or kept (founder pick 3).
    busy: schedule.busy.map((b) => ({ starts: toHHMM(b.starts), ends: untilHHMM(b.ends) })),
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
  revalidate()
  return { success: true, saved: timed.length, dropped: stops.length - timed.length }
}
