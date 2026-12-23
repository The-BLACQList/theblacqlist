// Ticket 457: an event an owner adds belongs to one of our cities, so Plan
// Your Day and This Week can find it.

import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  citiesFail: false,
  placesFail: false,
  point: null as { lat: number; lng: number } | null,
  listing: {} as Record<string, unknown>,
  before: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
  paths: [] as string[],
}))

const CITIES = [
  ['atl', 'Atlanta', 'atlanta-ga', 'GA', 33.749, -84.388],
  ['chi', 'Chicago', 'chicago-il', 'IL', 41.878, -87.63],
  ['nyc', 'New York', 'new-york-ny', 'NY', 40.713, -74.006],
  ['dc', 'Washington', 'washington-dc', 'DC', 38.907, -77.037],
  ['bal', 'Baltimore', 'baltimore-md', 'MD', 39.29, -76.612],
].map(([id, name, slug, code, latitude, longitude]) => ({ id, name, slug, latitude, longitude, states: { code } }))

const PLACES = [
  { name: 'Decatur', state_code: 'GA', lat: 33.771, lng: -84.298 },
  { name: 'Decatur', state_code: 'IL', lat: 39.84, lng: -88.955 },
  { name: 'Columbus', state_code: 'GA', lat: 32.51, lng: -84.875 },
  { name: 'Silver Spring', state_code: 'MD', lat: 39.0, lng: -77.02 },
  { name: 'Mount Rainier', state_code: 'MD', lat: 38.942, lng: -76.964 },
  { name: 'Evanston', state_code: 'IL', lat: 42.045, lng: -87.688 },
]

function from(table: string) {
  const filters: Record<string, string> = {}
  const b: Row = {}
  for (const k of ['select', 'is', 'limit', 'order']) b[k] = () => b
  for (const k of ['eq', 'ilike'])
    b[k] = (col: string, val: string) => {
      filters[col] = String(val).toLowerCase()
      return b
    }
  b.update = (row: Row) => {
    if (table === 'listings') h.updates.push(row)
    return b
  }
  b.maybeSingle = async () => ({ data: table === 'listings' ? h.listing : h.before, error: null })
  b.then = (ok: (v: unknown) => void) => {
    const failed = { data: null, error: { code: 'XX' } }
    if (table === 'cities') return ok(h.citiesFail ? failed : { data: CITIES, error: null })
    if (table === 'us_places') {
      const data = PLACES.filter(
        (p) =>
          p.name.toLowerCase() === filters.name &&
          (!filters.state_code || p.state_code.toLowerCase() === filters.state_code)
      )
      return ok(h.placesFail ? failed : { data, error: null })
    }
    return ok({ data: null, error: null })
  }
  return b
}

vi.mock('@/lib/dashboard/guard', () => ({ getOwnerSession: async () => ({ user: { id: 'u1' } }) }))
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => h.paths.push(p) }))
vi.mock('@/lib/listings/geocode', () => ({ geocodeAddress: async () => h.point }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from }) }))

import { updateEventDetailsAction } from '@/lib/actions/dashboard/updateEventDetails'
import { eventCityFor, typedPlaces } from '@/lib/events/eventCity'

const cityOf = async (cityText: string | null, state: string | null, more: { isOnline?: boolean; point?: typeof h.point } = {}) => {
  const venue = { isOnline: more.isOnline ?? false, venueAddress: null, cityText, state }
  const city = await eventCityFor({ from } as never, venue, more.point ?? null)
  return city ? city.id : city
}

beforeEach(() => {
  h.citiesFail = false
  h.placesFail = false
  h.point = null
  h.listing = {}
  h.before = null
  h.updates = []
  h.paths = []
})

