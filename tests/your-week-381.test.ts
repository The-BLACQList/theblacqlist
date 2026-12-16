// Ticket 381 (My Account H4): This Week Near You.
//   * the week runs from now to next Monday, local, across zones and DST
//   * ISO weeks hold at the year boundary
//   * the ladder: city events, then posts and deals, then new; Featured when the city is quiet
//   * interests and saves reorder, never hide
//   * One Business to Know is fixed for the week and never one they saved
//   * one card per business, three cards at most
//   * loadYourWeek reads the member's city and stays quiet when a read fails

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'
import {
  composeWeek,
  isoWeekOf,
  pickBusiness,
  rankRung,
  seededIndex,
  WEEK_CARDS,
  weekWindow,
  type WeekCard,
  type WeekInput,
} from '@/lib/account/yourWeek'
import { lastFullWeekStart } from '@/lib/featured/buckets'

const flags = vi.hoisted(() => ({ coupons: false, happeningNow: true }))
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isFeatureEnabled: (k: string) => Boolean((flags as Record<string, boolean>)[k]),
}))
const feed = vi.hoisted(() => ({ posts: [] as unknown[] }))
vi.mock('@/lib/listings/happeningNowFeed', () => ({ loadHappeningNowFeed: async () => feed.posts }))

import { loadYourWeek } from '@/lib/account/yourWeekData'

// ─── Time ────────────────────────────────────────────────────────────────────

describe('weekWindow', () => {
  it('runs from now to the start of next Monday in Eastern', () => {
    // Thursday Dec 17, 2026, noon Eastern.
    const w = weekWindow(new Date('2026-12-17T17:00:00Z'), 'America/New_York')
    expect(w.until).toBe('2026-12-21T05:00:00.000Z')
    expect(w.label).toBe('Thu, Dec 17 to Sun, Dec 20')
    expect(w.isoWeek).toBe('2026-W51')
  })

  it('uses the member’s own zone for the day and the Monday', () => {
    // 06:00 UTC Thursday is still Wednesday night in Los Angeles.
    const w = weekWindow(new Date('2026-12-17T06:00:00Z'), 'America/Los_Angeles')
    expect(w.until).toBe('2026-12-21T08:00:00.000Z')
    expect(w.label).toBe('Wed, Dec 16 to Sun, Dec 20')
  })

  it('on Sunday the week is just today; on Monday it is the whole week', () => {
    const sun = weekWindow(new Date('2026-12-20T17:00:00Z'), 'America/New_York')
    expect(sun.until).toBe('2026-12-21T05:00:00.000Z')
    expect(sun.label).toBe('Sun, Dec 20')
    const mon = weekWindow(new Date('2026-12-14T15:00:00Z'), 'America/New_York')
    expect(mon.until).toBe('2026-12-21T05:00:00.000Z')
    expect(mon.label).toBe('Mon, Dec 14 to Sun, Dec 20')
  })

  it('holds across the fall-back and spring-forward changes', () => {
    // Clocks fall back Sun Nov 1, 2026: Monday midnight is EST (UTC-5).
    expect(weekWindow(new Date('2026-10-31T16:00:00Z'), 'America/New_York').until).toBe('2026-11-02T05:00:00.000Z')
    expect(weekWindow(new Date('2026-10-31T16:00:00Z'), 'America/New_York').label).toBe('Sat, Oct 31 to Sun, Nov 1')
    // Clocks spring forward Sun Mar 14, 2027: Monday midnight is EDT (UTC-4).
    expect(weekWindow(new Date('2027-03-12T17:00:00Z'), 'America/New_York').until).toBe('2027-03-15T04:00:00.000Z')
  })

  it('falls back to Eastern for an unknown zone', () => {
    expect(weekWindow(new Date('2026-12-17T17:00:00Z'), 'Not/AZone').until).toBe('2026-12-21T05:00:00.000Z')
    expect(weekWindow(new Date('2026-12-17T17:00:00Z'), null).until).toBe('2026-12-21T05:00:00.000Z')
  })
})

describe('isoWeekOf', () => {
  it('puts the days around New Year in the right ISO year', () => {
    expect(isoWeekOf('2027-01-01')).toBe('2026-W53')
    expect(isoWeekOf('2027-01-04')).toBe('2027-W01')
    expect(isoWeekOf('2024-12-30')).toBe('2025-W01')
    expect(isoWeekOf('2026-12-14')).toBe('2026-W51')
  })
})

// ─── Compose ─────────────────────────────────────────────────────────────────

const CITY = { id: 'atl', name: 'Atlanta', slug: 'atlanta' }
const WINDOW = weekWindow(new Date('2026-12-17T17:00:00Z'), 'America/New_York')

