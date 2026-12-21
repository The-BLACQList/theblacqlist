/**
 * Ticket 414 round 4 (founder 12-20/12-21): what each stop is for and why,
 * Leave By, the trip after Busy from the stop before, the first leg from the
 * start point, totals that add up, the S-A strip, event venue points.
 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import {
  BUSY_BUFFER,
  buildDay,
  legLine,
  retime,
  roundMiles,
  startTravel,
  travelBetween,
  type Busy,
  type PlannerPlace,
  type Schedule,
  type TimedStop,
} from '@/lib/account/dayPlanner'
import { mapSentence, spreadPins } from '@/components/account/plan/DayMap'
import { dayCalendar } from '@/lib/account/dayCalendar'
import { dayStrip, dayTotals } from '@/lib/account/dayStrip'
import { eventKind, eventPurpose, pickWhy, purposeOf, whyOf } from '@/lib/account/dayWords'
import { eventPlace, type EventRow } from '@/lib/account/dayPlanData'
import { eventGeocodeInput, mapEventVenue } from '@/lib/listings/eventGeocode'

const LAT = 33.75
const LNG = -84.39

function place(id: string, over: Partial<PlannerPlace> = {}): PlannerPlace {
  return {
    id,
    name: `Place ${id}`,
    href: `/b/${id}`,
    imageSrc: null,
    area: null,
    kind: 'general',
    source: 'nearby',
    lat: LAT,
    lng: LNG,
    street: '1 Example St',
    city: 'Atlanta',
    state: 'GA',
    zip: null,
    hours: null,
    closed: false,
    event: null,
    ...over,
  }
}

const sched = (over: Partial<Schedule> = {}): Schedule => ({ start: 600, until: 1080, busy: [], mode: 'drive', ...over })

// ─── Purpose ─────────────────────────────────────────────────────────────────

describe('purposeOf', () => {
  it.each([
    ['coffee', 'Cafes & Coffee', 600, 'Coffee'],
    ['coffee', 'Bakeries & Pastry Shops', 600, 'Breakfast'],
    ['coffee', 'Bakeries & Pastry Shops', 13 * 60, 'Coffee'],
    ['meal', 'Restaurants', 9 * 60, 'Breakfast'],
    ['meal', 'Restaurants', 11 * 60 + 30, 'Lunch'],
    ['meal', 'Food Trucks', 16 * 60 + 59, 'Lunch'],
    ['meal', 'Restaurants', 17 * 60, 'Dinner'],
    ['treat', 'Ice Cream & Desserts', 900, 'Something Sweet'],
    ['drinks', 'Bars & Lounges', 1200, 'Drinks'],
    ['culture', 'Visual Art & Illustration', 660, 'Art'],
    ['culture', 'Museums & Galleries', 660, 'A Visit'],
    ['shop', 'Clothing Boutiques', 900, 'Shopping'],
    ['shop', 'Farms & Farm Stands', 900, 'Shopping'],
    ['culture', 'Urban Farming & Community Gardens', 900, 'Shopping'],
    ['service', 'Funeral Homes & Memorial Services', 900, 'A Visit'],
    ['general', null, 900, 'A Visit'],
  ] as const)('%s / %s at %i is %s', (kind, category, starts, want) => {
    expect(purposeOf({ kind, category }, starts)).toBe(want)
  })

  it('uses an event’s own purpose, whatever the clock says', () => {
    expect(purposeOf({ kind: 'general', category: 'Restaurants', purpose: 'An Event' }, 18 * 60)).toBe('An Event')
  })
})

describe('eventPurpose', () => {
  it.each([
    ['Theater & Performing Arts', 'Arts & Culture', 'Winter Recital', 'A Show'],
    ['Musicians & Singers', 'Creative & Media', 'Jazz Night', 'A Show'],
    ['DJs & Live Music', 'Event Services & Entertainment', 'Rooftop Set', 'A Show'],
    ['Cooking Classes', 'Education & Tutoring', 'Gumbo 101', 'A Class'],
    ['STEM & Technology Education', 'Education & Tutoring', 'Robot Club', 'A Class'],
    ['Yoga & Pilates', 'Wellness & Health', 'Sunrise Flow', 'A Class'],
    ['Grocery & Markets', 'Food & Dining', 'Holiday Market', 'Shopping'],
    ['Streetwear & Urban Fashion', 'Fashion & Apparel', 'Pop-Up', 'Shopping'],
    ['Museums & Galleries', 'Arts & Culture', 'Opening Night', 'An Event'],
    ['Book Clubs & Literary Events', 'Books & Publishing', 'Book Swap', 'An Event'],
    ['Non-Profits & Community Organizations', 'Spiritual & Community', 'Coat Drive', 'An Event'],
    [null, null, 'Something', 'An Event'],
  ] as const)('%s (%s) "%s" is %s', (category, parent, title, want) => {
    expect(eventPurpose(category, parent, title)).toBe(want)
  })

  it.each(['Candlelight Vigil', 'Memorial Concert', 'Homegoing for Ms. Lee', 'Watch Night Service', 'Prayer Breakfast', 'Town Hall on Transit', 'Youth Rally', 'Day of Remembrance'])(
    'title guard: "%s" is always An Event',
    (title) => {
      expect(eventPurpose('Musicians & Singers', 'Creative & Media', title)).toBe('An Event')
      expect(eventPurpose('Cooking Classes', 'Education & Tutoring', title)).toBe('An Event')
    }
  )

  it('never says A Viewing or Browse', () => {
    for (const c of ['Museums & Galleries', 'Retail & Gifts', 'Funeral Homes & Memorial Services']) {
      expect(['A Viewing', 'Browse']).not.toContain(eventPurpose(c, null, 'Open House'))
    }
  })

  it('gives the planner a kind for each purpose', () => {
    expect([eventKind('A Show'), eventKind('A Class'), eventKind('Shopping'), eventKind('An Event')]).toEqual(['show', 'class', 'shop', 'general'])
  })
})

// ─── Why ─────────────────────────────────────────────────────────────────────

describe('whyOf', () => {
  const at = { starts: 600 }
  it('a save wins, then an event’s day or night, then a hand add, then the pick’s reason', () => {
    expect(whyOf(place('a', { source: 'saved' }), { ...at, added: true })).toBe('You Saved This')
    expect(whyOf(place('a', { source: 'event', event: { starts: 840, minutes: 60 } }), { starts: 840 })).toBe('On That Day')
    expect(whyOf(place('a', { source: 'event', event: { starts: 1020, minutes: 60 } }), { starts: 1020 })).toBe('On That Night')
    expect(whyOf(place('a', { source: 'nearby' }), { ...at, added: true })).toBe('You Added This')
    expect(whyOf(place('a', { source: 'pick', pickWhy: 'Because You Chose Art' }), at)).toBe('Picked for You · Because You Chose Art')
    expect(whyOf(place('a', { source: 'pick' }), at)).toBe('Picked for You')
    expect(whyOf(place('a', { source: 'nearby' }), at)).toBe('Near Your Start')
  })

  it('never has miles in it', () => {
    for (const source of ['saved', 'pick', 'nearby', 'event'] as const) {
      expect(whyOf(place('a', { source, pickWhy: 'Like a Place You Saved' }), at)).not.toMatch(/mi\b|\d/)
    }
  })

  it('turns a pick’s reason into the why words', () => {
    expect(pickWhy('saved', 'Because You Saved Shea Studio')).toBe('Like a Place You Saved')
    expect(pickWhy('viewed', 'Because You Looked at Shea Studio')).toBe('Like a Place You Looked At')
    expect(pickWhy('interest', 'You Like Art')).toBe('Because You Chose Art')
    expect(pickWhy('new', 'New in Atlanta')).toBe('New in Atlanta')
    expect(pickWhy('featured', 'Featured This Week')).toBe('Featured This Week')
  })
})

// ─── Legs ────────────────────────────────────────────────────────────────────

describe('Leave By and the leg line', () => {
  const a = place('a', { name: 'Morning Kiln Coffee', kind: 'coffee' })
  const b = place('b', { name: 'Kiln Studio', kind: 'culture', lat: LAT + 0.02 })
  const c = place('c', { name: 'Long Table Kitchen', kind: 'meal', lat: LAT + 0.04 })
  const d = place('d', { name: 'Corner Thread Co.', kind: 'shop', lat: LAT + 0.07 })
  const places = new Map([a, b, c, d].map((p) => [p.id, p]))

  it('leaves the trip’s length before each start', () => {
    const timed = retime(
      [
        { id: 'a', minutes: 45 },
        { id: 'b', minutes: 60 },
      ],
      places,
      sched()
    )
    expect(timed[0]!.leaveBy).toBeNull()
    expect(legLine(timed[0]!)).toBeNull()
    const leg = travelBetween(a, b, 'drive')
    expect(timed[1]!.leaveBy).toBe(timed[1]!.starts - leg.minutes)
    expect(legLine(timed[1]!)).toBe(`Leave by 10:${String(45 + 0).padStart(2, '0')} AM · About ${leg.minutes} min drive · 1.4 mi`)
  })

  it('after Busy: from the stop before, leaving when Busy ends, never from Busy', () => {
    const busy: Busy[] = [{ starts: 13 * 60, ends: 14 * 60 }]
    const timed = retime(
      [
        { id: 'c', minutes: 75 },
        { id: 'd', minutes: 60, at: 14 * 60 },
      ],
      places,
      sched({ busy })
    )
    const leg = travelBetween(c, d, 'drive')
    expect(timed[1]!.afterBusy).toBe(true)
    expect(timed[1]!.travel!.from).toBe('Long Table Kitchen')
    expect(timed[1]!.starts).toBe(14 * 60 + Math.max(BUSY_BUFFER, leg.minutes))
    expect(timed[1]!.leaveBy).toBeGreaterThanOrEqual(14 * 60)
    expect(legLine(timed[1]!)).toMatch(/^Leave by 2:\d\d PM · About \d+ min drive · [\d.]+ mi · from Long Table Kitchen$/)
  })

  it('a long trip after Busy pushes the start past the 15 minutes', () => {
    const far = place('f', { name: 'Far Gallery', lat: LAT + 0.3 })
    const timed = retime(
      [
        { id: 'c', minutes: 60 },
        { id: 'f', minutes: 60 },
      ],
      new Map([c, far].map((p) => [p.id, p])),
      sched({ busy: [{ starts: 11 * 60 + 15, ends: 12 * 60 }] })
    )
    const leg = travelBetween(c, far, 'drive')
    expect(leg.minutes).toBeGreaterThan(BUSY_BUFFER)
    expect(timed[1]!.starts).toBe(12 * 60 + leg.minutes)
    expect(timed[1]!.wait).toBe(0)
  })

  it('a place with no pin: "No Map Pin · About 15 min"', () => {
    const nopin = place('n', { lat: null, lng: null })
    const timed = retime(
      [
        { id: 'a', minutes: 45 },
        { id: 'n', minutes: 45 },
      ],
      new Map([a, nopin].map((p) => [p.id, p])),
      sched()
    )
    expect(legLine(timed[1]!)).toBe('Leave by 10:45 AM · No Map Pin · About 15 min')
  })

  it('Build My Day keeps the stop before Busy for the trip after it', () => {
    const pool = [
      place('c1', { name: 'Coffee One', kind: 'coffee', hours: { open: 420, close: 900 } }),
      place('m1', { name: 'Lunch One', kind: 'meal', lat: LAT + 0.01, hours: { open: 660, close: 1320 } }),
      place('s1', { name: 'Shop One', kind: 'shop', lat: LAT + 0.02, hours: { open: 600, close: 1200 } }),
      place('s2', { name: 'Shop Two', kind: 'shop', lat: LAT + 0.03, hours: { open: 600, close: 1200 } }),
      place('g1', { name: 'Gallery One', kind: 'culture', lat: LAT + 0.015, hours: { open: 600, close: 1200 } }),
    ]
    const s = sched({ busy: [{ starts: 13 * 60, ends: 14 * 60 }] })
    const { stops } = buildDay(pool, s)
    const timed = retime(stops, new Map(pool.map((p) => [p.id, p])), s)
    const after = timed.find((t) => t.starts >= 14 * 60)!
    expect(after.afterBusy).toBe(true)
    expect(after.travel!.miles).not.toBeNull()
    expect(after.travel!.from).toBe(timed[timed.indexOf(after) - 1]!.place.name)
  })

  it('Build My Day leaves out a farm with no hours unless it’s saved', () => {
    const farm = place('farm', { name: 'Back Forty Farm', kind: 'shop', category: 'Farms & Farm Stands' })
    const built = buildDay([farm], sched({ start: 600, until: 720 }))
    expect(built.empty).toBe(true)
    expect(buildDay([{ ...farm, source: 'saved' }], sched({ start: 600, until: 720 })).empty).toBe(false)
    expect(buildDay([{ ...farm, hours: { open: 540, close: 1020 } }], sched({ start: 600, until: 720 })).empty).toBe(false)
  })
})

describe('startTravel', () => {
  const first = { place: place('a', { lat: LAT + 0.005 }), starts: 600 }

  it('from the start point, rounded: Under 1 mi, About N mi', () => {
    const leg = startTravel({ lat: LAT, lng: LNG }, first, 'drive')!
    expect(leg.label).toBe(`About ${leg.travel.minutes} min drive · Under 1 mi`)
    expect(leg.leaveBy).toBe(600 - leg.travel.minutes)
    const far = startTravel({ lat: LAT - 0.06, lng: LNG }, first, 'drive')!
    expect(far.label).toMatch(/^About \d+ min drive · About 4 mi$/)
    expect(roundMiles(0.4)).toBe('Under 1 mi')
    expect(roundMiles(3.6)).toBe('About 4 mi')
  })

  it('a walking day that starts a drive away starts with a drive', () => {
    const leg = startTravel({ lat: LAT - 0.06, lng: LNG }, first, 'walk')!
    expect(leg.travel.mode).toBe('drive')
    expect(startTravel({ lat: LAT, lng: LNG }, first, 'walk')!.travel.mode).toBe('walk')
  })

  it('no start point or no stop: none; a stop with no pin: No Map Pin', () => {
    expect(startTravel(null, first, 'drive')).toBeNull()
    expect(startTravel({ lat: LAT, lng: LNG }, undefined, 'drive')).toBeNull()
    const nopin = startTravel({ lat: LAT, lng: LNG }, { place: place('n', { lat: null, lng: null }), starts: 600 }, 'drive')!
    expect(nopin.label).toBe('No Map Pin · About 15 min')
    expect(nopin.leaveBy).toBe(585)
  })
})

// ─── Totals and the strip ────────────────────────────────────────────────────

/** The board's Saturday: 5 stops, Busy 2 to 3 PM, 9:55 AM to 5 PM. */
function boardDay(): { timed: TimedStop[]; busy: Busy[] } {
  const t = (n: number, starts: number, ends: number, kind: PlannerPlace['kind'], category: string, leg: number | null, from?: string): TimedStop => ({
    place: place(`s${n}`, { kind, category }),
    starts,
    minutes: ends - starts,
    ends,
    travel: leg === null ? null : { mode: 'drive', minutes: leg, miles: 1.4, ...(from ? { from } : {}) },
    wait: 0,
    hoursLine: '',
    help: [],
    leaveBy: leg === null ? null : starts - leg,
  })
  return {
    timed: [
      t(1, 600, 645, 'coffee', 'Cafes & Coffee', null),
      t(2, 660, 735, 'culture', 'Visual Art & Illustration', 10),
      t(3, 750, 825, 'meal', 'Restaurants', 10),
      t(4, 915, 975, 'shop', 'Clothing Boutiques', 10, 'Long Table Kitchen'),
      t(5, 990, 1020, 'treat', 'Ice Cream & Desserts', 5),
    ],
    busy: [{ starts: 840, ends: 900 }],
  }
}