describe('the city for a typed place', () => {
  it.each([
    ['Chicago', 'IL', 'chi'],
    [' chicago ', ' il ', 'chi'],
    ['Chicago', null, 'chi'],
    ['Chicago, IL', null, 'chi'],
    ['Chicago IL', 'IL', 'chi'],
    ['Atlanta, Georgia', null, 'atl'],
    ['NYC', 'NY', 'nyc'],
    ['New York City', null, 'nyc'],
    ['Brooklyn', 'NY', 'nyc'],
    ['Washington, D.C.', null, 'dc'],
    ['Washington D.C.', 'DC', 'dc'],
  ])('%s + %s by name', async (city, state, id) => {
    expect(await cityOf(city, state)).toBe(id)
  })

  it.each([
    ['Decatur', 'GA', 'atl'],
    ['Decatur, GA', null, 'atl'],
    ['Evanston', null, 'chi'],
    ['Silver Spring', 'MD', 'dc'],
    ['Mt. Rainier', 'MD', 'dc'],
  ])('%s + %s by the nearest', async (city, state, id) => {
    expect(await cityOf(city, state)).toBe(id)
  })

  it.each([
    ['too far from every city', 'Columbus', 'GA'],
    ['the state disagrees', 'Chicago', 'GA'],
    ['the two boxes disagree', 'Chicago, IL', 'GA'],
    ['not a state', 'Chicago', 'ZZ'],
    ['two towns, no state', 'Decatur', null],
    ['nothing typed', null, 'GA'],
    ['not a place', 'Somewhere Nice', 'GA'],
  ])('none when %s', async (_why, city, state) => {
    expect(await cityOf(city, state)).toBeNull()
  })

  it('has none online', async () => {
    expect(await cityOf('Chicago', 'IL', { isOnline: true })).toBeNull()
  })

  it('uses the map point only for an unknown place with a state', async () => {
    const point = { lat: 33.75, lng: -84.4 }
    expect(await cityOf('Cascade Heights', 'GA', { point })).toBe('atl')
    expect(await cityOf('Cascade Heights', null, { point })).toBeNull()
    expect(await cityOf('Columbus', 'GA', { point })).toBeNull()
  })

  it("can't tell when a read fails", async () => {
    h.citiesFail = true
    expect(await cityOf('Chicago', 'IL')).toBeUndefined()
    h.citiesFail = false
    h.placesFail = true
    expect(await cityOf('Decatur', 'GA')).toBeUndefined()
  })

  it('never reads a state out of an ordinary name', () => {
    expect(typedPlaces('Santa Fe', null)).toEqual([{ name: 'Santa Fe', state: null }])
  })
})

describe('saving an event', () => {
  const save = (fields: Record<string, string>) => {
    const f = new FormData()
    const all = { listing_id: 'e1', starts_at: '2027-03-05T19:00', venue_name: 'The Hall', ...fields }
    for (const [k, v] of Object.entries(all)) f.set(k, v)
    return updateEventDetailsAction(null, f)
  }
  const event = (city: { id: string; slug: string } | null) => ({
    id: 'e1',
    slug: 'jazz',
    status: 'published',
    entity_type: 'event',
    city_id: city?.id ?? null,
    cities: city ? { slug: city.slug } : null,
  })
  const inAtlanta = () => {
    h.listing = event({ id: 'atl', slug: 'atlanta-ga' })
    h.before = { is_online: false, city_text: 'Atlanta', state: 'GA' }
  }

  it('gives a city to an event that had none, even with nothing retyped', async () => {
    h.listing = event(null)
    h.before = { is_online: false, city_text: 'Chicago', state: 'IL' }
    expect(await save({ city_text: 'Chicago', state_text: 'IL' })).toEqual({ success: true })
    expect(h.updates).toEqual([{ location_type: 'physical', city_id: 'chi' }])
    expect(h.paths).toEqual(expect.arrayContaining(['/online/event/jazz', '/chicago-il/event/jazz']))
  })

  it('moves it, and refreshes both addresses', async () => {
    inAtlanta()
    await save({ city_text: 'Chicago', state_text: 'IL' })
    expect(h.updates).toEqual([{ location_type: 'physical', city_id: 'chi' }])
    expect(h.paths).toEqual(expect.arrayContaining(['/atlanta-ga/event/jazz', '/chicago-il/event/jazz']))
  })

  it('clears it when the event goes online', async () => {
    inAtlanta()
    await save({ is_online: 'true', city_text: 'Atlanta', state_text: 'GA' })
    expect(h.updates).toEqual([{ location_type: 'virtual', city_id: null }])
  })

  it('leaves a city our team set when the typed city is unchanged', async () => {
    h.listing = event({ id: 'atl', slug: 'atlanta-ga' })
    h.before = { is_online: false, city_text: null, state: null }
    await save({ venue_address: '9 Lantern St' })
    expect(h.updates).toEqual([{ location_type: 'physical' }])
  })

  it('keeps the city it has when the cities cannot be read', async () => {
    inAtlanta()
    h.citiesFail = true
    await save({ city_text: 'Chicago', state_text: 'IL' })
    expect(h.updates).toEqual([{ location_type: 'physical' }])
  })
})
