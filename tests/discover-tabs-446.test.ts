import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

const at = vi.hoisted(() => ({
  jar: [] as { name: string; value: string }[],
  cities: [] as unknown,
  client: null as unknown,
  cards: null as null | string[],
  query: '',
}))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => at.jar, get: (n: string) => at.jar.find((c) => c.name === n) }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => '/discover',
  useSearchParams: () => new URLSearchParams(at.query),
  unstable_rethrow: () => {},
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => at.client }))
vi.mock('@/lib/account/homePlace', async (original) => ({
  ...(await original<object>()),
  loadActiveCities: async () => {
    if (at.cities instanceof Error) throw at.cities
    return at.cities
  },
}))
vi.mock('@/lib/listings/query', () => ({
  LISTINGS_PAGE_SIZE: 24,
  loadListingsByIds: async (ids: string[]) => (at.cards ?? ids).map((id) => ({ id })),
}))

import HowRankingWorksPage from '@/app/(public)/how-ranking-works/page'
import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { SortMenu } from '@/components/discovery/SortMenu'
import { eventsOnPage, orderEvents, type EventInOrder } from '@/lib/discover/events'
import { loadEventsInOrder } from '@/lib/discover/eventsData'
import { guessRowKinds, mapOpeningCity } from '@/lib/discover/person'
import { composeCreatorsRow } from '@/lib/discover/rows'
import { loadCreatorRows } from '@/lib/discover/rowsData'
import { mapOpensOnCity } from '@/lib/map/urlFilters'
import type { DiscoveryEntity } from '@/types'

// Ticket 446: the city on Creators, Events and the map.

const NOW = new Date('2026-12-22T15:00:00Z')
const event = (listingId: string, cityId: string | null, startsAt: string | null, endsAt: string | null = null): EventInOrder => ({
  listingId,
  cityId,
  startsAt,
  endsAt,
})
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString()

function useDatabase(answer: (q: FakeQuery) => Answer | undefined = () => undefined) {
  const fake = fakeService({ answer })
  at.client = { ...fake.client, auth: { getUser: async () => ({ data: { user: null } }) } }
  return fake
}
const inAtlanta = () => {
  at.jar = [{ name: 'bl_city', value: 'atlanta-ga' }]
}

beforeEach(() => {
  at.jar = []
  at.cities = [{ id: 'atl', name: 'Atlanta', slug: 'atlanta-ga', state_code: 'GA', lat: 33.7, lng: -84.4 }]
  at.cards = null
  at.query = ''
  useDatabase()
})