describe('dayTotals', () => {
  it('adds up to the span, as the board does: 285 + 40 + 40 + 60 = 425', () => {
    const { timed, busy } = boardDay()
    const start = { travel: { mode: 'drive' as const, minutes: 5, miles: 0.4 }, leaveBy: 595, label: '' }
    const tot = dayTotals(timed, busy, start)!
    expect([tot.from, tot.to]).toEqual([595, 1020])
    expect({ stop: tot.stop, drive: tot.drive, free: tot.free, busy: tot.busy }).toEqual({ stop: 285, drive: 40, free: 40, busy: 60 })
    expect(tot.stop + tot.drive + tot.free + tot.busy).toBe(tot.to - tot.from)
    for (let i = 1; i < tot.segments.length; i++) expect(tot.segments[i]!.starts).toBe(tot.segments[i - 1]!.ends)
  })

  it('still adds up when an event overlaps Busy', () => {
    const { timed } = boardDay()
    const tot = dayTotals(timed, [{ starts: 800, ends: 880 }], null)!
    expect(tot.stop + tot.drive + tot.free + tot.busy).toBe(tot.to - tot.from)
    expect(dayTotals([], [], null)).toBeNull()
  })

  it('counts a next-door hop as free, not driving (Creative 12-21)', () => {
    const { timed, busy } = boardDay()
    timed[2] = { ...timed[2]!, travel: { mode: 'drive', minutes: 10, miles: 0.02 } }
    const tot = dayTotals(timed, busy, null)!
    expect(tot.drive).toBe(25)
    expect(tot.stop + tot.drive + tot.free + tot.busy).toBe(tot.to - tot.from)
  })
})