function mk(kind: WeekCard['kind'], listingId: string, extra: Partial<WeekCard> = {}): WeekCard {
  return {
    key: `${kind}:${listingId}`,
    kind,
    title: `${kind} ${listingId}`,
    byline: null,
    href: `/atlanta/business/${listingId}`,
    imageSrc: null,
    listingId,
    listingName: listingId,
    categoryId: null,
    categoryName: null,
    sortAt: 0,
    ...extra,
  }
}

function input(over: Partial<WeekInput> = {}): WeekInput {
  return {
    userId: 'u1',
    city: CITY,
    hasPlace: true,
    window: WINDOW,
    events: [],
    posts: [],
    deals: [],
    fresh: [],
    featured: [],
    savedIds: new Set(),
    interestCategoryIds: new Set(),
    ...over,
  }
}

describe('composeWeek', () => {
  it('leads with city events, then posts and deals', () => {
    const week = composeWeek(
      input({
        events: [mk('event', 'e1', { sortAt: 2 }), mk('event', 'e2', { sortAt: 1 })],
        posts: [mk('post', 'p1')],
      })
    )
    expect(week.rung).toBe('city')
    expect(week.hero?.key).toBe('event:e2')
    expect([week.hero, ...week.more].map((c) => c?.key)).toEqual(['event:e2', 'event:e1', 'post:p1'])
  })

  it('uses new businesses when the city has no events, posts or deals', () => {
    const week = composeWeek(input({ fresh: [mk('new', 'n1')] }))
    expect(week.rung).toBe('new')
    expect(week.hero?.listingId).toBe('n1')
  })

  it('falls to last week’s Featured when the city is quiet, and with no city at all', () => {
    const featured = [{ ...mk('featured', 'f1'), cityId: 'kc' }]
    expect(composeWeek(input({ featured })).rung).toBe('featured')
    const none = composeWeek(input({ city: null, featured }))
    expect(none.rung).toBe('featured')
    expect(none.hero).not.toBeNull()
  })

  it('is empty with nothing anywhere', () => {
    const week = composeWeek(input())
    expect(week.rung).toBe('empty')
    expect(week.hero).toBeNull()
    expect(week.more).toEqual([])
  })

  it('shows one card per business and three at most', () => {
    const week = composeWeek(
      input({
        events: [mk('event', 'a'), mk('event', 'b')],
        posts: [mk('post', 'a'), mk('post', 'c'), mk('post', 'd')],
      })
    )
    const cards = [week.hero, ...week.more]
    expect(cards).toHaveLength(WEEK_CARDS)
    expect(new Set(cards.map((c) => c?.listingId)).size).toBe(cards.length)
  })

  it('ends with One Business to Know and keeps that business out of the other cards', () => {
    const week = composeWeek(
      input({ events: [mk('event', 'n1'), mk('event', 'e2'), mk('event', 'e3')], fresh: [mk('new', 'n1')] })
    )
    const cards = [week.hero, ...week.more]
    expect(cards.at(-1)?.kind).toBe('pick')
    expect(cards.at(-1)?.listingId).toBe('n1')
    expect(cards.filter((c) => c?.listingId === 'n1')).toHaveLength(1)
  })
})

describe('rankRung', () => {
  it('puts interests first, then saves, and drops nothing', () => {
    const cards = [
      mk('event', 'plain', { sortAt: 1 }),
      mk('event', 'saved', { sortAt: 2 }),
      mk('event', 'liked', { sortAt: 3, categoryId: 'food' }),
    ]
    const ranked = rankRung(cards, { savedIds: new Set(['saved']), interestCategoryIds: new Set(['food']) })
    expect(ranked.map((c) => c.listingId)).toEqual(['liked', 'saved', 'plain'])
  })
})

describe('pickBusiness', () => {
  const pool = {
    fresh: [mk('new', 'n1'), mk('new', 'n2'), mk('new', 'n3'), mk('new', 'n4')],
    featured: [{ ...mk('featured', 'f-local'), cityId: 'atl' }, { ...mk('featured', 'f-far'), cityId: 'kc' }],
  }

  it('is the same all week for a member, whatever order the reads come back in', () => {
    const a = pickBusiness(input(pool))
    const b = pickBusiness(input({ ...pool, fresh: [...pool.fresh].reverse() }))
    expect(a?.listingId).toBe(b?.listingId)
    expect(a?.kind).toBe('pick')
    // Local only: Featured from another city stays out while the city has some.
    expect(a?.listingId).not.toBe('f-far')
  })

  it('changes with the week', () => {
    const weeks = ['2026-W50', '2026-W51', '2026-W52', '2026-W53', '2027-W01', '2027-W02']
    const picks = new Set(weeks.map((isoWeek) => pickBusiness(input({ ...pool, window: { ...WINDOW, isoWeek } }))?.listingId))
    expect(picks.size).toBeGreaterThan(1)
  })

  it('never picks a business the member saved', () => {
    const saved = new Set(['n1', 'n2', 'n3', 'f-local'])
    expect(pickBusiness(input({ ...pool, savedIds: saved }))?.listingId).toBe('n4')
  })

  it('reaches for Featured anywhere when nothing local is left, and gives none when all are saved', () => {
    expect(pickBusiness(input({ city: null, featured: pool.featured }))).not.toBeNull()
    expect(pickBusiness(input({ featured: pool.featured, savedIds: new Set(['f-local', 'f-far']) }))).toBeNull()
  })

  it('seededIndex stays in range and is stable', () => {
    expect(seededIndex('u1:2026-W51', 5)).toBe(seededIndex('u1:2026-W51', 5))
    expect(seededIndex('x', 0)).toBe(-1)
    for (const s of ['a', 'b', 'c', 'u1:2027-W01']) expect(seededIndex(s, 3)).toBeLessThan(3)
  })
})