describe('the order of events', () => {
  const events = [
    event('chi-late', 'chi', day(9)),
    event('atl-late', 'atl', day(8)),
    event('no-date', 'chi', null),
    event('chi-soon', 'chi', day(1)),
    event('atl-soon', 'atl', day(5)),
    event('over', 'atl', day(-9), day(-8)),
    event('going-on', 'chi', day(-2), day(1)),
  ]
  it('puts their city first by date, then the rest by date, with no past ones', () => {
    expect(orderEvents(events, 'atl', NOW)).toEqual({
      ids: ['atl-soon', 'atl-late', 'going-on', 'chi-soon', 'chi-late', 'no-date'],
      inCity: 2,
    })
  })
  it('is by date alone with no city', () => {
    expect(orderEvents(events, null, NOW)).toEqual({
      ids: ['going-on', 'chi-soon', 'atl-soon', 'atl-late', 'chi-late', 'no-date'],
      inCity: 0,
    })
  })
  it('doesn’t count an event with no city as in theirs', () => {
    expect(orderEvents([event('online', null, day(1))], null, NOW).inCity).toBe(0)
  })
  it('settles a tie the same way every time', () => {
    const tie = [event('b', null, day(1)), event('a', null, day(1)), event('d', null, null), event('c', null, null)]
    expect(orderEvents(tie, null, NOW).ids).toEqual(['a', 'b', 'c', 'd'])
    expect(orderEvents([...tie].reverse(), null, NOW).ids).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('a page of events', () => {
  const order = { ids: Array.from({ length: 11 }, (_, i) => `e${i}`), inCity: 6 }
  const pages = [1, 2, 3, 4].map((p) => eventsOnPage(order, p, 4, 'Atlanta'))
  it('never repeats or skips one', () => {
    expect(pages.flatMap((p) => p.ids)).toEqual(order.ids)
    for (const p of pages) expect(p.groups.flatMap((g) => g.ids)).toEqual(p.ids)
  })
  it('has each heading only where some of its events are', () => {
    expect(pages.map((p) => p.groups.map((g) => g.heading))).toEqual([
      ['Events in Atlanta'],
      ['Events in Atlanta', 'More Events'],
      ['More Events'],
      [],
    ])
  })
  it('has no headings with no city, none in the city, or all of them in it', () => {
    expect(eventsOnPage(order, 1, 4, null).groups).toEqual([])
    expect(eventsOnPage({ ...order, inCity: 0 }, 1, 4, 'Atlanta').groups).toEqual([])
    expect(eventsOnPage({ ...order, inCity: 11 }, 1, 4, 'Atlanta').groups).toEqual([])
  })
})

describe('loadEventsInOrder', () => {
  const rows = [
    { id: 'chi', city_id: 'chi', listing_details_event: { starts_at: day(1), ends_at: null } },
    { id: 'atl', city_id: 'atl', listing_details_event: [{ starts_at: day(5), ends_at: null }] },
    { id: 'old', city_id: 'atl', listing_details_event: { starts_at: day(-5), ends_at: null } },
  ]
  const answer = (q: FakeQuery) => (q.table === 'listings' ? { data: rows } : undefined)

  it('gives their city’s events first, and counts only coming ones', async () => {
    inAtlanta()
    const fake = useDatabase(answer)
    const page = await loadEventsInOrder(1, NOW)
    expect(page?.entities.map((e) => e.id)).toEqual(['atl', 'chi'])
    expect([...(page?.ids ?? [])]).toEqual(['atl', 'chi'])
    expect(page?.groups.map((g) => g.heading)).toEqual(['Events in Atlanta', 'More Events'])
    const read = fake.queries.find((q) => q.table === 'listings')
    expect(read?.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'status', 'published'],
        ['eq', 'flag_status', 'none'],
        ['eq', 'discover_hold', false],
        ['is', 'deleted_at', null],
      ])
    )
    expect(read?.cols).not.toMatch(/plan|featured|sponsor/i)
  })
  it('still goes by date when their city can’t be read', async () => {
    inAtlanta()
    at.cities = new Error('down')
    useDatabase(answer)
    const page = await loadEventsInOrder(1, NOW)
    expect(page?.entities.map((e) => e.id)).toEqual(['chi', 'atl'])
    expect(page?.groups).toEqual([])
  })
  it('gives nothing, so the tab stays as it was, when the events or their cards can’t be read', async () => {
    useDatabase(() => ({ error: { message: 'down' } }))
    expect(await loadEventsInOrder(1, NOW)).toBeNull()
    useDatabase(answer)
    at.cards = []
    expect(await loadEventsInOrder(1, NOW)).toBeNull()
  })
  it('is an empty page, not a failure, with no coming events', async () => {
    useDatabase(() => ({ data: [] }))
    expect(await loadEventsInOrder(1, NOW)).toEqual({ entities: [], ids: new Set(), groups: [] })
  })
})

describe('Creators in {City}', () => {
  const creators = ['a', 'b', 'c', 'd', 'e'].map((listingId) => ({ listingId, categoryId: null, publishedAt: null }))
  const row = (n: number, saved: string[] = []) =>
    composeCreatorsRow({
      seed: 's',
      city: { name: 'Atlanta', slug: 'atlanta-ga' },
      savedIds: new Set(saved),
      creators: creators.slice(0, n),
    })
  it('needs three', () => {
    expect(row(2)).toBeNull()
    expect(row(3)?.places).toHaveLength(3)
    expect(row(3, ['a'])).toBeNull()
  })
  it('shows four at most, never a saved one, with no reasons', () => {
    const r = row(5, ['b'])
    expect(r?.places.map((p) => p.listingId).sort()).toEqual(['a', 'c', 'd', 'e'])
    expect(r).toMatchObject({ kind: 'creators', heading: 'Creators in Atlanta', line: null })
    expect(r?.seeAllHref).toBe('/discover/atlanta-ga?tab=creators')
    expect(r?.places.every((p) => !('reason' in p) || p.reason == null)).toBe(true)
  })

  const city = { id: 'atl', name: 'Atlanta', slug: 'atlanta-ga' }
  const answer = (q: FakeQuery) => {
    if (q.table === 'categories') return { data: [{ id: 'photo', slug: 'photography-videography', parent_id: null }] }
    if (q.table === 'listings') return { data: creators.map((c) => ({ id: c.listingId, category_id: null, published_at: null })) }
    return { data: [] }
  }
  it('reads what the Creators tab lists, in that city only', async () => {
    const fake = useDatabase(answer)
    expect(await loadCreatorRows(at.client as never, { userId: null, city }, NOW)).toHaveLength(1)
    const read = fake.queries.find((q) => q.table === 'listings')
    expect(read?.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'city_id', 'atl'],
        ['eq', 'flag_status', 'none'],
        ['or', '', 'entity_type.eq.creator,category_id.in.(photo)'],
      ])
    )
  })
  it('reads nothing with no city, and gives nothing when a read fails', async () => {
    const fake = useDatabase(answer)
    expect(await loadCreatorRows(at.client as never, { userId: null, city: null }, NOW)).toEqual([])
    expect(fake.queries).toEqual([])
    useDatabase((q) => (q.table === 'listings' ? { error: { message: 'down' } } : answer(q)))
    expect(await loadCreatorRows(at.client as never, { userId: null, city }, NOW)).toEqual([])
  })
  it('is drawn while loading only once a city was picked', async () => {
    expect(await guessRowKinds('creators')).toEqual([])
    at.jar = [{ name: 'sb-abc-auth-token.0', value: 'x' }]
    expect(await guessRowKinds('creators')).toEqual([])
    inAtlanta()
    expect(await guessRowKinds('creators')).toEqual(['creators'])
  })
})