describe('dayStrip (S-A Hour Ruler + Key)', () => {
  it('draws the board’s Saturday', () => {
    const { timed, busy } = boardDay()
    const start = { travel: { mode: 'drive' as const, minutes: 5, miles: 0.4 }, leaveBy: 595, label: '' }
    const strip = dayStrip(timed, { start: 600, until: 1080, busy, mode: 'drive' }, start)!
    expect(strip.summary).toBe('5 In-Person Stops · 9:55 AM to 5 PM')
    expect(strip.detail).toBe('Busy 2 to 3 PM · 40 min Driving · 40 min Free')
    expect(strip.img).toBe('Day strip, your plan 10 AM to 6 PM: 5 stops from 9:55 AM to 5 PM, Busy 2 to 3 PM.')
    expect(strip.ticks.map((t) => t.label)).toEqual(['10 AM', '12 PM', '2 PM', '4 PM', '6 PM'])
    expect(strip.ticks[strip.ticks.length - 1]!.align).toBe('end')
    expect(strip.blocks.filter((b) => b.kind === 'stop').map((b) => b.n)).toEqual([1, 2, 3, 4, 5])
    expect(strip.blocks.filter((b) => b.kind === 'busy')).toHaveLength(1)
    expect(strip.busyWords).toHaveLength(1)
    expect(strip.key.map((k) => `${k.n} ${k.purpose} ${k.time}`)).toEqual([
      '1 Coffee 10:00',
      '2 Art 11:00',
      '3 Lunch 12:30',
      '4 Shopping 3:15',
      '5 Something Sweet 4:30',
    ])
    for (const b of strip.blocks) {
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.left + b.width).toBeLessThanOrEqual(100.01)
    }
  })

  it('one stop, no Busy, no start point: one line of words', () => {
    const { timed } = boardDay()
    const strip = dayStrip(timed.slice(0, 1), { start: 600, until: 720, busy: [], mode: 'walk' }, null)!
    expect(strip.summary).toBe('1 In-Person Stop · 10 AM to 10:45 AM')
    expect(strip.detail).toBe('')
    expect(strip.img).toBe('Day strip, your plan 10 AM to 12 PM: 1 stop from 10 AM to 10:45 AM.')
    expect(dayStrip([], { start: 600, until: 720, busy: [], mode: 'walk' }, null)).toBeNull()
  })
})

