/**
 * Ticket 414 round 5 (founder 12-21, the whole experience): an address on each
 * stop, In Person for shopping, no automatic pick without a street, Next Up on
 * the day itself, and a calendar LOCATION only for a place with a public address.
 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { buildDay, composeDayCard, nextUp, retime, swapOptions, type PlannerPlace, type Schedule } from '@/lib/account/dayPlanner'
import { dayCalendar } from '@/lib/account/dayCalendar'
import { dayStrip } from '@/lib/account/dayStrip'
import { cityOf, nameAndCity, kindLine, NO_ADDRESS, stopWhy, whereOf } from '@/lib/account/dayWords'

const LAT = 33.75
const LNG = -84.39

function place(id: string, over: Partial<PlannerPlace> = {}): PlannerPlace {
  return {
    id,
    name: `Place ${id}`,
    href: `/b/${id}`,
    imageSrc: null,
    area: null,
    kind: 'culture',
    source: 'nearby',
    lat: LAT,
    lng: LNG,
    street: '1 Example St',
    city: 'Atlanta',
    state: 'GA',
    zip: '30303',
    hours: { open: 540, close: 1080 },
    closed: false,
    event: null,
    ...over,
  }
}

const sched = (over: Partial<Schedule> = {}): Schedule => ({ start: 600, until: 1080, busy: [], mode: 'drive', ...over })

describe('whereOf, cityOf, nameAndCity, kindLine, stopWhy', () => {
  it('gives the street, In Person only for shopping, and No Public Address with none', () => {
    expect(whereOf(place('a'), 'Shopping')).toEqual({ lead: 'In Person', text: '1 Example St', address: true })
    expect(whereOf(place('a'), 'Lunch')).toEqual({ lead: null, text: '1 Example St', address: true })
    expect(whereOf(place('a', { street: '  ' }), 'Shopping')).toEqual({ lead: null, text: NO_ADDRESS, address: false })
    expect(NO_ADDRESS).toBe('No Public Address · See Their Page')
  })

  it('names a stop by its place and city, never its street, or nothing with no street or city (503)', () => {
    expect(cityOf(place('a'))).toBe('Atlanta, GA')
    expect(cityOf(place('a', { state: null }))).toBe('Atlanta')
    expect(nameAndCity(place('a', { name: 'Kiln Café' }))).toBe('Kiln Café, Atlanta, GA')
    for (const none of [{ street: null }, { street: '  ' }, { city: null }]) {
      expect(cityOf(place('a', none))).toBeNull()
      expect(nameAndCity(place('a', none))).toBeNull()
    }
  })

  it('names an event by its venue, or its title when no venue is known (503)', () => {
    const event = { starts: 720, minutes: 120 }
    expect(nameAndCity(place('a', { name: 'Clay Night', area: 'Kiln Hall', event }))).toBe('Kiln Hall, Atlanta, GA')
    expect(nameAndCity(place('a', { name: 'Clay Night', area: null, event }))).toBe('Clay Night, Atlanta, GA')
    expect(nameAndCity(place('a', { name: 'Kiln Café', area: 'Cafés' }))).toBe('Kiln Café, Atlanta, GA')
  })

  it('names the kind of place for shopping and sweets, the venue for an event, nothing else', () => {
    expect(kindLine(place('a', { category: 'Clothing Boutiques' }), 'Shopping')).toBe('Clothing Boutiques')
    expect(kindLine(place('a', { area: 'Bakeries' }), 'Something Sweet')).toBe('Bakeries')
    expect(kindLine(place('a', { category: 'Restaurants' }), 'Lunch')).toBeNull()
    expect(kindLine(place('a', { area: 'Kiln Hall', event: { starts: 720, minutes: 120 } }), 'A Show')).toBe('Kiln Hall')
  })

  it('keeps why, but not "Near Your Start" (said once, on the start card)', () => {
    expect(stopWhy(place('a', { source: 'saved' }), { starts: 600 })).toBe('You Saved This')
    expect(stopWhy(place('a', { source: 'nearby' }), { starts: 600 })).toBeNull()
  })
})

describe('no automatic pick without a street', () => {
  it('leaves a streetless place out of Build My Day unless saved or asked for', () => {
    const bare = place('bare', { street: null })
    expect(buildDay([bare], sched()).empty).toBe(true)
    expect(buildDay([{ ...bare, source: 'saved' }], sched()).empty).toBe(false)
    expect(buildDay([bare], { ...sched(), prefer: ['bare'] }).stops.map((s) => s.id)).toEqual(['bare'])
  })

  it('never offers a streetless place as a swap', () => {
    const a = place('a')
    const timed = retime([{ id: 'a', minutes: 60 }], new Map([['a', a]]), sched())
    const ids = swapOptions(timed, 0, [a, place('b'), place('c', { street: null })], 'drive').map((o) => o.place.id)
    expect(ids).toContain('b')
    expect(ids).not.toContain('c')
  })
})

describe('nextUp', () => {
  const pool = new Map([
    ['a', place('a', { name: 'Kiln Studio' })],
    ['b', place('b', { name: 'Loom Room', lat: LAT + 0.02 })],
  ])
  const timed = retime(
    [
      { id: 'a', minutes: 60 },
      { id: 'b', minutes: 60 },
    ],
    pool,
    sched(),
  )
  const [one, two] = timed

  it('says when to leave for the first stop, from the start card', () => {
    const up = nextUp(timed, 9 * 60, one!.starts - 10)
    expect(up).toMatchObject({ state: 'leave', index: 0, line: 'Leave by about 9:50 AM', name: 'Kiln Studio' })
    expect(up && up.state !== 'done' && up.then).toMatch(/^Then .+ at \d+:\d\d (AM|PM)\.$/)
    // No trip known: the start time.
    expect(nextUp(timed, 9 * 60)).toMatchObject({ state: 'leave', line: 'At 10:00 AM' })
  })

  it('says Leave Now once it is time to go, and the times while a stop is on', () => {
    expect(nextUp(timed, one!.starts - 5, one!.starts - 10)).toMatchObject({ state: 'leave-now', line: 'Leave Now' })
    expect(nextUp(timed, one!.starts + 5)).toMatchObject({ state: 'on', index: 0, line: '10:00 AM to 11:00 AM' })
  })

  it('moves to the next stop when one ends, and is done after the last', () => {
    expect(nextUp(timed, one!.ends)).toMatchObject({ index: 1, then: null })
    expect(nextUp(timed, two!.ends)).toEqual({ state: 'done' })
    expect(nextUp([], 600)).toBeNull()
  })

  it('shows on the card only on the plan’s own day', () => {
    const base = { next: { date: '2026-12-26', ...sched(), timed }, others: [], chips: [], chosen: '2026-12-26', canBuild: true, reminder: 'none' as const }
    const today = composeDayCard({ ...base, today: '2026-12-26', now: 9 * 60 })
    expect(today.show && today.mode === 'planned' && today.nextUp).toMatchObject({ index: 0 })
    const other = composeDayCard({ ...base, today: '2026-12-25', now: 9 * 60 })
    expect(other.show && other.mode === 'planned' && other.nextUp).toBeNull()
  })
})

describe('the calendar LOCATION', () => {
  it('is the name and city, and left out with no street (503)', () => {
    const pool = new Map([
      ['a', place('a')],
      ['b', place('b', { street: null })],
    ])
    const timed = retime(
      [
        { id: 'a', minutes: 60 },
        { id: 'b', minutes: 60 },
      ],
      pool,
      sched(),
    )
    const ics = dayCalendar({ date: '2026-12-26', tz: 'America/New_York', timed, busy: [], site: 'https://theblacqlist.com', now: new Date('2026-12-20T14:00:00Z') }).replace(
      /\r\n /g,
      '',
    )
    expect(ics.match(/^LOCATION:.*$/gm)).toEqual(['LOCATION:Place a\\, Atlanta\\, GA'])
  })
})

describe('the In-Person promise (Creative r5 S1)', () => {
  it('says In-Person only when every stop has a public street', () => {
    const w = { start: 600, until: 1080, busy: [], mode: 'drive' as const }
    const both = new Map([
      ['a', place('a')],
      ['b', place('b')],
    ])
    const two = [
      { id: 'a', minutes: 60 },
      { id: 'b', minutes: 60 },
    ]
    expect(dayStrip(retime(two, both, sched()), w, null)?.summary).toMatch(/^2 In-Person Stops · /)
    const bare = new Map([
      ['a', place('a')],
      ['b', place('b', { street: null })],
    ])
    expect(dayStrip(retime(two, bare, sched()), w, null)?.summary).toMatch(/^2 Stops · /)
  })
})

describe('strip stop blocks keep a gap (Creative r5 re-walk)', () => {
  it('puts the first stop at its time, and each next one past the one before plus 2px', async () => {
    const { stopPlaces } = await import('@/components/account/plan/DayStrip')
    const at = stopPlaces([
      { kind: 'stop', left: 0, width: 3, n: 1 },
      { kind: 'drive', left: 3, width: 2 },
      { kind: 'stop', left: 5, width: 20, n: 2 },
      { kind: 'busy', left: 25, width: 10 },
    ])
    expect(at.get(0)).toBe('0%')
    expect(at.get(2)).toBe('max(5%, calc(0% + max(3%, 20px) + 2px))')
    expect(at.has(1)).toBe(false)
    expect(at.has(3)).toBe(false)
  })
})
