import 'server-only'

import { cache } from 'react'
import { cookies } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'
import { combineChunks, stringFromBase64URL } from '@supabase/ssr'

import { censusPlaceOf, loadActiveCities, type ActiveCity, type MemberHome } from '@/lib/account/homePlace'
import { memberHome } from '@/lib/account/memberReads'
import { activeCityBySlug, cityLabel, DISCOVER_CITY_COOKIE, discoverPlace } from '@/lib/discover/place'
import type { DiscoverRow } from '@/lib/discover/rows'
import { loadCreatorRows, loadDiscoverRows } from '@/lib/discover/rowsData'
import { ALL_INTERESTS, INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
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

const forRows = (city: ActiveCity | null) => city && { id: city.id, name: cityLabel(city), slug: city.slug }

async function readRows(): Promise<DiscoverRow[]> {
  const { supabase, userId, interests, city } = await discoverPerson()
  return loadDiscoverRows(supabase, { userId, interests, city: forRows(city) })
}

/** The Creators tab's one row (ticket 446), for `decideRows`. */
export async function readCreatorRows(): Promise<DiscoverRow[]> {
  const { supabase, userId, city } = await discoverPerson()
  return loadCreatorRows(supabase, { userId, city: forRows(city) })
}

/**
 * The city the map opens on (ticket 446): where it is, never who asked. Null
 * when there's none or it can't be read, and the map opens as it always did.
 */
export async function mapOpeningCity(): Promise<{ slug: string; center: [number, number] } | null> {
  try {
    const { city } = await discoverPerson()
    return city && city.lat != null && city.lng != null ? { slug: city.slug, center: [city.lng, city.lat] } : null
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}

const AUTH_COOKIE = /^(sb-.+-auth-token)(\.\d+)?$/

/**
 * Who is probably looking, from cookies that are already here. Only for sizing
 * what's drawn while the page loads: nobody has checked it, so it must never
 * decide what someone gets to see. `interests` is null when it can't be told.
 */
export async function guessPerson(): Promise<{ signedIn: boolean; interests: string[] | null }> {
  const jar = await cookies()
  const key = jar.getAll().find((c) => AUTH_COOKIE.test(c.name) && c.value)?.name.replace(AUTH_COOKIE, '$1')
  if (!key) return { signedIn: false, interests: null }
  try {
    const raw = (await combineChunks(key, (name) => jar.get(name)?.value)) ?? ''
    const session = JSON.parse(raw.startsWith('base64-') ? stringFromBase64URL(raw.slice(7)) : raw)
    if (!session?.user) return { signedIn: true, interests: null }
    const saved = readSavedInterests(session.user.user_metadata?.[INTERESTS_METADATA_KEY], ALL_INTERESTS.length)
    return { signedIn: true, interests: saved.map((i) => i.slug) }
  } catch {
    return { signedIn: true, interests: null }
  }
}

/** The city picked on this visit, unchecked, for the same purpose. */
export async function guessCity(): Promise<string | null> {
  return (await cookies()).get(DISCOVER_CITY_COOKIE)?.value || null
}

/**
 * Ticket 445: the city someone picked before signing up, to fill in Your City
 * at onboarding. Only offered: it's saved if they go on with it there. Null
 * for a member who already has a home, and when anything can't be read.
 */
export async function homePlaceToOffer(): Promise<{ geoid: string; label: string } | null> {
  if (!(await guessCity())) return null
  try {
    const { supabase, userId, home, city } = await discoverPerson()
    if (!userId || home?.hasPlace || !city) return null
    return await censusPlaceOf(supabase, city)
  } catch {
    return null
  }
}

/**
 * Which rows to draw while the real ones are being decided. On Creators that's
 * its one row, once a city was picked on this visit: a member's home city
 * isn't in a cookie, and a row drawn on a guess would vanish in a city without one.
 */
export async function guessRowKinds(tab: 'businesses' | 'creators' = 'businesses'): Promise<DiscoverRow['kind'][]> {
  if (tab === 'creators') return (await guessCity()) ? ['creators'] : []
  const { signedIn, interests } = await guessPerson()
  if (signedIn) return interests?.length === 0 ? ['city', 'new'] : ['forYou', 'moreLike', 'new']
  return (await guessCity()) ? ['city', 'new'] : []
}