// ─── Event venue points ──────────────────────────────────────────────────────

describe('event venues', () => {
  const ev = (over: Partial<EventRow> = {}): EventRow => ({
    listing_id: 'e1',
    starts_at: '2026-12-26T19:00:00.000Z',
    ends_at: '2026-12-26T21:00:00.000Z',
    venue_name: 'The Lantern Hall',
    venue_address: '9 Lantern St',
    lat: '33.761',
    lng: '-84.388',
    city_text: 'Atlanta',
    state: 'GA',
    listings: {
      id: 'e1',
      name: 'Winter Recital',
      slug: 'winter-recital',
      entity_type: 'event',
      cover_image_path: null,
      cities: { name: 'Atlanta', slug: 'atlanta' },
      categories: { name: 'Theater & Performing Arts', parent_id: 'p-arts' },
    },
    ...over,
  })

  it('reads the venue point and the purpose from the subcategory', () => {
    const p = eventPlace(ev(), 'event', 'America/New_York', new Map([['p-arts', 'Arts & Culture']]))!
    expect(p).toMatchObject({ lat: 33.761, lng: -84.388, kind: 'show', purpose: 'A Show', category: 'Theater & Performing Arts', city: 'Atlanta' })
  })

  it('no point: no pin; a vigil is An Event', () => {
    const p = eventPlace(ev({ lat: null, lng: '-84.3' }), 'event', 'America/New_York')!
    expect([p.lat, p.lng]).toEqual([null, null])
    const vigil = eventPlace(ev({ listings: { ...ev().listings!, name: 'Candlelight Vigil' } }), 'event', 'America/New_York')!
    expect(vigil).toMatchObject({ purpose: 'An Event', kind: 'general' })
  })

  it('geocodes only an in-person venue with an address', () => {
    expect(eventGeocodeInput({ isOnline: true, venueAddress: '9 Lantern St', cityText: 'Atlanta', state: 'GA' })).toBeNull()
    expect(eventGeocodeInput({ isOnline: false, venueAddress: '  ', cityText: 'Atlanta', state: 'GA' })).toBeNull()
    expect(eventGeocodeInput({ isOnline: false, venueAddress: ' 9 Lantern St ', cityText: '', state: 'GA' })).toEqual({
      address: '9 Lantern St',
      city: null,
      state: 'GA',
    })
  })

  function fakeSb(result: { error: { code: string } | null }) {
    const calls: { values: unknown; eq: [string, string] }[] = []
    const sb = {
      from: () => ({
        update: (values: unknown) => ({
          eq: (col: string, val: string) => {
            calls.push({ values, eq: [col, val] })
            return Promise.resolve(result)
          },
        }),
      }),
    }
    return { sb: sb as never, calls }
  }

  it('writes the point on save, and clears it when nothing is found', async () => {
    const venue = { isOnline: false, venueAddress: '9 Lantern St', cityText: 'Atlanta', state: 'GA' }
    const hit = fakeSb({ error: null })
    await mapEventVenue(hit.sb, 'e1', venue, async () => ({ lat: 33.7, lng: -84.4 }) as never)
    expect(hit.calls).toEqual([{ values: { lat: 33.7, lng: -84.4 }, eq: ['listing_id', 'e1'] }])
    const miss = fakeSb({ error: null })
    await mapEventVenue(miss.sb, 'e1', venue, async () => null)
    expect(miss.calls[0]!.values).toEqual({ lat: null, lng: null })
  })

  it('never fails the save: a throw or a write error is logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const venue = { isOnline: false, venueAddress: '9 Lantern St', cityText: null, state: null }
    await expect(
      mapEventVenue(fakeSb({ error: null }).sb, 'e1', venue, async () => {
        throw new Error('down')
      })
    ).resolves.toBeUndefined()
    await expect(mapEventVenue(fakeSb({ error: { code: '42501' } }).sb, 'e1', venue, async () => null)).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledTimes(2)
    expect(String(log.mock.calls[0]![0])).toContain('event_venue_point')
    expect(String(log.mock.calls[0]![0])).not.toContain('Lantern')
    log.mockRestore()
  })
})

