import 'server-only'

import { cache } from 'react'

import { homeCityFor } from '@/lib/account/homePlace'
import { recommendCategoryIds, type CategoryRow } from '@/lib/account/recommend'
import type { createClient } from '@/lib/supabase/server'

// Ticket 383 (My Account H6): the member reads that This Week Near You and
// Since You Last Came both need, read once per page view. React `cache()`
// shares one answer across a single server render when the same client (and
// the same interests array) is passed; outside a render it does not memoise.

type Client = Awaited<ReturnType<typeof createClient>>

/** The member's home city (380). */
export const memberHome = cache((supabase: Client, userId: string) => homeCityFor(supabase, userId))

/** Their Notifications zone, or null. */
export const memberTimezone = cache(async (supabase: Client, userId: string): Promise<string | null> => {
  const { data } = await supabase.from('notification_prefs').select('timezone').eq('user_id', userId).maybeSingle()
  return data?.timezone ?? null
})

/** The category ids their saved interests point at (empty with none). */
export const memberInterestCategories = cache(
  async (supabase: Client, interests: string[]): Promise<Set<string>> => {
    if (interests.length === 0) return new Set()
    const { data, error } = await supabase.from('categories').select('id, slug, parent_id').eq('is_active', true)
    if (error) return new Set()
    return new Set(recommendCategoryIds([], interests, (data ?? []) as CategoryRow[]))
  }
)

/** Listing ids they saved, newest first. */
export const memberSavedIds = cache(async (supabase: Client, userId: string): Promise<string[]> => {
  const { data, error } = await supabase
    .from('saves')
    .select('listing_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1000)
  if (error) return []
  return [...new Set((data ?? []).map((s) => s.listing_id).filter((id): id is string => !!id))]
})
