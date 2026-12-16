// Ticket 380 (My Account H3): the member's home city.
//   * an exact name and state match wins, else the nearest within 60 miles
//   * saveHomePlace writes the place and the city (or none) and nothing for an unknown place
//   * homeCityFor reads city_id, else works out the nearest from the saved place

import { describe, expect, it } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'
import { HOME_CITY_MAX_MILES, homeCityFor, nearestActiveCity, saveHomePlace, type ActiveCity } from '@/lib/account/homePlace'

const ATL: ActiveCity = { id: 'atl', name: 'Atlanta', slug: 'atlanta', state_code: 'GA', lat: 33.749, lng: -84.388 }
const KC_MO: ActiveCity = { id: 'kcmo', name: 'Kansas City', slug: 'kansas-city', state_code: 'MO', lat: 39.0997, lng: -94.5786 }
const CITIES = [ATL, KC_MO]

const CITY_ROWS = CITIES.map((c) => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  latitude: c.lat,
  longitude: c.lng,
  states: { code: c.state_code },
}))

describe('nearestActiveCity', () => {
  it('maps a suburb to the nearest city', () => {
    expect(nearestActiveCity({ name: 'Decatur', state_code: 'GA', lat: 33.77, lng: -84.3 }, CITIES)?.id).toBe('atl')
  })

  it('gives none past 60 miles', () => {
    // Macon, GA is about 80 miles from Atlanta.
    expect(nearestActiveCity({ name: 'Macon', state_code: 'GA', lat: 32.84, lng: -83.63 }, CITIES)).toBeNull()
    expect(HOME_CITY_MAX_MILES).toBe(60)
  })

  it('takes the same name and state first, even when another city is nearer', () => {
    // Kansas City, KS sits across the river: not the same state, so the nearest wins.
    expect(nearestActiveCity({ name: 'Kansas City', state_code: 'KS', lat: 39.114, lng: -94.627 }, CITIES)?.id).toBe('kcmo')
    const twin: ActiveCity = { ...KC_MO, id: 'kcks', state_code: 'KS', lat: 39.3, lng: -94.9 }
    expect(nearestActiveCity({ name: 'Kansas City', state_code: 'KS', lat: 39.114, lng: -94.627 }, [KC_MO, twin])?.id).toBe(
      'kcks'
    )
  })
})

function client(tables: Partial<Record<string, Answer>>) {
  return fakeService({ answer: (q: FakeQuery) => (q.op === 'update' ? { data: null, error: null } : tables[q.table]) })
}

describe('saveHomePlace', () => {
  it('saves the place and the nearest city', async () => {
    const f = client({
      us_places: { data: { geoid: '1322052', label: 'Decatur, GA', name: 'Decatur', state_code: 'GA', lat: 33.77, lng: -84.3 } },
      cities: { data: CITY_ROWS },
    })
    const r = await saveHomePlace(f.client as never, 'u1', '1322052')
    expect(r).toEqual({ ok: true, placeLabel: 'Decatur, GA', city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' } })
    const write = f.queries.find((q) => q.op === 'update')
    expect(write?.values).toEqual({ home_place_geoid: '1322052', city_id: 'atl' })
  })

  it('clears the city for a place far from ours', async () => {
    const f = client({
      us_places: { data: { geoid: '1349000', label: 'Macon, GA', name: 'Macon', state_code: 'GA', lat: 32.84, lng: -83.63 } },
      cities: { data: CITY_ROWS },
    })
    const r = await saveHomePlace(f.client as never, 'u1', '1349000')
    expect(r).toEqual({ ok: true, placeLabel: 'Macon, GA', city: null })
    expect(f.queries.find((q) => q.op === 'update')?.values).toEqual({ home_place_geoid: '1349000', city_id: null })
  })

  it('writes nothing for an unknown place or a failed city read', async () => {
    const unknown = client({ us_places: { data: null }, cities: { data: CITY_ROWS } })
    expect(await saveHomePlace(unknown.client as never, 'u1', '9999999')).toEqual({ ok: false, reason: 'unknown_place' })
    const broken = client({
      us_places: { data: { geoid: '1322052', label: 'Decatur, GA', name: 'Decatur', state_code: 'GA', lat: 33.77, lng: -84.3 } },
      cities: { error: { code: 'XX' } },
    })
    expect(await saveHomePlace(broken.client as never, 'u1', '1322052')).toEqual({ ok: false, reason: 'read_failed' })
    expect([...unknown.queries, ...broken.queries].some((q) => q.op === 'update')).toBe(false)
  })
})

describe('homeCityFor', () => {
  it('reads the saved city', async () => {
    const f = client({
      profiles: { data: { city_id: 'atl', home_place_geoid: '1304000', cities: { id: 'atl', name: 'Atlanta', slug: 'atlanta' } } },
    })
    expect(await homeCityFor(f.client as never, 'u1')).toEqual({
      hasPlace: true,
      city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' },
    })
    expect(f.queries.some((q) => q.table === 'cities')).toBe(false)
  })

  it('works out the city from the place for accounts saved before 380, writing nothing', async () => {
    const f = client({
      profiles: { data: { city_id: null, home_place_geoid: '1322052', cities: null } },
      us_places: { data: { geoid: '1322052', label: 'Decatur, GA', name: 'Decatur', state_code: 'GA', lat: 33.77, lng: -84.3 } },
      cities: { data: CITY_ROWS },
    })
    expect((await homeCityFor(f.client as never, 'u1')).city?.id).toBe('atl')
    expect(f.queries.some((q) => q.op === 'update')).toBe(false)
  })

  it('says when no place is saved, and fails quiet', async () => {
    const none = client({ profiles: { data: { city_id: null, home_place_geoid: null, cities: null } } })
    expect(await homeCityFor(none.client as never, 'u1')).toEqual({ hasPlace: false, city: null })
    const broken = client({ profiles: { error: { code: 'XX' } } })
    expect(await homeCityFor(broken.client as never, 'u1')).toEqual({ hasPlace: false, city: null })
  })
})
