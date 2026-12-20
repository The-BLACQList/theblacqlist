// =============================================================================
// Ticket 414 rework (founder 12-20): the Saturday planner's reads.
//   * a saved row back as stops (junk dropped)
//   * a listing as a planner place: kind, Saturday hours in minutes, closed
//   * an event held at its local time
//   * the pool: saves, picks, places near home, events that Saturday
//   * the card: Build buttons, a planned day's rows, hidden on Not This Week
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/account/memberReads', () => ({
  memberTimezone: vi.fn(async () => 'America/New_York'),
  memberSavedIds: vi.fn(async () => [] as string[]),
  memberHome: vi.fn(async () => ({ hasPlace: true, city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' } })),
}))

import { memberSavedIds } from '@/lib/account/memberReads'
import {
  eventPlace,
  loadSaturday,
  loadSaturdayDay,
  nearestRows,
  parsePlanRow,
  plannerPlace,
  type EventRow,
  type ListingRow,
} from '@/lib/account/saturdayData'
import type { SaturdayCard } from '@/lib/account/saturdayPlanner'
import type { DayHours, WeeklyHours } from '@/types'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const USER = id(1)
const CAFE = id(10)
const GALLERY = id(11)
const TABLE = id(12)
const DENTIST = id(13)
const FAR = id(14)
const SHOW = id(20)
const PARENT_FOOD = 'cat-food'

