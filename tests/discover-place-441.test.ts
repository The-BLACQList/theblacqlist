import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isHowYouGetItOn } from '@/lib/listings/howYouGetIt'
import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  client: null as unknown,
  set: vi.fn(),
  revalidate: vi.fn(),
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ set: h.set, get: () => undefined }) }))
vi.mock('next/cache', () => ({ revalidatePath: h.revalidate }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => h.client }))

import { CookiePolicy } from '@/app/(public)/cookies/CookiePolicy'
import { PrivacyPolicy } from '@/app/(public)/privacy/PrivacyPolicy'
import { saveHomeCityIfNone } from '@/lib/account/homePlace'
import { pickDiscoverCityAction } from '@/lib/actions/discover/pickCity'
import { discoverForYouOn } from '@/lib/discover/flag'
import {
  activeCityBySlug,
  browsingAll,
  cityLabel,
  discoverPlace,
  locateCity,
  ONLINE_PLACES_HREF,
  type DiscoverCity,
} from '@/lib/discover/place'
import { COOKIE_POLICY_UPDATE, PRIVACY_PROVIDERS_UPDATE } from '@/lib/legal/policyUpdate'

const ATL: DiscoverCity = { name: 'Atlanta', slug: 'atlanta-ga', state_code: 'GA', lat: 33.749, lng: -84.388 }
const DC: DiscoverCity = { name: 'Washington', slug: 'washington-dc', state_code: 'DC', lat: 38.9072, lng: -77.0369 }
const cities = [ATL, DC]
const row = (c: DiscoverCity) => ({
  id: `id-${c.slug}`,
  name: c.name,
  slug: c.slug,
  latitude: c.lat,
  longitude: c.lng,
  states: { code: c.state_code },
})
const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')

beforeEach(() => {
  vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'true')
  vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'true')
  h.set.mockClear()
  h.revalidate.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

describe('the switch', () => {
  it('needs both switches on', () => {
    expect(discoverForYouOn()).toBe(true)
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'false')
    expect(discoverForYouOn()).toBe(false)
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'true')
    vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'false')
    expect(discoverForYouOn()).toBe(false)
  })
})

describe('which city', () => {
  it('uses the visit, then the home city, then none', () => {
    expect(discoverPlace({ cookie: DC.slug, home: ATL, cities })).toEqual({ city: DC, from: 'visit' })
    expect(discoverPlace({ cookie: undefined, home: ATL, cities })).toEqual({ city: ATL, from: 'home' })
    expect(discoverPlace({ cookie: undefined, home: null, cities })).toBeNull()
  })

  it('treats a bad or unknown slug as no city', () => {
    for (const bad of ['', 'nowhere-zz', 'ATLANTA-GA', '<script>', '__proto__']) {
      expect(discoverPlace({ cookie: bad, home: null, cities })).toBeNull()
      expect(discoverPlace({ cookie: bad, home: ATL, cities })?.city).toBe(ATL)
    }
    expect(activeCityBySlug({ slug: ATL.slug }, cities)).toBeNull()
  })

  it('says Washington, DC in full and other cities by name', () => {
    expect(cityLabel(DC)).toBe('Washington, DC')
    expect(cityLabel(ATL)).toBe('Atlanta')
  })
})

