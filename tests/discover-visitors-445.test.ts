import { readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const at = vi.hoisted(() => ({
  jar: [] as { name: string; value: string }[],
  user: null as { id: string; user_metadata: object } | null,
  cities: [] as unknown[] | null,
  home: { hasPlace: false, city: null } as unknown,
  census: null as unknown,
}))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => at.jar, get: (n: string) => at.jar.find((c) => c.name === n) }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => '/discover',
  useSearchParams: () => new URLSearchParams(),
  unstable_rethrow: () => {},
}))
vi.mock('@/lib/actions/discover/pickCity', () => ({ pickDiscoverCityAction: async () => ({ home: 'visitor' }) }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: at.user } }) } }),
}))
vi.mock('@/lib/account/memberReads', () => ({ memberHome: async () => at.home }))
vi.mock('@/lib/account/homePlace', async (original) => ({
  ...(await original<object>()),
  loadActiveCities: async () => at.cities,
  censusPlaceOf: async () => {
    if (at.census instanceof Error) throw at.census
    return at.census
  },
}))

import { PersonTop, PersonTopLoading } from '@/components/discovery/PersonTop'
import { PickCityBox } from '@/components/discovery/place/PickCityBox'
import { PickCityFrame } from '@/components/discovery/place/PickCityFrame'
import { DiscoverRows, LoadingRows } from '@/components/discovery/rows/DiscoverRows'
import { homePlaceToOffer } from '@/lib/discover/person'
import { citiesToAsk, type DiscoverCity } from '@/lib/discover/place'

// Ticket 445: what a visitor gets on Discover.

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')
const city = (name: string, slug: string, state_code: string) => ({ id: slug, name, slug, state_code, lat: 1, lng: 1 })
const ALL = [
  city('Atlanta', 'atlanta-ga', 'GA'),
  city('Baltimore', 'baltimore-md', 'MD'),
  city('Chicago', 'chicago-il', 'IL'),
  city('Houston', 'houston-tx', 'TX'),
  city('Washington', 'washington-dc', 'DC'),
]
const cities = ALL as DiscoverCity[]
const bar = (categories: boolean) => createElement('i', null, `bar ${categories}`)

/** Every component named somewhere in a tree of elements, without running them. */
function names(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(names)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  const own = typeof node.type === 'function' ? [node.type.name] : []
  return [...own, ...names(node.props.children)]
}

beforeEach(() => {
  at.jar = []
  at.user = null
  at.cities = ALL
  at.home = { hasPlace: false, city: null }
  at.census = { geoid: '1304000', label: 'Atlanta, GA' }
})

describe('the cities asked first', () => {
  it('are four of our fullest, in that order', () => {
    expect(citiesToAsk(cities).map((c) => c.slug)).toEqual(['atlanta-ga', 'washington-dc', 'houston-tx', 'chicago-il'])
  })
  it('fill up by name when one of them isn’t open, and never repeat', () => {
    const open = cities.filter((c) => c.slug !== 'houston-tx')
    expect(citiesToAsk(open).map((c) => c.slug)).toEqual(['atlanta-ga', 'washington-dc', 'chicago-il', 'baltimore-md'])
    expect(citiesToAsk(cities.slice(0, 1))).toHaveLength(1)
  })
})

describe('Pick Your City', () => {
  it('asks one question, with four cities, the rest, and their location', () => {
    const html = renderToStaticMarkup(createElement(PickCityBox, { cities }))
    expect(html).toContain('Pick Your City')
    for (const name of ['Atlanta', 'Washington, DC', 'Houston', 'Chicago', 'More Cities', 'Use My Location']) {
      expect(html).toContain(name)
    }
    expect(html).not.toContain('Baltimore')
  })
  it('keeps its loading shapes from screen readers', () => {
    const html = renderToStaticMarkup(createElement(PickCityFrame))
    expect(html).not.toContain('<button')
    expect(html.indexOf('aria-hidden="true"')).toBeLessThan(html.indexOf('Atlanta'))
  })
})

