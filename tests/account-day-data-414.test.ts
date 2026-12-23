// =============================================================================
// Ticket 414 rework (founder 12-20): Plan Your Day, the reads.
//   * a saved day_plans row back as a day (window, Busy, mode, stops)
//   * the plan for one date and every plan coming up (undefined on failure)
//   * the planner page for a date: Today..+30 in the member's zone, else the
//     start chip; the pool with that date's hours, Holiday Hours and events
//   * the card on My Account: the next plan, else date chips; Hide This Card
//   * the Hide This Card cookie
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/account/memberReads', () => ({
  memberTimezone: vi.fn(async () => 'America/New_York'),
  memberSavedIds: vi.fn(async () => [] as string[]),
  memberHome: vi.fn(async () => ({ hasPlace: true, city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' } })),
}))

import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import {
  hideUntilFor,
  loadDayCard,
  loadPlanDay,
  parseBusy,
  parsePlanRow,
  readPlan,
  readUpcoming,
  type EventRow,
  type ListingRow,
} from '@/lib/account/dayPlanData'
import type { DayCard } from '@/lib/account/dayPlanner'
import { readPlanHide } from '@/lib/account/planHide'
import { nearValue, readPlanNear, roundNear } from '@/lib/account/planNear'
import type { DayHours, WeeklyHours } from '@/types'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const USER = id(1)
const CAFE = id(10)
const GALLERY = id(11)
const TABLE = id(12)
const GONE = id(14)
const SHOW = id(20)

