// Personalized Discover (ticket 441): which city Discover opens on.
//
// The city picked on this visit, then the member's home city, then none. It
// is never guessed, from an internet address or anything else. A pick lives in
// one cookie that ends with the browser session and holds the city's slug and
// nothing else. The city never filters All Businesses.
//
// Pure and client-safe.

import { HOME_CITY_MAX_MILES, nearestActiveCity, type ActiveCity, type HomeCity } from '@/lib/account/homePlace'
import { roundCoord } from '@/lib/listings/location-params'
import { hasFacetFilters, parsePage, type DiscoverSearchParams } from '@/lib/listings/discover-params'
import { toggleHowYouGetIt } from '@/lib/listings/howYouGetIt'
import type { LatLng } from '@/lib/map/distance'

export const DISCOVER_CITY_COOKIE = 'bl_city'

/** Where the page's All Businesses link lands. */
export const ALL_BUSINESSES_ID = 'all-businesses'

/** What the city sheet needs of a city. The point is the city's own, not anyone's. */
export type DiscoverCity = Pick<ActiveCity, 'name' | 'slug' | 'state_code' | 'lat' | 'lng'>

/** Only what the browser needs. */
export const forSheet = ({ name, slug, state_code, lat, lng }: ActiveCity): DiscoverCity => ({
  name,
  slug,
  state_code,
  lat,
  lng,
})

/** The cities Pick Your City names before More Cities (ticket 445): four of our fullest. */
const ASK_FIRST = ['atlanta-ga', 'washington-dc', 'houston-tx', 'chicago-il']

/** Those four, or the next by name for any we aren't open in. */
export function citiesToAsk<C extends { slug: string }>(cities: readonly C[]): C[] {
  const first = ASK_FIRST.flatMap((slug) => activeCityBySlug(slug, cities) ?? [])
  return [...first, ...cities.filter((c) => !first.includes(c))].slice(0, ASK_FIRST.length)
}

export interface DiscoverPlace {
  city: DiscoverCity
  from: 'visit' | 'home'
}

/** "Atlanta", but "Washington, DC": on its own that name reads as the state. */
export function cityLabel(city: Pick<DiscoverCity, 'name' | 'state_code'>): string {
  return city.state_code === 'DC' ? `${city.name}, DC` : city.name
}

/** The active city with this slug. Anything else, a stale or edited cookie included, is no city. */
export function activeCityBySlug<C extends { slug: string }>(slug: unknown, cities: readonly C[]): C | null {
  return typeof slug === 'string' ? (cities.find((c) => c.slug === slug) ?? null) : null
}

/** The city picked on this visit, then the member's home city, then none. */
export function discoverPlace(input: {
  cookie: string | undefined
  home: Pick<HomeCity, 'slug'> | null
  cities: readonly DiscoverCity[]
}): DiscoverPlace | null {
  const visit = activeCityBySlug(input.cookie, input.cities)
  if (visit) return { city: visit, from: 'visit' }
  const home = activeCityBySlug(input.home?.slug, input.cities)
  return home ? { city: home, from: 'home' } : null
}

export type LocateCityResult =
  | { status: 'found'; city: DiscoverCity; point: LatLng }
  | { status: 'far' | 'denied' | 'unavailable' | 'unsupported' }

/**
 * Use My Location, on a tap only. The point is rounded and matched to our
 * nearest city here in the browser, so it is never sent to us at all.
 */
export function locateCity(
  geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined,
  cities: readonly DiscoverCity[]
): Promise<LocateCityResult> {
  if (!geolocation) return Promise.resolve({ status: 'unsupported' })
  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: roundCoord(coords.latitude), lng: roundCoord(coords.longitude) }
        // No name or state: only the distance counts for a point on the map.
        const near = nearestActiveCity(
          { name: '', state_code: '', ...point },
          cities.map((c) => ({ ...c, id: c.slug })),
          HOME_CITY_MAX_MILES
        )
        const city = activeCityBySlug(near?.slug, cities)
        resolve(city ? { status: 'found', city, point } : { status: 'far' })
      },
      (err) => resolve({ status: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    )
  })
}

/**
 * True while the list is All Businesses in its everyday order: no search,
 * filter, sort, Near Me, Cue's picks or later page.
 */
export function browsingAll(params: DiscoverSearchParams): boolean {
  return !(
    params.q ||
    params.sort ||
    params.lat ||
    params.lng ||
    params.radius ||
    params.cue ||
    parsePage(params.page) > 1 ||
    hasFacetFilters(params)
  )
}

/** Discover with only the places that sell online. */
export const ONLINE_PLACES_HREF = `/discover?location_type=${toggleHowYouGetIt([], 'online').join(',')}`