const nyAt = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`)
// Thursday 17 Dec 2026; Saturday is the 19th.
const THU = nyAt('2026-12-17', '09:00')
const SAT = '2026-12-19'
const HOME = { lat: 33.75, lng: -84.39 }

const day = (open: string, close: string, closed = false): DayHours => ({ open, close, closed })
const week = (saturday: DayHours): WeeklyHours => ({
  monday: day('09:00', '17:00'),
  tuesday: day('09:00', '17:00'),
  wednesday: day('09:00', '17:00'),
  thursday: day('09:00', '17:00'),
  friday: day('09:00', '17:00'),
  saturday,
  sunday: day('00:00', '00:00', true),
})

function row(listingId: string, over: Partial<ListingRow> & { hours?: unknown; at?: [number, number] } = {}): ListingRow {
  const { hours = null, at = [HOME.lat + 0.01, HOME.lng], ...rest } = over
  return {
    id: listingId,
    name: `Place ${listingId.slice(-2)}`,
    slug: `place-${listingId.slice(-2)}`,
    entity_type: 'business',
    cover_image_path: null,
    location_type: 'physical',
    categories: { name: 'Museums & Galleries', parent_id: null },
    cities: { name: 'Atlanta', slug: 'atlanta' },
    listing_details_business: {
      hours,
      lat: at[0],
      lng: at[1],
      address_line_1: '1 Main St',
      city_text: 'Atlanta',
      state: 'GA',
      zip: '30303',
    },
    ...rest,
  }
}

const event = (over: Partial<EventRow> = {}): EventRow => ({
  listing_id: SHOW,
  starts_at: '2026-12-19T19:00:00.000Z', // 2 PM in New York
  ends_at: '2026-12-19T21:00:00.000Z',
  venue_name: 'The Hall',
  venue_address: '9 Hall St, Atlanta, GA',
  listings: { id: SHOW, name: 'Winter Recital', slug: 'winter-recital', entity_type: 'event', cover_image_path: null, cities: { name: 'Atlanta', slug: 'atlanta' } },
  ...over,
})

const parents = new Map([[PARENT_FOOD, 'Food & Dining']])

describe('a saved row', () => {
  it('comes back as stops, with the start and mode', () => {
    expect(
      parsePlanRow({
        status: 'planned',
        start_time: '09:30:00',
        travel_mode: 'walk',
        stops: [
          { listing_id: CAFE, starts: '09:30', minutes: 45, kind: 'place' },
          { listing_id: SHOW, starts: '14:00', minutes: 120, kind: 'event' },
        ],
      })
    ).toEqual({
      status: 'planned',
      start: 570,
      mode: 'walk',
      stops: [
        { id: CAFE, starts: 570, minutes: 45, kind: 'place' },
        { id: SHOW, starts: 840, minutes: 120, kind: 'event' },
      ],
    })
  })

  it('drops junk stops and falls back to 10 AM by car', () => {
    expect(parsePlanRow({ status: 'planned', start_time: null, travel_mode: 'boat', stops: [null, { listing_id: CAFE }, 'x'] })).toEqual({
      status: 'planned',
      start: 600,
      mode: 'drive',
      stops: [],
    })
    expect(parsePlanRow({ status: 'maybe' })).toBeNull()
  })
})

describe('a place for the planner', () => {
  it('takes its kind from the category, else the parent', () => {
    expect(plannerPlace(row(CAFE, { categories: { name: 'Cafes & Coffee', parent_id: PARENT_FOOD } }), 'saved', { parents, override: null }).kind).toBe('coffee')
    expect(plannerPlace(row(TABLE, { categories: { name: 'Soul Food', parent_id: PARENT_FOOD } }), 'nearby', { parents, override: null }).kind).toBe('meal')
    expect(plannerPlace(row(DENTIST, { categories: { name: 'Dentists', parent_id: null } }), 'nearby', { parents, override: null }).kind).toBe('service')
  })

  it('reads Saturday hours as minutes, past midnight too', () => {
    const p = plannerPlace(row(GALLERY, { hours: week(day('10:00', '16:00')) }), 'pick', { parents, override: null })
    expect(p).toMatchObject({ hours: { open: 600, close: 960 }, closed: false, source: 'pick', street: '1 Main St', zip: '30303' })
    const late = plannerPlace(row(GALLERY, { hours: week(day('17:00', '02:00')) }), 'pick', { parents, override: null })
    expect(late.hours).toEqual({ open: 1020, close: 1560 })
    const allDay = plannerPlace(row(GALLERY, { hours: week(day('00:00', '00:00')) }), 'pick', { parents, override: null })
    expect(allDay.hours).toEqual({ open: 0, close: 1440 })
  })

  it('is closed when its hours say so, or an override does; unknown with none listed', () => {
    expect(plannerPlace(row(GALLERY, { hours: week(day('00:00', '00:00', true)) }), 'pick', { parents, override: null })).toMatchObject({
      hours: null,
      closed: true,
    })
    const override = { listing_id: GALLERY, date: SAT, closed: true, open: null, close: null, label: null }
    expect(plannerPlace(row(GALLERY, { hours: week(day('10:00', '16:00')) }), 'pick', { parents, override })).toMatchObject({ closed: true })
    expect(plannerPlace(row(GALLERY), 'pick', { parents, override: null })).toMatchObject({ hours: null, closed: false })
  })
})

describe('an event for the planner', () => {
  it('is held at its local start, as long as it runs', () => {
    expect(eventPlace(event(), 'event', 'America/New_York')).toMatchObject({
      id: SHOW,
      event: { starts: 840, minutes: 120 },
      area: 'The Hall',
      street: '9 Hall St, Atlanta, GA',
      href: '/atlanta/event/winter-recital',
    })
  })

  it('runs two hours with no end listed', () => {
    expect(eventPlace(event({ ends_at: null }), 'saved', 'America/New_York')!.event).toEqual({ starts: 840, minutes: 120 })
    expect(eventPlace(event({ ends_at: '2026-12-19T19:30:00.000Z' }), 'saved', 'America/New_York')!.event!.minutes).toBe(30)
  })
})

describe('places near home', () => {
  it('keeps those within 10 miles, nearest first', () => {
    const rows = [row(FAR, { at: [HOME.lat + 0.3, HOME.lng] }), row(GALLERY, { at: [HOME.lat + 0.02, HOME.lng] }), row(CAFE, { at: [HOME.lat + 0.01, HOME.lng] })]
    expect(nearestRows(rows, HOME).map((r) => r.id)).toEqual([CAFE, GALLERY])
  })
})

// ─── The pool and the card ───────────────────────────────────────────────────

function world(opts: { plan?: unknown; planError?: boolean; byId?: ListingRow[]; nearby?: ListingRow[]; events?: EventRow[]; noHome?: boolean }) {
  return fakeService({
    answer: (q: FakeQuery) => {
      if (q.table === 'saturday_plans') return opts.planError ? { error: { message: 'relation does not exist' } } : { data: opts.plan ?? null }
      if (q.table === 'profiles') return { data: { home_place_geoid: opts.noHome ? null : '1304000' } }
      if (q.table === 'us_places') return { data: HOME }
      if (q.table === 'categories') return { data: [{ id: PARENT_FOOD, name: 'Food & Dining' }] }
      if (q.table === 'listings') {
        const nearby = q.filters.some((f) => f[1] === 'listing_details_business.lat')
        return { data: nearby ? (opts.nearby ?? []) : (opts.byId ?? []) }
      }
      if (q.table === 'listing_details_event') return { data: q.filters.some((f) => f[1] === 'listings.city_id') ? (opts.events ?? []) : [] }
      if (q.table === 'listing_hours_overrides') return { data: [] }
      return undefined
    },
  })
}

const pick = (listingId: string) => ({ listingId }) as never
type Shown = Extract<SaturdayCard, { show: true }>

describe('loadSaturdayDay', () => {
  beforeEach(() => {
    vi.mocked(memberSavedIds).mockResolvedValue([])
  })

  it('draws on saves, picks, places near home and events that Saturday', async () => {
    vi.mocked(memberSavedIds).mockResolvedValue([CAFE])
    const f = world({
      byId: [row(CAFE, { categories: { name: 'Cafes & Coffee', parent_id: PARENT_FOOD } }), row(GALLERY)],
      nearby: [row(TABLE, { categories: { name: 'Restaurants', parent_id: PARENT_FOOD } }), row(CAFE)],
      events: [event()],
    })
    const day = await loadSaturdayDay(f.client as never, USER, { cover: pick(GALLERY), more: [], now: THU })
    expect(day).toMatchObject({ saturday: SAT, status: 'none', start: 600, mode: 'drive', stops: [], origin: HOME })
    const sources = Object.fromEntries(day!.pool.map((p) => [p.id, p.source]))
    expect(sources).toEqual({ [CAFE]: 'saved', [GALLERY]: 'pick', [TABLE]: 'nearby', [SHOW]: 'event' })

    const byId = f.queries.find((q) => q.table === 'listings' && q.filters.some((x) => x[0] === 'in' && x[1] === 'id'))!
    expect(byId.filters).toContainEqual(['in', 'id', [CAFE, GALLERY]])
    expect(byId.filters).toContainEqual(['in', 'location_type', ['physical', 'hybrid']])
    const near = f.queries.find((q) => q.table === 'listings' && q.filters.some((x) => x[1] === 'listing_details_business.lat'))!
    expect(near.cols).toContain('listing_details_business!inner(')
    const events = f.queries.find((q) => q.table === 'listing_details_event')!
    // Saturday 19 Dec in New York: midnight is 05:00 UTC.
    expect(events.filters).toContainEqual(['gte', 'starts_at', '2026-12-19T05:00:00.000Z'])
    expect(events.filters).toContainEqual(['lt', 'starts_at', '2026-12-20T05:00:00.000Z'])
  })

  it('brings the saved day back, dropping a place that has gone', async () => {
    const f = world({
      plan: {
        status: 'planned',
        start_time: '11:00:00',
        travel_mode: 'walk',
        stops: [
          { listing_id: GALLERY, starts: '11:00', minutes: 60, kind: 'place' },
          { listing_id: FAR, starts: '12:30', minutes: 45, kind: 'place' },
        ],
      },
      byId: [row(GALLERY)],
    })
    const day = await loadSaturdayDay(f.client as never, USER, { cover: null, more: [], now: THU })
    expect(day).toMatchObject({ status: 'planned', start: 660, mode: 'walk', stops: [{ id: GALLERY, minutes: 60 }] })
    // The plan's places are read even when not saved or picked.
    expect(f.queries.find((q) => q.table === 'listings')!.filters).toContainEqual(['in', 'id', [GALLERY, FAR]])
  })

  it('with no home set, looks near the member\'s own places, and never says "from home"', async () => {
    const { memberHome } = await import('@/lib/account/memberReads')
    vi.mocked(memberHome).mockResolvedValueOnce({ hasPlace: false, city: null } as never)
    vi.mocked(memberSavedIds).mockResolvedValue([CAFE])
    const f = world({ noHome: true, byId: [row(GALLERY, { at: [33.9, -84.4] }), row(CAFE, { at: [33.8, -84.3] })], nearby: [row(TABLE, { at: [33.81, -84.3] })] })
    const day = await loadSaturdayDay(f.client as never, USER, { cover: pick(GALLERY), more: [], now: THU })
    expect(day!.origin).toBeNull()
    expect(day!.pool.map((p) => p.id).sort()).toEqual([CAFE, GALLERY, TABLE].sort())
    // Centred on the saved cafe (saves come before picks).
    const near = f.queries.find((q) => q.table === 'listings' && q.filters.some((x) => x[1] === 'listing_details_business.lat'))!
    const [lo, hi] = [near.filters.find((x) => x[0] === 'gte' && x[1] === 'listing_details_business.lat')![2], near.filters.find((x) => x[0] === 'lte' && x[1] === 'listing_details_business.lat')![2]] as [number, number]
    expect((lo + hi) / 2).toBeCloseTo(33.8, 3)
  })

  it('reads nothing nearby with no home and no place on the map', async () => {
    const { memberHome } = await import('@/lib/account/memberReads')
    vi.mocked(memberHome).mockResolvedValueOnce({ hasPlace: false, city: null } as never)
    const f = world({ noHome: true, byId: [], nearby: [row(TABLE)] })
    const day = await loadSaturdayDay(f.client as never, USER, { cover: null, more: [], now: THU })
    expect(day!.pool).toEqual([])
    expect(f.queries.some((q) => q.table === 'listings' && q.filters.some((x) => x[1] === 'listing_details_business.lat'))).toBe(false)
  })

  it('is null when the plans table is missing', async () => {
    expect(await loadSaturdayDay(world({ planError: true }).client as never, USER, { cover: null, more: [], now: THU })).toBeNull()
  })
})

describe('loadSaturday, the card', () => {
  it('offers to build a day when there is somewhere to go', async () => {
    const card = await loadSaturday(world({ nearby: [row(GALLERY)] }).client as never, USER, { cover: null, more: [], now: THU })
    expect(card).toMatchObject({ show: true, mode: 'start', label: 'Dec 19', rows: [] })
  })

  it('shows nothing with nowhere to go but services', async () => {
    const f = world({ nearby: [row(DENTIST, { categories: { name: 'Dentists', parent_id: null } })] })
    expect(await loadSaturday(f.client as never, USER, { cover: null, more: [], now: THU })).toEqual({ show: false })
  })

  it('shows a planned day with times, travel and the route', async () => {
    const f = world({
      plan: {
        status: 'planned',
        start_time: '10:00:00',
        travel_mode: 'drive',
        stops: [
          { listing_id: CAFE, starts: '10:00', minutes: 45, kind: 'place' },
          { listing_id: GALLERY, starts: '11:00', minutes: 60, kind: 'place' },
        ],
      },
      byId: [row(CAFE, { name: 'Morning Cup' }), row(GALLERY, { name: 'Gallery Nine', at: [HOME.lat + 0.03, HOME.lng] })],
    })
    const card = (await loadSaturday(f.client as never, USER, { cover: null, more: [], now: THU })) as Shown
    expect(card.mode).toBe('planned')
    expect(card.rows.map((r) => [r.time, r.name])).toEqual([
      ['10:00 AM', 'Morning Cup'],
      ['11:00 AM', 'Gallery Nine'],
    ])
    expect(card.rows[0]!.travel).toBeNull()
    expect(card.rows[1]!.travel).toMatch(/^About \d+ min drive · /)
    expect(card.summary).toBe('10:00 AM to 12:00 PM · 2 Stops')
    expect(card.route).toContain('https://www.google.com/maps/dir/?api=1&destination=')
  })

  it('is hidden after Not This Week, and when the table is missing', async () => {
    const skipped = world({ plan: { status: 'skipped', start_time: '10:00', travel_mode: 'drive', stops: [] }, nearby: [row(GALLERY)] })
    expect(await loadSaturday(skipped.client as never, USER, { cover: null, more: [], now: THU })).toEqual({ show: false })
    expect(await loadSaturday(world({ planError: true }).client as never, USER, { cover: null, more: [], now: THU })).toEqual({ show: false })
  })

  it('shows the reminder switch state only with alerts on, and not on the Saturday', async () => {
    vi.stubEnv('FEATURE_HABITS', 'true')
    const answer = world({ nearby: [row(GALLERY)] })
    const f = fakeService({
      answer: (q) => (q.table === 'notification_prefs' ? { data: { saturday_plan: true } } : undefined),
    })
    // Stitch the two: prefs from f, the rest from answer.
    const client = {
      from: (t: string) => (t === 'notification_prefs' ? f.client.from(t) : answer.client.from(t)),
    }
    expect(await loadSaturday(client as never, USER, { cover: null, more: [], now: THU })).toMatchObject({ reminder: 'on' })
    expect(await loadSaturday(client as never, USER, { cover: null, more: [], now: nyAt(SAT, '09:00') })).toMatchObject({ reminder: 'none' })
    vi.unstubAllEnvs()
  })
})