const nyAt = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`)
// Thursday 17 Dec 2026, 9 AM in New York. Chips: Today 17, Tomorrow 18, This Saturday 19.
const THU = nyAt('2026-12-17', '09:00')
const TODAY = '2026-12-17'
const SAT = '2026-12-19'
const TUE = '2026-12-29'
const LAST = '2027-01-16' // Today + 30
const HOME = { lat: 33.75, lng: -84.39 }

const day = (open: string, close: string, closed = false): DayHours => ({ open, close, closed })
const NINE_TO_FIVE = day('09:00', '17:00')
const week = (over: Partial<WeeklyHours> = {}): WeeklyHours => ({
  monday: NINE_TO_FIVE,
  tuesday: NINE_TO_FIVE,
  wednesday: NINE_TO_FIVE,
  thursday: NINE_TO_FIVE,
  friday: NINE_TO_FIVE,
  saturday: NINE_TO_FIVE,
  sunday: day('00:00', '00:00', true),
  ...over,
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
  starts_at: '2026-12-29T19:00:00.000Z', // 2 PM in New York
  ends_at: '2026-12-29T21:00:00.000Z',
  venue_name: 'The Lantern Hall',
  venue_address: '9 Lantern St, Atlanta, GA',
  listings: {
    id: SHOW,
    name: 'Winter Recital',
    slug: 'winter-recital',
    entity_type: 'event',
    cover_image_path: null,
    cities: { name: 'Atlanta', slug: 'atlanta' },
  },
  ...over,
})

/** A day_plans row as the table returns it. */
const plan = (date: string, stops: { id: string; starts: string; minutes?: number }[], over: Record<string, unknown> = {}) => ({
  plan_date: date,
  start_time: '10:00:00',
  end_time: '18:00:00',
  busy: [] as unknown,
  travel_mode: 'drive',
  stops: stops.map((s) => ({ listing_id: s.id, starts: s.starts, minutes: s.minutes ?? 60, kind: 'place' })),
  ...over,
})

const filterOf = (q: FakeQuery, kind: string, col: string) => q.filters.find((f) => f[0] === kind && f[1] === col)?.[2]

function world(
  opts: {
    plans?: ReturnType<typeof plan>[]
    planError?: boolean
    byId?: ListingRow[]
    nearby?: ListingRow[]
    events?: EventRow[]
    overrides?: Record<string, unknown>[]
    noHome?: boolean
  } = {}
) {
  return fakeService({
    answer: (q: FakeQuery) => {
      if (q.table === 'day_plans') {
        if (opts.planError) return { error: { code: '42P01', message: 'relation "day_plans" does not exist' } }
        const plans = opts.plans ?? []
        if (q.single === 'maybe') return { data: plans.find((p) => p.plan_date === filterOf(q, 'eq', 'plan_date')) ?? null }
        const from = filterOf(q, 'gte', 'plan_date') as string
        const until = filterOf(q, 'lte', 'plan_date') as string
        return { data: plans.filter((p) => p.plan_date >= from && p.plan_date <= until).sort((a, b) => a.plan_date.localeCompare(b.plan_date)) }
      }
      if (q.table === 'profiles') return { data: { home_place_geoid: opts.noHome ? null : '1304000' } }
      if (q.table === 'cities') return { data: null }
      if (q.table === 'us_places') return { data: HOME }
      if (q.table === 'categories') return { data: [] }
      if (q.table === 'listings') {
        if (q.filters.some((f) => f[1] === 'listing_details_business.lat')) return { data: opts.nearby ?? [] }
        const ids = (filterOf(q, 'in', 'id') as string[] | undefined) ?? []
        return { data: (opts.byId ?? []).filter((r) => ids.includes(r.id)) }
      }
      if (q.table === 'listing_details_event') return { data: q.filters.some((f) => f[1] === 'listings.city_id') ? (opts.events ?? []) : [] }
      if (q.table === 'listing_hours_overrides') {
        const date = filterOf(q, 'eq', 'date')
        return { data: (opts.overrides ?? []).filter((o) => o.date === date) }
      }
      return undefined
    },
  })
}

const pick = (listingId: string) => ({ listingId }) as never
const base = { cover: null, more: [] as never[], now: THU }
type Planned = Extract<DayCard, { show: true; mode: 'planned' }>
type Start = Extract<DayCard, { show: true; mode: 'start' }>

beforeEach(() => {
  vi.mocked(memberTimezone).mockResolvedValue('America/New_York')
  vi.mocked(memberSavedIds).mockResolvedValue([])
  vi.mocked(memberHome).mockResolvedValue({ hasPlace: true, city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' } } as never)
})

// ─── A saved row ─────────────────────────────────────────────────────────────

describe('parsePlanRow', () => {
  it('reads a good row: window, Busy, mode and stops', () => {
    expect(
      parsePlanRow({
        plan_date: TUE,
        start_time: '09:30:00',
        end_time: '17:00:00',
        busy: [{ starts: '12:00', ends: '13:00' }],
        travel_mode: 'walk',
        stops: [
          { listing_id: CAFE, starts: '09:30', minutes: 45, kind: 'place' },
          { listing_id: SHOW, starts: '14:00', minutes: 120, kind: 'event' },
        ],
      })
    ).toEqual({
      date: TUE,
      start: 570,
      until: 1020,
      busy: [{ starts: 720, ends: 780 }],
      mode: 'walk',
      stops: [
        { id: CAFE, starts: 570, minutes: 45, kind: 'place' },
        { id: SHOW, starts: 840, minutes: 120, kind: 'event' },
      ],
    })
  })

  it('reads Until Midnight as 24:00', () => {
    expect(parsePlanRow(plan(TUE, [], { start_time: '18:00:00', end_time: '24:00:00' }))).toMatchObject({ start: 1080, until: 1440 })
    expect(parsePlanRow(plan(TUE, [], { start_time: '18:00', end_time: '24:00' }))).toMatchObject({ start: 1080, until: 1440 })
  })

  it('falls back to 6 PM when Until is at or before From, or junk; From to 10 AM when junk', () => {
    expect(parsePlanRow(plan(TUE, [], { start_time: '12:00:00', end_time: '11:00:00' }))).toMatchObject({ start: 720, until: 1080 })
    expect(parsePlanRow(plan(TUE, [], { start_time: '12:00:00', end_time: '12:00:00' }))).toMatchObject({ start: 720, until: 1080 })
    expect(parsePlanRow(plan(TUE, [], { start_time: null, end_time: '25:00' }))).toMatchObject({ start: 600, until: 1080 })
    expect(parsePlanRow(plan(TUE, [], { travel_mode: 'boat' }))!.mode).toBe('drive')
  })

  it('drops bad stops, clamps lengths and reads an unknown kind as a place', () => {
    const parsed = parsePlanRow({
      plan_date: TUE,
      start_time: '10:00',
      end_time: '18:00',
      stops: [
        null,
        'x',
        { listing_id: CAFE },
        { listing_id: CAFE, starts: '25:00', minutes: 30 },
        { listing_id: 7, starts: '10:00', minutes: 30 },
        { listing_id: CAFE, starts: '10:00', minutes: '30' },
        { listing_id: GALLERY, starts: '10:00', minutes: 999, kind: 'party' },
        { listing_id: TABLE, starts: '12:00:00', minutes: 5, kind: 'place' },
      ],
    })
    expect(parsed!.stops).toEqual([
      { id: GALLERY, starts: 600, minutes: 240, kind: 'place' },
      { id: TABLE, starts: 720, minutes: 15, kind: 'place' },
    ])
  })

  it('drops bad Busy times', () => {
    expect(parsePlanRow(plan(TUE, [], { busy: 'lunch' }))!.busy).toEqual([])
    expect(parsePlanRow(plan(TUE, [], { busy: null }))!.busy).toEqual([])
    expect(
      parsePlanRow(
        plan(TUE, [], {
          busy: [null, { starts: '13:00', ends: '12:00' }, { starts: '12:00', ends: '12:00' }, { starts: 'noon', ends: '13:00' }],
        })
      )!.busy
    ).toEqual([])
    expect(parsePlanRow(plan(TUE, [], { busy: [{ starts: '22:00', ends: '24:00' }, { label: 'Dentist' }] }))!.busy).toEqual([{ starts: 1320, ends: 1440 }])
  })

  it('is null when it is not a plan row', () => {
    expect(parsePlanRow(null)).toBeNull()
    expect(parsePlanRow({ stops: [] })).toBeNull()
    expect(parsePlanRow({ plan_date: TUE, stops: 'none' })).toBeNull()
  })
})

describe('parseBusy', () => {
  it('keeps at most 4 Busy times', () => {
    const six = ['08', '09', '10', '11', '12', '13'].map((h) => ({ starts: `${h}:00`, ends: `${h}:30` }))
    expect(parseBusy(six)).toEqual([
      { starts: 480, ends: 510 },
      { starts: 540, ends: 570 },
      { starts: 600, ends: 630 },
      { starts: 660, ends: 690 },
    ])
    expect(parseBusy(undefined)).toEqual([])
  })
})

// ─── The plan reads ──────────────────────────────────────────────────────────

describe('readPlan and readUpcoming', () => {
  it("read the member's own plans, by date and in the window", async () => {
    const f = world({ plans: [plan(SAT, [{ id: CAFE, starts: '10:00' }]), plan(TUE, [{ id: GALLERY, starts: '11:00' }]), plan('2027-01-20', [])] })
    expect(await readPlan(f.client as never, USER, SAT)).toMatchObject({ date: SAT, stops: [{ id: CAFE, starts: 600 }] })
    expect(await readPlan(f.client as never, USER, '2026-12-20')).toBeNull()
    const read = f.queries.find((q) => q.table === 'day_plans')!
    expect(read.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'user_id', USER],
        ['eq', 'plan_date', SAT],
      ])
    )

    expect((await readUpcoming(f.client as never, USER, TODAY, LAST))!.map((r) => r.date)).toEqual([SAT, TUE])
  })

  it('drop rows that are not plans from the list', async () => {
    const f = fakeService({ answer: () => ({ data: [plan(SAT, []), { plan_date: TUE, stops: 'junk' }] }) })
    expect((await readUpcoming(f.client as never, USER, TODAY, LAST))!.map((r) => r.date)).toEqual([SAT])
  })

  it('are undefined when the read fails', async () => {
    const f = world({ planError: true })
    expect(await readPlan(f.client as never, USER, SAT)).toBeUndefined()
    expect(await readUpcoming(f.client as never, USER, TODAY, LAST)).toBeUndefined()
  })
})

// ─── The planner page ────────────────────────────────────────────────────────

describe('loadPlanDay', () => {
  it("opens a valid ?date, not saved, with defaults and that date's pool", async () => {
    const f = world({
      byId: [row(GALLERY, { hours: week({ tuesday: day('10:00', '16:00') }) })],
      nearby: [row(TABLE, { categories: { name: 'Restaurants', parent_id: null } })],
      events: [event()],
    })
    const d = await loadPlanDay(f.client as never, USER, { ...base, cover: pick(GALLERY), date: TUE })
    expect(d).toMatchObject({
      date: TUE,
      today: TODAY,
      now: 540,
      timezone: 'America/New_York',
      saved: false,
      start: 600,
      until: 1080,
      busy: [],
      mode: 'drive',
      stops: [],
      origin: HOME,
      reminder: 'none',
      hoursChanged: null,
      upcoming: [],
    })
    const byId = Object.fromEntries(d!.pool.map((p) => [p.id, p]))
    expect(Object.keys(byId).sort()).toEqual([GALLERY, TABLE, SHOW].sort())
    // Tuesday's hours, not Thursday's (today).
    expect(byId[GALLERY]).toMatchObject({ source: 'pick', hours: { open: 600, close: 960 }, closed: false })
    expect(byId[TABLE]!.source).toBe('nearby')
    expect(byId[SHOW]).toMatchObject({ source: 'event', event: { starts: 840, minutes: 120 } })

    // Read a day either side of that Tuesday in New York (midnight is 05:00 UTC):
    // each event is then kept by its own calendar (454).
    const events = f.queries.find((q) => q.table === 'listing_details_event')!
    expect(events.filters).toContainEqual(['gte', 'starts_at', '2026-12-28T05:00:00.000Z'])
    expect(events.filters).toContainEqual(['lt', 'starts_at', '2026-12-31T05:00:00.000Z'])
    const overrides = f.queries.find((q) => q.table === 'listing_hours_overrides')!
    expect(overrides.filters).toContainEqual(['eq', 'date', TUE])
  })

  it("keeps an event on the day and time of the place it is held, not the member's (454)", async () => {
    // 11:30 PM Tuesday in Chicago is already Wednesday for a member in New York.
    const late = { starts_at: '2026-12-30T05:30:00.000Z', ends_at: null, timezone: 'America/Chicago' }
    const shows = async (date: string, over: Partial<EventRow>) =>
      (await loadPlanDay(world({ events: [event(over)] }).client as never, USER, { ...base, date }))!.pool.find((p) => p.id === SHOW)
    expect((await shows(TUE, late))?.event).toMatchObject({ starts: 23 * 60 + 30, tz: 'America/Chicago' })
    expect(await shows('2026-12-30', late)).toBeUndefined()
    // The wider read never lets a neighbouring day's event in.
    expect(await shows(TUE, { starts_at: '2026-12-29T04:30:00.000Z', timezone: 'America/New_York' })).toBeUndefined()
  })

  it("lets the owner's Holiday Hours for that date win over the weekly hours", async () => {
    const f = world({
      byId: [row(GALLERY, { hours: week() }), row(CAFE, { hours: week() })],
      overrides: [
        { listing_id: GALLERY, date: TUE, closed: false, open: '12:00', close: '15:00', label: null },
        { listing_id: CAFE, date: TUE, closed: true, open: null, close: null, label: null },
        { listing_id: TABLE, date: SAT, closed: true, open: null, close: null, label: null },
      ],
    })
    vi.mocked(memberSavedIds).mockResolvedValue([GALLERY, CAFE])
    const d = await loadPlanDay(f.client as never, USER, { ...base, date: TUE })
    const byId = Object.fromEntries(d!.pool.map((p) => [p.id, p]))
    expect(byId[GALLERY]).toMatchObject({ source: 'saved', hours: { open: 720, close: 900 }, closed: false })
    expect(byId[CAFE]).toMatchObject({ hours: null, closed: true })
  })

  it('says Hours May Differ on a date hours often change, unless the owner set that date', async () => {
    const f = world({
      byId: [row(GALLERY, { hours: week() }), row(CAFE, { hours: week() })],
      overrides: [{ listing_id: CAFE, date: '2026-12-24', closed: false, open: '09:00', close: '13:00', label: null }],
    })
    vi.mocked(memberSavedIds).mockResolvedValue([GALLERY, CAFE])
    const d = await loadPlanDay(f.client as never, USER, { ...base, date: '2026-12-24' })
    const byId = Object.fromEntries(d!.pool.map((p) => [p.id, p]))
    expect(byId[GALLERY]!.note).toBe('Hours May Differ Dec 24 · Check Before You Go')
    expect(byId[CAFE]!.note).toBeUndefined()
  })

  it.each([
    ['none given', undefined],
    ['null', null],
    ['junk', 'saturday'],
    ['not a real date', '2026-02-30'],
    ['in the past', '2026-12-16'],
    ['Today + 31', '2027-01-17'],
  ])('falls back to the start chip (This Saturday) for a date %s', async (_, date) => {
    const d = await loadPlanDay(world().client as never, USER, { ...base, date })
    expect(d!.date).toBe(SAT)
  })

  it('takes Today and Today + 30', async () => {
    expect((await loadPlanDay(world().client as never, USER, { ...base, date: TODAY }))!.date).toBe(TODAY)
    expect((await loadPlanDay(world().client as never, USER, { ...base, date: LAST }))!.date).toBe(LAST)
  })

  it('brings a saved day back, a gone place dropped, its stops read even when not saved', async () => {
    const f = world({
      plans: [
        plan(
          TUE,
          [
            { id: GALLERY, starts: '11:00' },
            { id: GONE, starts: '12:30', minutes: 45 },
          ],
          { start_time: '11:00:00', end_time: '24:00:00', busy: [{ starts: '15:00', ends: '16:00' }], travel_mode: 'walk' }
        ),
        plan(SAT, [{ id: CAFE, starts: '10:00' }]),
      ],
      byId: [row(GALLERY)],
    })
    const d = await loadPlanDay(f.client as never, USER, { ...base, date: TUE })
    expect(d).toMatchObject({
      date: TUE,
      saved: true,
      start: 660,
      until: 1440,
      busy: [{ starts: 900, ends: 960 }],
      mode: 'walk',
      stops: [{ id: GALLERY, minutes: 60 }],
      upcoming: [
        { date: SAT, start: 600, until: 1080, stops: 1 },
        { date: TUE, start: 660, until: 1440, stops: 2 },
      ],
    })
    const listings = f.queries.find((q) => q.table === 'listings' && filterOf(q, 'in', 'id'))!
    expect(filterOf(listings, 'in', 'id')).toEqual([GALLERY, GONE])
    const upcoming = f.queries.find((q) => q.table === 'day_plans' && q.single !== 'maybe')!
    expect(upcoming.filters).toEqual(
      expect.arrayContaining([
        ['gte', 'plan_date', TODAY],
        ['lte', 'plan_date', LAST],
      ])
    )
  })

  it('sets hoursChanged when a saved stop now opens later than its saved time', async () => {
    const plans = [plan(TUE, [{ id: CAFE, starts: '09:00' }])]
    const later = world({ plans, byId: [row(CAFE, { hours: week({ tuesday: day('11:00', '16:00') }) })] })
    expect((await loadPlanDay(later.client as never, USER, { ...base, date: TUE }))!.hoursChanged).toBe('Now Opens 11 AM')
    const fits = world({ plans, byId: [row(CAFE, { hours: week({ tuesday: day('08:00', '16:00') }) })] })
    expect((await loadPlanDay(fits.client as never, USER, { ...base, date: TUE }))!.hoursChanged).toBeNull()
  })

  it("works in the member's own zone", async () => {
    // 06:30 UTC on 18 Dec: 1:30 AM Friday in New York, 10:30 PM Thursday in Los Angeles.
    const now = new Date('2026-12-18T06:30:00Z')
    vi.mocked(memberTimezone).mockResolvedValue('America/Los_Angeles')
    const f = world()
    const la = await loadPlanDay(f.client as never, USER, { ...base, now, date: TODAY })
    expect(la).toMatchObject({ date: TODAY, today: TODAY, timezone: 'America/Los_Angeles', now: 22 * 60 + 30 })
    const events = f.queries.find((q) => q.table === 'listing_details_event')!
    expect(events.filters).toContainEqual(['gte', 'starts_at', '2026-12-16T08:00:00.000Z'])
    const upcoming = f.queries.find((q) => q.table === 'day_plans' && q.single !== 'maybe')!
    expect(upcoming.filters).toContainEqual(['gte', 'plan_date', TODAY])

    // In New York (also the fallback for a junk or missing zone) the 17th has passed.
    for (const zone of ['America/New_York', 'Not/AZone', null]) {
      vi.mocked(memberTimezone).mockResolvedValue(zone)
      const ny = await loadPlanDay(world().client as never, USER, { ...base, now, date: TODAY })
      expect(ny).toMatchObject({ date: SAT, today: '2026-12-18', timezone: 'America/New_York', now: 90 })
    }
  })

  it('is null when the plans cannot be read', async () => {
    expect(await loadPlanDay(world({ planError: true }).client as never, USER, { ...base, date: TUE })).toBeNull()
  })
  // Founder 12-20: "make sure it's taking the user's current location into account".
  it("plans from the member's location when the browser shared it, without reading their area", async () => {
    const HERE = { lat: 34.05, lng: -84.1 }
    const f = world({ nearby: [row(TABLE, { at: [HERE.lat + 0.01, HERE.lng] })] })
    const d = await loadPlanDay(f.client as never, USER, { ...base, date: TUE, near: HERE })
    expect(d).toMatchObject({ origin: HERE, from: 'here' })
    expect(d!.pool.map((p) => p.id)).toContain(TABLE)
    expect(f.queries.some((q) => q.table === 'profiles' || q.table === 'us_places')).toBe(false)
    // Places nearby are read around where they are, not their home town.
    const nearby = f.queries.find((q) => q.table === 'listings' && q.filters.some((x) => x[1] === 'listing_details_business.lat'))!
    const south = filterOf(nearby, 'gte', 'listing_details_business.lat') as number
    const north = filterOf(nearby, 'lte', 'listing_details_business.lat') as number
    expect(south).toBeLessThan(HERE.lat)
    expect(north).toBeGreaterThan(HERE.lat)
    expect(south).toBeGreaterThan(HOME.lat)
  })

  it('plans from their area without a location, and says Not Set with neither', async () => {
    const area = await loadPlanDay(world().client as never, USER, { ...base, date: TUE })
    expect(area).toMatchObject({ origin: HOME, from: 'area' })
    const none = await loadPlanDay(world({ noHome: true }).client as never, USER, { ...base, date: TUE, near: null })
    expect(none).toMatchObject({ origin: null, from: 'none' })
  })
})

// ─── The card ────────────────────────────────────────────────────────────────

describe('loadDayCard', () => {
  it('shows the next plan: 2 rows, +N more, up to 2 others', async () => {
    const f = world({
      plans: [
        plan('2027-01-05', [{ id: CAFE, starts: '10:00' }]),
        plan(SAT, [
          { id: CAFE, starts: '10:00', minutes: 45 },
          { id: GALLERY, starts: '11:00' },
          { id: TABLE, starts: '13:00' },
        ]),
        plan('2026-12-22', [{ id: CAFE, starts: '10:00' }], { start_time: '18:00:00', end_time: '22:00:00' }),
        plan(TUE, [
          { id: CAFE, starts: '10:00' },
          { id: GALLERY, starts: '12:00' },
        ]),
      ],
      byId: [
        row(CAFE, { name: 'Morning Ember Cafe' }),
        row(GALLERY, { name: 'Quiet Fern Gallery' }),
        row(TABLE, { name: 'Copper Ladle Kitchen', categories: { name: 'Restaurants', parent_id: null } }),
      ],
    })
    const card = (await loadDayCard(f.client as never, USER, base)) as Planned
    expect(card).toMatchObject({ show: true, mode: 'planned', date: SAT, heading: 'Saturday, Dec 19', more: 1, reminder: 'none' })
    expect(card.rows.map((r) => r.name)).toEqual(['Morning Ember Cafe', 'Quiet Fern Gallery'])
    expect(card.rows[0]).toMatchObject({ time: '10 AM', travel: null })
    expect(card.others).toEqual([
      { date: '2026-12-22', label: 'Tue, Dec 22', meta: expect.stringMatching(/ · 1 Stop$/) },
      { date: TUE, label: 'Tue, Dec 29', meta: expect.stringMatching(/ · 2 Stops$/) },
    ])
    // The pool is read for the next plan's date.
    const events = f.queries.find((q) => q.table === 'listing_details_event')!
    expect(events.filters).toContainEqual(['gte', 'starts_at', '2026-12-18T05:00:00.000Z'])
    // The card reads the list only, never one plan.
    expect(f.queries.some((q) => q.table === 'day_plans' && q.single === 'maybe')).toBe(false)
  })

  it('with no plan, offers date chips starting on This Saturday', async () => {
    const card = (await loadDayCard(world({ nearby: [row(GALLERY)] }).client as never, USER, base)) as Start
    expect(card).toEqual({
      show: true,
      mode: 'start',
      chips: [
        { date: TODAY, label: 'Today', heading: 'Today, Dec 17' },
        { date: '2026-12-18', label: 'Tomorrow', heading: 'Tomorrow, Dec 18' },
        { date: SAT, label: 'This Saturday', heading: 'This Saturday, Dec 19' },
      ],
      chosen: SAT,
      reminder: 'none',
      knows: false,
    })
  })

  it('offers the chips when every planned place has gone', async () => {
    const f = world({ plans: [plan(SAT, [{ id: GONE, starts: '10:00' }])], nearby: [row(GALLERY)] })
    expect(await loadDayCard(f.client as never, USER, base)).toMatchObject({ show: true, mode: 'start', chosen: SAT })
  })

  it('stays hidden through the Hide This Card date and comes back after it', async () => {
    for (const hiddenUntil of [TODAY, SAT]) {
      const f = world({ nearby: [row(GALLERY)] })
      expect(await loadDayCard(f.client as never, USER, { ...base, hiddenUntil })).toEqual({ show: false })
      expect(f.queries.some((q) => q.table === 'day_plans')).toBe(false)
    }
    for (const hiddenUntil of ['2026-12-16', null, undefined]) {
      expect(await loadDayCard(world({ nearby: [row(GALLERY)] }).client as never, USER, { ...base, hiddenUntil })).toMatchObject({ show: true })
    }
  })

  it("compares the hide date with Today in the member's zone", async () => {
    // 06:30 UTC on 18 Dec: still the 17th in Los Angeles, already the 18th in New York.
    const now = new Date('2026-12-18T06:30:00Z')
    vi.mocked(memberTimezone).mockResolvedValue('America/Los_Angeles')
    expect(await loadDayCard(world({ nearby: [row(GALLERY)] }).client as never, USER, { ...base, now, hiddenUntil: TODAY })).toEqual({ show: false })
    vi.mocked(memberTimezone).mockResolvedValue('America/New_York')
    expect(await loadDayCard(world({ nearby: [row(GALLERY)] }).client as never, USER, { ...base, now, hiddenUntil: TODAY })).toMatchObject({
      show: true,
    })
  })

  it('is { show: false } when the plans cannot be read', async () => {
    expect(await loadDayCard(world({ planError: true, nearby: [row(GALLERY)] }).client as never, USER, base)).toEqual({ show: false })
  })
})

// ─── Hide This Card ──────────────────────────────────────────────────────────

describe('hideUntilFor', () => {
  it('keeps the date the card showed within Today..+30', () => {
    expect(hideUntilFor(SAT, TODAY)).toBe(SAT)
    expect(hideUntilFor(TODAY, TODAY)).toBe(TODAY)
    expect(hideUntilFor(LAST, TODAY)).toBe(LAST)
    expect(hideUntilFor('2026-12-10', TODAY)).toBe(TODAY)
    expect(hideUntilFor('2027-02-01', TODAY)).toBe(LAST)
  })
})

describe('readPlanHide', () => {
  it('reads a YYYY-MM-DD cookie and nothing else', () => {
    expect(readPlanHide(SAT)).toBe(SAT)
    for (const junk of [undefined, null, '', 'tomorrow', '2026-12-19x', '19-12-2026', '2026-1-9']) {
      expect(readPlanHide(junk)).toBeNull()
    }
  })
})

// ─── Starting From: the location cookie ──────────────────────────────────────

describe('nearValue and readPlanNear', () => {
  it('rounds a point to about half a mile', () => {
    expect(nearValue({ lat: 33.748995, lng: -84.387982 })).toBe('33.75,-84.39')
    expect(nearValue({ lat: 0, lng: 0 })).toBe('0,0')
    expect(roundNear(-84.385)).toBeCloseTo(-84.38, 5)
  })

  it('refuses anything that is not a real point', () => {
    for (const p of [null, undefined, { lat: '33', lng: -84 }, { lat: NaN, lng: 1 }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: Infinity, lng: 0 }]) {
      expect(nearValue(p as never)).toBeNull()
    }
  })

  it('reads the cookie back, and nothing else', () => {
    expect(readPlanNear('33.75,-84.39')).toEqual({ lat: 33.75, lng: -84.39 })
    expect(readPlanNear('-33.8,151')).toEqual({ lat: -33.8, lng: 151 })
    for (const v of [undefined, null, '', '33.748,-84.39', '33.75', '95,0', '0,190', '33.75,-84.39;x', 'a,b']) {
      expect(readPlanNear(v)).toBeNull()
    }
  })
})