describe('where the map opens', () => {
  it('is up to their city only on a bare map or its Businesses tab', () => {
    for (const q of ['', 'tab=businesses', 'q=', 'q=&tab=businesses', 'tab=not-a-tab']) expect(mapOpensOnCity(new URLSearchParams(q)), q).toBe(true)
  })
  it('is what the address says for anything else', () => {
    for (const q of [
      'q=brunch',
      'city=chicago',
      'category=food-dining',
      'lat=1&lng=2&radius=10',
      'focus=abc',
      'cue=abc',
      'tab=events',
      'tab=creators',
      'list=1',
      'sort=newest',
    ])
      expect(mapOpensOnCity(new URLSearchParams(q)), q).toBe(false)
  })
  it('gives the city’s own point, and nothing about the person', async () => {
    inAtlanta()
    expect(await mapOpeningCity()).toEqual({ slug: 'atlanta-ga', center: [-84.4, 33.7] })
  })
  it('gives nothing with no city, a city with no point, or a failed read', async () => {
    expect(await mapOpeningCity()).toBeNull()
    inAtlanta()
    at.cities = [{ id: 'atl', name: 'Atlanta', slug: 'atlanta-ga', state_code: 'GA', lat: null, lng: null }]
    expect(await mapOpeningCity()).toBeNull()
    at.cities = new Error('down')
    expect(await mapOpeningCity()).toBeNull()
  })
})

describe('the Events list', () => {
  const card = (id: string) =>
    ({ id, slug: id, name: `Event ${id}`, entity_type: 'event', trust_tier: 'unclaimed' }) as unknown as DiscoveryEntity
  const grid = (groups?: { heading: string; ids: string[] }[]) =>
    renderToStaticMarkup(
      createElement(DiscoveryGrid, { entities: ['paid', 'x', 'y'].map(card), total: 3, refresh: true, tab: 'events', groups })
    )
  it('has the paid slot, then each heading with its events', () => {
    const html = grid([
      { heading: 'Events in Atlanta', ids: ['x'] },
      { heading: 'More Events', ids: ['y'] },
    ])
    const order = ['Event paid', '>Events in Atlanta</h2>', 'Event x', '>More Events</h2>', 'Event y'].map((t) => html.indexOf(t))
    expect(order.every((n) => n >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
  it('is one plain grid without them', () => {
    expect(grid()).toBe(grid([]))
    expect(grid()).not.toContain('events-group')
  })
  it('names its first sort choice for what it does', () => {
    const menu = (props: object) => renderToStaticMarkup(createElement(SortMenu, { refresh: true, ...props }))
    expect(menu({ byDate: true })).toContain('Soonest')
    expect(menu({})).toContain('Best Match')
    at.query = 'sort=newest'
    expect(menu({ byDate: true })).not.toContain('Soonest')
  })
})

describe('How Ranking Works', () => {
  it('says how Events are ordered only while that is on', () => {
    const page = () => renderToStaticMarkup(createElement(HowRankingWorksPage))
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'true')
    vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'true')
    expect(page()).toContain('events go by date, soonest first')
    vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'false')
    expect(page()).not.toContain('events go by date, soonest first')
    vi.unstubAllEnvs()
  })
})