describe('the top of Discover, signed out', () => {
  it('asks for a city while there is none', async () => {
    expect(names(await PersonTop({ bar, browsing: true }))).toContain('PickCityBox')
    expect(names(await PersonTopLoading({ bar, browsing: true }))).toContain('PickCityFrame')
  })
  it('shows the place line once there is one', async () => {
    at.jar = [{ name: 'bl_city', value: 'atlanta-ga' }]
    for (const top of [await PersonTop({ bar, browsing: true }), await PersonTopLoading({ bar, browsing: true })]) {
      expect(names(top).join()).not.toContain('PickCity')
    }
  })
  it('doesn’t ask in the middle of a search or filter', async () => {
    for (const top of [await PersonTop({ bar, browsing: false }), await PersonTopLoading({ bar, browsing: false })]) {
      expect(names(top).join()).not.toContain('PickCity')
    }
  })
  it('asks again when the cookie holds no city of ours, and never when the cities can’t be read', async () => {
    at.jar = [{ name: 'bl_city', value: 'nowhere' }]
    expect(names(await PersonTop({ bar, browsing: true }))).toContain('PickCityBox')
    at.cities = null
    expect(names(await PersonTop({ bar, browsing: true })).join()).not.toContain('PickCity')
  })
  it('never gives a member the box', async () => {
    at.user = { id: 'u1', user_metadata: {} }
    expect(names(await PersonTop({ bar, browsing: true })).join()).not.toContain('PickCity')
  })
})

describe('the sign-up line', () => {
  it('comes once, after a visitor’s rows, and brings them back to Discover', () => {
    const html = renderToStaticMarkup(createElement(LoadingRows, { kinds: ['city', 'new'], signUp: true }))
    expect(html.match(/data-sign-up-line/g)).toHaveLength(1)
    expect(html).toContain('href="/sign-up?next=/discover"')
    expect(html.indexOf('data-sign-up-line')).toBeLessThan(html.indexOf('id="all-businesses"'))
  })
  it('isn’t there without rows, or for a member', () => {
    expect(DiscoverRows({ rows: [], mapViewHref: '/map', signUp: true })).toBeNull()
    expect(renderToStaticMarkup(createElement(LoadingRows, { kinds: [], signUp: true }))).toBe('')
    expect(renderToStaticMarkup(createElement(LoadingRows, { kinds: ['city'], signUp: false }))).not.toContain('/sign-up')
  })
})

describe('the home city offered at sign-up', () => {
  const place = { geoid: '1304000', label: 'Atlanta, GA' }
  beforeEach(() => {
    at.jar = [{ name: 'bl_city', value: 'atlanta-ga' }]
    at.user = { id: 'u1', user_metadata: {} }
  })
  it('is the one they picked on Discover', async () => {
    expect(await homePlaceToOffer()).toEqual(place)
  })
  it('is nothing without a pick, an account, or a city of ours', async () => {
    at.jar = []
    expect(await homePlaceToOffer()).toBeNull()
    at.jar = [{ name: 'bl_city', value: 'nowhere' }]
    expect(await homePlaceToOffer()).toBeNull()
    at.jar = [{ name: 'bl_city', value: 'atlanta-ga' }]
    at.user = null
    expect(await homePlaceToOffer()).toBeNull()
  })
  it('never replaces a home they have', async () => {
    at.home = { hasPlace: true, city: null }
    expect(await homePlaceToOffer()).toBeNull()
  })
  it('is nothing when it can’t be read, so sign-up still opens', async () => {
    at.census = null
    expect(await homePlaceToOffer()).toBeNull()
    at.census = new Error('down')
    expect(await homePlaceToOffer()).toBeNull()
  })
  it('is only read with the switch on, and only fills in the field', () => {
    expect(read('app/onboarding/page.tsx')).toContain('forYou ? await homePlaceToOffer() : null')
    expect(read('app/onboarding/_components/OnboardingFlow.tsx')).toMatch(/useState<[^>]*>\(pickedPlace\)/)
  })
})
