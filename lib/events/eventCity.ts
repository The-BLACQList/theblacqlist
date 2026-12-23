import type { SupabaseClient } from '@supabase/supabase-js'

import { loadActiveCities, nearestActiveCity, type ActiveCity } from '@/lib/account/homePlace'
import type { EventVenue } from '@/lib/listings/eventGeocode'
import { CITY_NICKNAMES, normalizeQuery } from '@/lib/search/assist'
import { US_STATES } from '@/lib/search/usStates'

// Ticket 457: the city an event belongs to.
//
// The event form takes a typed city and state, and nothing turned them into
// listings.city_id. Plan Your Day and This Week look events up by that id, so
// an event an owner added never showed in either. Now the typed place maps to
// one of our cities the way a member's home does (ticket 380): the same name
// first, else the nearest active city within 60 miles. The page still shows
// the city as the owner typed it.

/** What people type for New York that is not a Census place. */
const NEW_YORK_NAMES = ['new york city', 'brooklyn', 'queens', 'bronx', 'the bronx', 'manhattan', 'staten island', 'harlem']

const NICKNAMES: Readonly<Record<string, string>> = {
  ...CITY_NICKNAMES,
  ...Object.fromEntries(NEW_YORK_NAMES.map((n) => [n, 'new-york-ny'])),
}

export interface EventCity {
  id: string
  slug: string
}

/** Lower case words only, so "Washington, D.C." and "washington dc" agree. */
const plain = (text: string) => normalizeQuery(text.replace(/\./g, ''))

/** "GA", "ga" or "Georgia" to "GA"; null for anything else. */
function stateCode(text: string): string | null {
  const word = plain(text)
  return US_STATES.find((s) => s.code.toLowerCase() === word || plain(s.name) === word)?.code ?? null
}

interface TypedPlace {
  name: string
  /** Null when no state was typed. */
  state: string | null
}

/**
 * The readings of what was typed, most literal first. The city box may carry
 * the state as well ("Decatur, GA"). A state box that is not a state, or that
 * disagrees with the city box, is never guessed around.
 */
export function typedPlaces(cityText: string | null, stateText: string | null): TypedPlace[] {
  const name = cityText?.trim()
  if (!name) return []
  const box = stateText?.trim() ? stateCode(stateText) : null
  if (stateText?.trim() && !box) return []
  const places: TypedPlace[] = [{ name, state: box }]
  const tail = /^(.+?)\s*,\s*([^,]+)$/.exec(name) ?? /^(.+?)\s+(\S{2})$/.exec(name)
  const tailState = tail ? stateCode(tail[2]!) : null
  if (tail && tailState && (!box || box === tailState)) places.push({ name: tail[1]!, state: tailState })
  return places
}

/** One of our cities by name or nickname; the state has to agree when there is one. */
function namedCity(place: TypedPlace, cities: ActiveCity[]): ActiveCity | null {
  const word = plain(place.name)
  const slug = NICKNAMES[word]
  const hits = cities.filter(
    (c) => (plain(c.name) === word || c.slug === slug) && (!place.state || c.state_code === place.state)
  )
  return hits.length === 1 ? hits[0]! : null
}

/** Census spells these out one way: "St. Paul", "Mount Rainier", "Fort Washington". */
const censusName = (name: string) =>
  name
    .replace(/^(saint|st\.?)\s+/i, 'St. ')
    .replace(/^mt\.?\s+/i, 'Mount ')
    .replace(/^ft\.?\s+/i, 'Fort ')

/**
 * The city for an event. Null means none: online, no city typed, or nowhere
 * near a city we are in. Undefined means a read failed and we can't tell, so
 * the caller leaves whatever city the event has.
 *
 * `point` is the venue's map point. It settles a neighborhood or township the
 * Census list doesn't know, and only when a city and a state were both typed:
 * a street name alone can land anywhere in the country.
 */
export async function eventCityFor(
  sb: SupabaseClient,
  venue: EventVenue,
  point: { lat: number; lng: number } | null
): Promise<EventCity | null | undefined> {
  const places = venue.isOnline ? [] : typedPlaces(venue.cityText, venue.state)
  if (places.length === 0) return null
  const cities = await loadActiveCities(sb)
  if (!cities) return undefined

  for (const place of places) {
    const city = namedCity(place, cities)
    if (city) return { id: city.id, slug: city.slug }
  }

  for (const place of places) {
    let query = sb
      .from('us_places')
      .select('name, state_code, lat, lng')
      .ilike('name', censusName(place.name).replace(/[%_\\]/g, '\\$&'))
    if (place.state) query = query.eq('state_code', place.state)
    const { data, error } = await query.limit(2)
    if (error) return undefined
    // Two towns with the name and no state to tell them apart: not a guess to make.
    if (data?.length === 1) return pick(nearestActiveCity(data[0]!, cities))
  }

  const known = places.find((p) => p.state)
  if (!point || !known) return null
  return pick(nearestActiveCity({ name: known.name, state_code: known.state!, ...point }, cities))
}

const pick = (city: ActiveCity | null): EventCity | null => (city ? { id: city.id, slug: city.slug } : null)