describe('round 4 words in the calendar file and on the map', () => {
  it('titles each calendar event by what the stop is for, then the place: "Lunch: Kiln Café"', () => {
    const kiln = place('kiln', { name: 'Kiln Café', kind: 'meal' })
    const timed = retime([{ id: 'kiln', minutes: 60, at: 12 * 60 }], new Map([[kiln.id, kiln]]), sched())
    const file = dayCalendar({ date: '2026-12-26', tz: 'America/New_York', timed, site: 'https://theblacqlist.com', now: new Date('2026-12-20T14:00:00Z') })
    expect(file.replace(/\r\n /g, '')).toContain('SUMMARY:Lunch: Kiln Café\r\n')
  })

  it('gives the map one sentence: how many stops it shows, where the day starts, and any without a pin', () => {
    expect(mapSentence(3, 3, 'here', true)).toBe('Map of your day: all 3 stops, numbered in order, starting from your location.')
    expect(mapSentence(1, 1, 'area', true)).toBe('Map of your day: all 1 stop, numbered in order, starting from your area.')
    expect(mapSentence(4, 3, 'none', false)).toBe('Map of your day: 3 of 4 stops, numbered in order. 1 stop has no map pin.')
  })
})

describe('map pins never hide one another', () => {
  it('steps a pin that lands on an earlier one sideways until its number shows; clear pins stay put', () => {
    const out = spreadPins([{ x: 100, y: 100 }, { x: 101, y: 100 }, { x: 100, y: 101 }, { x: 250, y: 50 }])
    expect(out[0]).toEqual({ x: 100, y: 100 })
    expect(out[3]).toEqual({ x: 250, y: 50 })
    for (let i = 0; i < out.length; i++)
      for (let j = 0; j < i; j++) expect(Math.hypot(out[i]!.x - out[j]!.x, out[i]!.y - out[j]!.y)).toBeGreaterThanOrEqual(23.9)
    expect(out.every((p) => p.x >= 14 && p.x <= 346)).toBe(true)
  })
})
