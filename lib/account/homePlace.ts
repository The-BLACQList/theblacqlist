import type { SupabaseClient } from '@supabase/supabase-js'

import { distanceMiles } from '@/lib/map/distance'
import type { Database } from '@/lib/supabase/database'

// Ticket 380 (My Account H3): the member's home city.
//
// Onboarding saves a Census place (profiles.home_place_geoid, ticket 230).
// Until now profiles.city_id was set only when the place name matched one of
// our active cities exactly, so a member in Decatur or Smyrna had no city and
// My Account could not say what is on near them. Now the place maps to the
// nearest active city within 60 miles. An exact name match still wins (two
// cities can sit within a few miles of each other).
//
// homeCityFor() reads it back for the account pages: city_id when it is set,
// otherwise the nearest city to the saved place, worked out on read so the
// accounts made before this ticket get a city with no data change.

type Client = SupabaseClient<Database>

export const HOME_CITY_MAX_MILES = 60

export interface PlacePoint {
  name: string
  state_code: string
  lat: number
  lng: number
}

export interface ActiveCity {
  id: string
  name: string
  slug: string
  state_code: string | null
  lat: number
  lng: number
}

export interface HomeCity {
  id: string
  name: string
  slug: string
}

/** The active city for a place: same name and state first, else the nearest within 60 miles. */
export function nearestActiveCity(
  place: PlacePoint,
  cities: ActiveCity[],
  maxMiles = HOME_CITY_MAX_MILES
): ActiveCity | null {
  const name = place.name.trim().toLowerCase()
  const exact = cities.find((c) => c.name.trim().toLowerCase() === name && c.state_code === place.state_code)
  if (exact) return exact
  let best: ActiveCity | null = null
  let bestMiles = Infinity
  for (const c of cities) {
    const miles = distanceMiles({ lat: place.lat, lng: place.lng }, { lat: c.lat, lng: c.lng })
    if (miles <= maxMiles && miles < bestMiles) {
      best = c
      bestMiles = miles
    }
  }
  return best
}

/** Every city we are open in, or null when the read fails. */
export async function loadActiveCities(supabase: Client): Promise<ActiveCity[] | null> {
  const { data, error } = await supabase
    .from('cities')
    .select('id, name, slug, latitude, longitude, states!cities_state_id_fkey(code)')
    .eq('is_active', true)
  if (error) return null
  return ((data ?? []) as unknown as Array<{
    id: string
    name: string
    slug: string
    latitude: number
    longitude: number
    states: { code: string } | null
  }>).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    state_code: c.states?.code ?? null,
    lat: c.latitude,
    lng: c.longitude,
  }))
}

async function loadPlace(supabase: Client, geoid: string): Promise<(PlacePoint & { geoid: string; label: string }) | null> {
  const { data, error } = await supabase
    .from('us_places')
    .select('geoid, label, name, state_code, lat, lng')
    .eq('geoid', geoid)
    .maybeSingle()
  if (error || !data) return null
  return data
}

export type SaveHomePlaceResult =
  | { ok: true; placeLabel: string; city: HomeCity | null }
  | { ok: false; reason: 'unknown_place' | 'read_failed' | 'write_failed' }

/**
 * Saves the picked place and the active city it maps to (or none, when no
 * city is within 60 miles, so a member who moves away does not keep the old
 * one). An unknown GEOID writes nothing. The session client is enough: RLS
 * lets members update their own profile.
 */
export async function saveHomePlace(supabase: Client, userId: string, geoid: string): Promise<SaveHomePlaceResult> {
  const place = await loadPlace(supabase, geoid)
  if (!place) return { ok: false, reason: 'unknown_place' }
  const cities = await loadActiveCities(supabase)
  if (!cities) return { ok: false, reason: 'read_failed' }
  const city = nearestActiveCity(place, cities)
  const { error } = await supabase
    .from('profiles')
    .update({ home_place_geoid: place.geoid, city_id: city?.id ?? null })
    .eq('id', userId)
  if (error) return { ok: false, reason: 'write_failed' }
  return { ok: true, placeLabel: place.label, city: city ? { id: city.id, name: city.name, slug: city.slug } : null }
}

/** The city's own Census place, which is what every other home city has. */
export async function censusPlaceOf(
  supabase: Client,
  city: Pick<ActiveCity, 'name' | 'state_code'>
): Promise<{ geoid: string; label: string } | null> {
  const { data, error } = await supabase
    .from('us_places')
    .select('geoid, label')
    .eq('name', city.name)
    .eq('state_code', city.state_code ?? '')
    .limit(1)
    .maybeSingle()
  return error ? null : data
}

/**
 * Ticket 441: a city picked on Discover becomes the home of a member who has
 * none. The "has none" check is part of the write, so a failed read or a
 * second tab can never replace a home they chose.
 */
export async function saveHomeCityIfNone(
  supabase: Client,
  userId: string,
  city: ActiveCity
): Promise<'saved' | 'has_home' | 'failed'> {
  const place = await censusPlaceOf(supabase, city)
  if (!place) return 'failed'
  const { data, error } = await supabase
    .from('profiles')
    .update({ home_place_geoid: place.geoid, city_id: city.id })
    .eq('id', userId)
    .is('home_place_geoid', null)
    .is('city_id', null)
    .select('id')
  if (error) return 'failed'
  return (data ?? []).length > 0 ? 'saved' : 'has_home'
}

export interface MemberHome {
  /** A place was picked (at onboarding or on My Account). */
  hasPlace: boolean
  city: HomeCity | null
}

/** The member's home city: city_id, else the nearest to their saved place. Fails quiet. */
export async function homeCityFor(supabase: Client, userId: string): Promise<MemberHome> {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('city_id, home_place_geoid, cities!profiles_city_id_fkey(id, name, slug)')
    .eq('id', userId)
    .maybeSingle()
  if (error || !profile) return { hasPlace: false, city: null }
  const row = profile as unknown as {
    city_id: string | null
    home_place_geoid: string | null
    cities: HomeCity | null
  }
  const hasPlace = Boolean(row.home_place_geoid || row.city_id)
  if (row.cities) return { hasPlace, city: row.cities }
  if (!row.home_place_geoid) return { hasPlace, city: null }
  const [place, cities] = await Promise.all([loadPlace(supabase, row.home_place_geoid), loadActiveCities(supabase)])
  if (!place || !cities) return { hasPlace, city: null }
  const city = nearestActiveCity(place, cities)
  return { hasPlace, city: city ? { id: city.id, name: city.name, slug: city.slug } : null }
}