describe('Use My Location', () => {
  const answering = (lat: number, lng: number) => ({
    getCurrentPosition: (ok: PositionCallback) =>
      ok({ coords: { latitude: lat, longitude: lng } } as GeolocationPosition),
  })
  const failing = (code: number) => ({
    getCurrentPosition: (_ok: PositionCallback, no?: PositionErrorCallback | null) =>
      no?.({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: '' }),
  })

  it('finds the nearest city and rounds the point', async () => {
    expect(await locateCity(answering(33.77123, -84.29456), cities)).toEqual({
      status: 'found',
      city: ATL,
      point: { lat: 33.771, lng: -84.295 },
    })
  })

  it('says far, denied, unavailable or unsupported', async () => {
    expect(await locateCity(answering(47.6, -122.3), cities)).toEqual({ status: 'far' })
    expect(await locateCity(failing(1), cities)).toEqual({ status: 'denied' })
    expect(await locateCity(failing(2), cities)).toEqual({ status: 'unavailable' })
    expect(await locateCity(failing(3), cities)).toEqual({ status: 'unavailable' })
    expect(await locateCity(undefined, cities)).toEqual({ status: 'unsupported' })
  })

  it('is only ever asked for by a tap', () => {
    const dir = 'components/discovery/place'
    const files = [...readdirSync(path.resolve(process.cwd(), dir)).map((f) => `${dir}/${f}`), 'lib/discover/place.ts']
    for (const file of files) {
      const src = read(file)
      // An effect is how a page asks on load. Here they only move focus.
      for (const [effect] of src.matchAll(/useEffect\(\(\) => \{[\s\S]*?\n {2}\}, \[/g)) {
        expect(effect, file).toContain('.focus(')
        expect(effect, file).not.toMatch(/locat(e|eCity)\(|pick\(/)
      }
      expect(src.match(/useEffect\(/g)?.length ?? 0, file).toBe([...src.matchAll(/useEffect\(\(\) => \{[\s\S]*?\n {2}\}, \[/g)].length)
      expect(src, file).not.toContain('watchPosition')
      if (file !== 'lib/discover/place.ts') expect(src, file).not.toContain('getCurrentPosition')
    }
    expect(files.filter((f) => /locateCity\(/.test(read(f)))).toEqual([`${dir}/useCityPick.ts`, 'lib/discover/place.ts'])
    expect(read(`${dir}/CitySheet.tsx`)).toContain('onClick={locate}')
    expect(read(`${dir}/PickCityBox.tsx`)).toContain('onClick={() => !busy && void locate()}')
  })
})

describe('All Businesses', () => {
  it('is what plain Discover shows, and not a search, filter, sort or later page', () => {
    expect(browsingAll({})).toBe(true)
    expect(browsingAll({ page: '1' })).toBe(true)
    for (const params of [
      { q: 'coffee' },
      { sort: 'newest' },
      { page: '2' },
      { lat: '33.7', lng: '-84.4' },
      { category: 'food-drink' },
      { location_type: 'online_only' },
    ])
      expect(browsingAll(params), JSON.stringify(params)).toBe(false)
  })

  it('never reads the city: the cookie is used by the place line alone', () => {
    for (const file of ['app/(public)/discover/(index)/page.tsx', 'lib/listings/query.ts', 'lib/listings/discover-params.ts'])
      expect(read(file), file).not.toMatch(/bl_city|DISCOVER_CITY_COOKIE|discoverPlace\(/)
  })

  it('links the online answer to a filter Discover knows', () => {
    const types = new URL(ONLINE_PLACES_HREF, 'https://x.test').searchParams.get('location_type')
    expect(isHowYouGetItOn((types ?? '').split(','), 'online')).toBe(true)
  })
})

/** A signed-in or signed-out client whose tables answer as told. */
function clientFor(user: string | null, answer: (q: FakeQuery) => Answer | undefined) {
  const service = fakeService({ answer })
  h.client = { ...service.client, auth: { getUser: async () => ({ data: { user: user ? { id: user } : null } }) } }
  return service
}
const tables =
  (updated: unknown[], place: unknown = { geoid: '1304000' }) =>
  (q: FakeQuery): Answer | undefined => {
    if (q.table === 'cities') return { data: cities.map(row) }
    if (q.table === 'us_places') return { data: place }
    if (q.table === 'profiles') return { data: updated }
  }

describe('saving a pick', () => {
  it('sets one session cookie with the slug and nothing else', async () => {
    const service = clientFor(null, tables([]))
    expect(await pickDiscoverCityAction(ATL.slug, 'list')).toEqual({ success: true, home: null })
    expect(h.set).toHaveBeenCalledTimes(1)
    const [name, value, options] = h.set.mock.calls[0] ?? []
    expect([name, value]).toEqual(['bl_city', 'atlanta-ga'])
    expect(options).toMatchObject({ path: '/', sameSite: 'lax', httpOnly: true })
    expect(options).not.toHaveProperty('maxAge')
    expect(options).not.toHaveProperty('expires')
    expect(service.queries.some((q) => q.op !== 'select')).toBe(false)
  })

  it('refuses a slug that is not one of our cities, and does nothing with the switch off', async () => {
    clientFor(null, tables([]))
    expect(await pickDiscoverCityAction('nowhere-zz', 'list')).toHaveProperty('error')
    expect(await pickDiscoverCityAction({ slug: ATL.slug }, 'list')).toHaveProperty('error')
    expect(await pickDiscoverCityAction(ATL.slug, 'guess')).toHaveProperty('error')
    vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'false')
    expect(await pickDiscoverCityAction(ATL.slug, 'list')).toHaveProperty('error')
    expect(h.set).not.toHaveBeenCalled()
  })

  it('makes a listed pick the home city of a member who has none', async () => {
    clientFor('u1', tables([{ id: 'u1' }]))
    expect(await pickDiscoverCityAction(ATL.slug, 'list')).toEqual({ success: true, home: 'saved' })
    expect(h.revalidate).toHaveBeenCalledWith('/account')
  })

  it('leaves a home city alone, and never saves one from a location', async () => {
    clientFor('u1', tables([]))
    expect(await pickDiscoverCityAction(ATL.slug, 'list')).toEqual({ success: true, home: null })
    const located = clientFor('u1', tables([{ id: 'u1' }]))
    expect(await pickDiscoverCityAction(ATL.slug, 'location')).toEqual({ success: true, home: null })
    expect(located.queries.some((q) => q.table === 'profiles')).toBe(false)
    expect(h.revalidate).not.toHaveBeenCalled()
  })

  it('still uses the city when the home city could not be saved, and says so', async () => {
    clientFor('u1', tables([], null))
    expect(await pickDiscoverCityAction(ATL.slug, 'list')).toEqual({ success: true, home: 'failed' })
    expect(h.set).toHaveBeenCalledTimes(1)
  })

  it('checks "has no home" inside the write itself', async () => {
    const service = clientFor('u1', tables([{ id: 'u1' }]))
    const city = { ...ATL, id: 'id-atlanta-ga' }
    expect(await saveHomeCityIfNone(h.client as Parameters<typeof saveHomeCityIfNone>[0], 'u1', city)).toBe('saved')
    const write = service.queries.find((q) => q.op === 'update')
    expect(write?.values).toEqual({ home_place_geoid: '1304000', city_id: 'id-atlanta-ga' })
    expect(write?.filters).toEqual([
      ['eq', 'id', 'u1'],
      ['is', 'home_place_geoid', null],
      ['is', 'city_id', null],
    ])
  })
})

describe('the policies', () => {
  it('name the city pick and its cookie only while it is on', () => {
    // Both have moved on to a later date of their own (tickets 475 and 485).
    for (const [Policy, words, date] of [
      [PrivacyPolicy, 'The city you pick on Discover', PRIVACY_PROVIDERS_UPDATE.postedOnLabel],
      [CookiePolicy, 'bl_city', COOKIE_POLICY_UPDATE.postedOnLabel],
    ] as const) {
      const off = renderToStaticMarkup(createElement(Policy, { version: 'next' }))
      expect(off).not.toContain(words)
      expect(off).not.toContain('December 23, 2026')
      const on = renderToStaticMarkup(createElement(Policy, { version: 'next', discoverCity: true }))
      expect(on).toContain(words)
      expect(on).toContain(`Last updated: ${date}`)
    }
  })

  it('read the switch on all four pages', () => {
    for (const page of ['privacy', 'privacy/upcoming', 'cookies', 'cookies/upcoming'])
      expect(read(`app/(public)/${page}/page.tsx`)).toContain('discoverCity={discoverForYouOn()}')
  })
})
