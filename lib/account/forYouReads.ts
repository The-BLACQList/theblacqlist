import 'server-only'

import { cache } from 'react'

import { loadLookedAt } from '@/lib/account/lookedAtData'
import { loadPicks } from '@/lib/account/picksData'
import { loadYourPlaces } from '@/lib/account/yourPlacesData'
import { loadYourMonth } from '@/lib/account/yourMonthData'
import { loadYourWeek } from '@/lib/account/yourWeekData'
import type { createClient } from '@/lib/supabase/server'

// Ticket 389 (My Account round 2): the For You page's blocks, each read once
// per page view. The greeting chips count what the picks, Your Places and the
// week found, so they share those answers instead of reading again. React
// `cache()` keys on the arguments, so the interests go in as one string.

type Client = Awaited<ReturnType<typeof createClient>>

export const interestsKey = (interests: readonly string[]) => interests.join(',')
const fromKey = (key: string) => (key ? key.split(',') : [])

export const picksFor = cache((supabase: Client, userId: string, key: string) =>
  loadPicks(supabase, userId, { interests: fromKey(key) })
)

export const placesFor = cache((supabase: Client, userId: string, key: string) =>
  loadYourPlaces(supabase, userId, { interests: fromKey(key) })
)

export const weekFor = cache((supabase: Client, userId: string, key: string) =>
  loadYourWeek(supabase, userId, { interests: fromKey(key) })
)

/** Pick Up and Because, leaving out this week's picks. */
export const lookedFor = cache(async (supabase: Client, userId: string, key: string) => {
  const picks = await picksFor(supabase, userId, key)
  const exclude = new Set([picks.cover, ...picks.more].flatMap((p) => (p ? [p.listingId] : [])))
  return loadLookedAt(supabase, userId, { exclude })
})

/** Your {Month} and this week's Been There stamp (413), for this week's cover pick. */
export const monthFor = cache(async (supabase: Client, userId: string, key: string) => {
  const picks = await picksFor(supabase, userId, key)
  return loadYourMonth(supabase, userId, { cover: picks.cover })
})