// ─── loadYourWeek ────────────────────────────────────────────────────────────

const listing = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Biz ${id}`,
  slug: id,
  entity_type: 'business',
  tier: 'free',
  cover_image_path: null,
  category_id: 'food',
  city_id: 'atl',
  categories: { name: 'Food' },
  cities: { slug: 'atlanta' },
  ...extra,
})

describe('loadYourWeek', () => {
  beforeEach(() => {
    flags.coupons = false
    feed.posts = []
  })

  const NOW = new Date('2026-12-17T17:00:00Z')

  function service(over: (q: FakeQuery) => Answer | undefined = () => undefined) {
    return fakeService({
      answer: (q) => {
        const o = over(q)
        if (o) return o
        if (q.table === 'profiles') return { data: { city_id: 'atl', home_place_geoid: '1304000', cities: CITY } }
        if (q.table === 'notification_prefs') return { data: { timezone: 'America/New_York' } }
        if (q.table === 'listing_details_event')
          return { data: [{ starts_at: '2026-12-19T00:00:00Z', listings: listing('ev1', { entity_type: 'event' }) }] }
        if (q.table === 'listings') return { data: [{ ...listing('new1'), published_at: '2026-12-10T00:00:00Z' }] }
        if (q.table === 'featured_awards') return { data: [{ score: 9, listings: listing('feat1') }] }
        if (q.table === 'saves') return { data: [{ listing_id: 'new1' }] }
        if (q.table === 'categories') return { data: [{ id: 'food', slug: 'food', parent_id: null }] }
        return { data: [] }
      },
    })
  }

  it('builds the week from the member’s city', async () => {
    const svc = service()
    const week = await loadYourWeek(svc.client as never, 'u1', { interests: [], now: NOW })
    expect(week.city).toEqual(CITY)
    expect(week.rung).toBe('city')
    expect(week.hero?.kind).toBe('event')
    expect(week.hero?.href).toBe('/atlanta/event/ev1')
    expect(week.hero?.byline).toBe('Fri, Dec 18, 7:00 PM')
    // new1 is saved, so the pick is the local Featured business.
    expect([week.hero, ...week.more].at(-1)?.listingId).toBe('feat1')

    const ev = svc.queries.find((q) => q.table === 'listing_details_event')
    expect(ev?.filters).toContainEqual(['gte', 'starts_at', NOW.toISOString()])
    expect(ev?.filters).toContainEqual(['lt', 'starts_at', '2026-12-21T05:00:00.000Z'])
    expect(ev?.filters).toContainEqual(['eq', 'listings.city_id', 'atl'])
    // The event's own listing, not the organiser's: a bare listings embed is refused (PGRST201).
    expect(ev?.cols).toContain('listings!listing_details_event_listing_id_fkey!inner(')
    const feat = svc.queries.find((q) => q.table === 'featured_awards')
    expect(feat?.filters).toContainEqual(['eq', 'week_start', lastFullWeekStart(NOW)])
    // Deals stay off while coupons is closed.
    expect(svc.queries.some((q) => q.table === 'listing_deals')).toBe(false)
  })

  it('skips the city reads with no city and still shows Featured', async () => {
    const svc = service((q) =>
      q.table === 'profiles' ? { data: { city_id: null, home_place_geoid: null, cities: null } } : undefined
    )
    const week = await loadYourWeek(svc.client as never, 'u1', { interests: [], now: NOW })
    expect(week.hasPlace).toBe(false)
    expect(week.city).toBeNull()
    expect(week.rung).toBe('featured')
    expect(svc.queries.some((q) => q.table === 'listing_details_event' || q.table === 'listings')).toBe(false)
  })

  it('a failed read drops that rung, not the page', async () => {
    const svc = service((q) =>
      q.table === 'listing_details_event' ? { error: { message: 'boom' } } : undefined
    )
    const week = await loadYourWeek(svc.client as never, 'u1', { interests: [], now: NOW })
    expect(week.rung).toBe('new')
    expect(week.hero).not.toBeNull()
  })
})
