import 'server-only'

import { cache } from 'react'
import { cookies } from 'next/headers'

import { loadActiveCities, type ActiveCity, type MemberHome } from '@/lib/account/homePlace'
import { memberHome } from '@/lib/account/memberReads'
import { activeCityBySlug, cityLabel, DISCOVER_CITY_COOKIE, discoverPlace } from '@/lib/discover/place'
import type { DiscoverRow } from '@/lib/discover/rows'
import { loadDiscoverRows } from '@/lib/discover/rowsData'
import { INTERESTS_METADATA_KEY } from '@/lib/onboarding/interests'
import { createClient } from '@/lib/supabase/server'

// Personalized Discover (ticket 443): who is looking, read once per page view
// for the place line and the rows.

export interface DiscoverPerson {
  supabase: Awaited<ReturnType<typeof createClient>>
  userId: string | null
  /** The raw value in their account. */
  interests: unknown
  /** By name. Empty when the read failed. */
  cities: ActiveCity[]
  /** Null for a visitor. */
  home: MemberHome | null
  city: ActiveCity | null
}

export const discoverPerson = cache(async (): Promise<DiscoverPerson> => {
  const [jar, supabase] = await Promise.all([cookies(), createClient()])
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const [active, home] = await Promise.all([
    loadActiveCities(supabase),
    user ? memberHome(supabase, user.id) : Promise.resolve(null),
  ])
  const cities = [...(active ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const place = discoverPlace({
    cookie: jar.get(DISCOVER_CITY_COOKIE)?.value,
    home: home?.city ?? null,
    cities,
  })
  return {
    supabase,
    userId: user?.id ?? null,
    interests: user?.user_metadata?.[INTERESTS_METADATA_KEY],
    cities,
    home,
    city: activeCityBySlug(place?.city.slug, cities),
  }
})

/**
 * How long All Businesses can be held up to hear which rows go above it. It
 * never waits for their cards. Past this, and with the list ready to show, the
 * page opens without rows.
 */
export const ROWS_WAIT_MS = 1500

/**
 * Which rows this person gets, or none. Never throws. Gives up after `waitMs`,
 * unless the list is slower still: then waiting for the rows costs nothing.
 */
export async function decideRows(
  list: Promise<unknown> = Promise.resolve(),
  read: () => Promise<DiscoverRow[]> = readRows,
  waitMs: number = ROWS_WAIT_MS
): Promise<DiscoverRow[]> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const time = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, waitMs)
  })
  const late = Promise.allSettled([time, list]).then((): DiscoverRow[] => [])
  try {
    return await Promise.race([read().catch(() => []), late])
  } finally {
    clearTimeout(timer)
  }
}

async function readRows(): Promise<DiscoverRow[]> {
  const { supabase, userId, interests, city } = await discoverPerson()
  return loadDiscoverRows(supabase, {
    userId,
    interests,
    city: city && { id: city.id, name: cityLabel(city), slug: city.slug },
  })
}

/** What to draw while the rows are being decided. Only a guess, from cookies that are already here. */
export async function guessRowKinds(): Promise<DiscoverRow['kind'][]> {
  const jar = await cookies()
  if (jar.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name) && c.value)) return ['forYou', 'moreLike', 'new']
  return jar.get(DISCOVER_CITY_COOKIE)?.value ? ['city', 'new'] : []
}
