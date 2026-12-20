// =============================================================================
// Ticket 414 rework (founder 12-20): the Saturday planner engine.
//   * kinds from categories, services left out of a built day
//   * Build My Day: 1, 3 and 6 stops; coffee first, lunch, dinner; events held
//   * hours: closed places never, a visit fits the hours, unknown flagged
//   * travel: the estimate and its rounding, the max leg, never a place twice
//   * retime after a move, a remove, a length change, and restore after reload
//   * help lines, swap and add options, the Google Maps route
// =============================================================================

import { describe, expect, it } from 'vitest'

import { CHECK_HOURS } from '@/lib/account/saturday'
import {
  addOptions,
  addStop,
  buildDay,
  clock,
  daySummary,
  DEFAULT_START,
  fromHHMM,
  moveStop,
  removeStop,
  restore,
  retime,
  routeUrl,
  swapOptions,
  swapStop,
  toHHMM,
  travelBetween,
  travelLabel,
  travelMinutes,
  visitKind,
  type PlannerPlace,
  type PlanStop,
  type TravelMode,
} from '@/lib/account/saturdayPlanner'

// A made-up neighbourhood, about 0.35 mi between neighbours along a street.
const LAT = 33.75
const LNG = -84.39
const STEP = 0.005 // degrees of latitude, about 0.35 mi

let n = 0
function place(over: Partial<PlannerPlace> & { kind: PlannerPlace['kind'] }): PlannerPlace {
  n++
  return {
    id: `p${n}`,
    name: `Place ${n}`,
    href: `/atlanta/business/place-${n}`,
    imageSrc: null,
    area: null,
    source: 'nearby',
    lat: LAT + n * STEP,
    lng: LNG,
    street: null,
    city: null,
    state: null,
    zip: null,
    hours: null,
    closed: false,
    event: null,
    ...over,
  }
}

const H = (open: string, close: string) => ({ open: fromHHMM(open)!, close: fromHHMM(close)! })
const mapOf = (pool: PlannerPlace[]) => new Map(pool.map((p) => [p.id, p]))

function town() {
  n = 0
  return [
    place({ kind: 'coffee', name: 'Morning Kiln Coffee', hours: H('07:00', '15:00') }),
    place({ kind: 'culture', name: 'Loom Gallery', hours: H('10:00', '18:00') }),
    place({ kind: 'meal', name: 'Sweet Auburn Table', hours: H('11:00', '22:00') }),
    place({ kind: 'shop', name: 'Paper & Thread Books' }),
    place({ kind: 'culture', name: 'Southside Story Museum', hours: H('09:00', '17:00') }),
    place({ kind: 'meal', name: 'Ember Supper Club', hours: H('17:00', '23:00') }),
    place({ kind: 'drinks', name: 'Low Lamp Lounge', hours: H('16:00', '26:00') }),
    place({ kind: 'service', name: 'Bright Smile Dental', hours: H('09:00', '13:00') }),
    place({ kind: 'shop', name: 'Kente Corner' }),
  ]
}

const build = (pool: PlannerPlace[], length: 'one' | 'half' | 'full', mode: TravelMode = 'drive', start = DEFAULT_START, prefer?: string[]) => {
  const result = buildDay(pool, { length, start, mode, prefer })
  return { ...result, timed: retime(result.stops, mapOf(pool), { start, mode }) }
}

describe('visit kinds', () => {
  it('reads the category, then its parent', () => {
    expect(visitKind('Cafes & Coffee', 'Food & Dining')).toBe('coffee')
    expect(visitKind('Restaurants', 'Food & Dining')).toBe('meal')
    expect(visitKind('Museums & Galleries', 'Arts & Culture')).toBe('culture')
    expect(visitKind('Clothing Boutiques', 'Fashion & Apparel')).toBe('shop')
    expect(visitKind('Bookstores', 'Books & Publishing')).toBe('shop')
    expect(visitKind('Food & Dining', null)).toBe('meal')
  })

  it('counts appointment-only services as services, and no category as general', () => {
    expect(visitKind('Dentists', 'Healthcare')).toBe('service')
    expect(visitKind('Hair Salons', 'Beauty & Grooming')).toBe('service')
    expect(visitKind('Catering & Bar Service', 'Food & Dining')).toBe('service')
    expect(visitKind(null, null)).toBe('general')
  })
})

describe('travel', () => {
  it('estimates a drive with parking and a walk, rounded up to 5', () => {
    expect(travelMinutes(4, 'drive')).toBe(20) // 4 x 1.3 / 25 h = 12.5 min + 5 = 17.5, up to 20
    expect(travelMinutes(0.1, 'drive')).toBe(10)
    expect(travelMinutes(1, 'walk')).toBe(25) // 1.2 / 3 h = 24 min
    expect(travelMinutes(0.05, 'walk')).toBe(5)
    expect(travelMinutes(0, 'walk')).toBe(0)
  })

  it('says how far and how long, or that it isn’t known', () => {
    const a = { lat: LAT, lng: LNG }
    const b = { lat: LAT + 0.05, lng: LNG }
    const t = travelBetween(a, b, 'drive')
    expect(t.miles).toBeCloseTo(3.45, 1)
    expect(travelLabel(t)).toBe(`About ${t.minutes} min drive · 3.5 mi`)
    const unknown = travelBetween(a, { lat: null, lng: null }, 'walk')
    expect(unknown).toEqual({ mode: 'walk', minutes: 15, miles: null })
    expect(travelLabel(unknown)).toBe('Travel Time Unknown')
    // Same spot by car: still time to park, but no "0.0 mi".
    expect(travelLabel(travelBetween(a, a, 'drive'))).toBe('Next Door')
  })
})

describe('Build My Day', () => {
  it('makes One Stop a single stop at the start time', () => {
    const { timed } = build(town(), 'one')
    expect(timed).toHaveLength(1)
    expect(timed[0]!.starts).toBe(DEFAULT_START)
  })

  it('makes a Half Day of coffee, something to do, then lunch', () => {
    const { timed, short } = build(town(), 'half')
    expect(short).toBe(false)
    expect(timed.map((t) => t.place.kind)).toEqual(['coffee', 'culture', 'meal'])
    expect(timed[0]!.starts).toBe(600)
    // Lunch waits for 11:30 at the earliest.
    expect(timed[2]!.starts).toBeGreaterThanOrEqual(11 * 60 + 30)
    // Each stop starts after the one before ends plus the travel.
    for (let i = 1; i < timed.length; i++) {
      expect(timed[i]!.starts).toBeGreaterThanOrEqual(timed[i - 1]!.ends + timed[i]!.travel!.minutes)
    }
  })

  it('makes a Full Day of six, with lunch and dinner, and never a service', () => {
    const { timed } = build(town(), 'full')
    expect(timed).toHaveLength(6)
    const kinds = timed.map((t) => t.place.kind)
    expect(kinds[0]).toBe('coffee')
    expect(kinds.filter((k) => k === 'meal')).toHaveLength(2)
    expect(kinds).not.toContain('service')
    const dinner = timed.filter((t) => t.place.kind === 'meal')[1]!
    expect(dinner.starts).toBeGreaterThanOrEqual(17 * 60)
    expect(new Set(timed.map((t) => t.place.id)).size).toBe(6)
  })

  it('treats a place listed twice (same name, same city) as one place', () => {
    const pool = town()
    const twin = { ...pool[3]!, id: 'twin', name: ' paper & thread books ', lat: pool[3]!.lat! + 0.0001 }
    pool.push(twin)
    const { timed } = build(pool, 'full')
    expect(timed.filter((t) => t.place.name.trim().toLowerCase() === 'paper & thread books').length).toBeLessThanOrEqual(1)
    const names = (o: { place: PlannerPlace }[]) => o.map((x) => x.place.name.trim().toLowerCase())
    const adds = names(addOptions(timed, pool, 'drive'))
    expect(adds.length).toBe(new Set(adds).size)
    if (timed.some((t) => t.place.id === pool[3]!.id || t.place.id === 'twin')) expect(adds).not.toContain('paper & thread books')
    // A different city is a different place.
    expect(addOptions([], [pool[3]!, { ...twin, city: 'Decatur' }], 'drive')).toHaveLength(2)
  })

  it('never puts a place where it is closed, or past its closing time', () => {
    const pool = town()
    pool.push(place({ kind: 'culture', name: 'Closed Hall', closed: true, source: 'saved' }))
    const { timed } = build(pool, 'full')
    expect(timed.map((t) => t.place.name)).not.toContain('Closed Hall')
    for (const t of timed) if (t.place.hours) expect(t.ends).toBeLessThanOrEqual(t.place.hours.close)
  })

  it('uses saves ahead of places nearby, and flags a place with no hours', () => {
    const pool = town()
    const saved = place({ kind: 'culture', name: 'Saved Studio', source: 'saved', lat: LAT + 0.02 })
    pool.push(saved)
    const { timed } = build(pool, 'half')
    const stop = timed.find((t) => t.place.id === saved.id)!
    expect(stop).toBeDefined()
    expect(stop.hoursLine).toBe(CHECK_HOURS)
  })

  it('keeps every leg within reach: 1.5 mi on foot', () => {
    const pool = town()
    // Far across town, but saved: still too far for a walk.
    pool.push(place({ kind: 'culture', name: 'Far Saved Gallery', source: 'saved', lat: LAT + 0.3 }))
    const { timed } = build(pool, 'full', 'walk')
    expect(timed.map((t) => t.place.name)).not.toContain('Far Saved Gallery')
    for (const t of timed.slice(1)) expect(t.travel!.miles!).toBeLessThanOrEqual(1.5)
  })

  it('says when the places ran out', () => {
    n = 0
    const pool = [place({ kind: 'coffee' })]
    const { stops, short } = buildDay(pool, { length: 'half', start: DEFAULT_START, mode: 'drive' })
    expect(stops).toHaveLength(1)
    expect(short).toBe(true)
  })

  it('holds a saved event at its time and fills around it', () => {
    const pool = town()
    const show = place({ kind: 'show', name: 'Saturday Matinee', source: 'saved', event: { starts: 14 * 60, minutes: 120 } })
    pool.push(show)
    const { timed } = build(pool, 'full')
    const at = timed.find((t) => t.place.id === show.id)!
    expect(at.starts).toBe(14 * 60)
    expect(at.ends).toBe(16 * 60)
    const i = timed.indexOf(at)
    if (i > 0) expect(timed[i - 1]!.ends + at.travel!.minutes).toBeLessThanOrEqual(14 * 60)
  })

  it('starts with the places Tell Us Your Day picked', () => {
    const pool = town()
    const { timed } = build(pool, 'half', 'drive', DEFAULT_START, ['p4', 'p9'])
    const ids = timed.map((t) => t.place.id)
    expect(ids).toContain('p4')
    expect(ids).toContain('p9')
  })

  it('starts later when asked, and still fits lunch', () => {
    const { timed } = build(town(), 'half', 'drive', 12 * 60)
    expect(timed[0]!.starts).toBe(12 * 60)
    expect(timed[0]!.place.kind).toBe('meal')
  })
})

describe('retime and edits', () => {
  const pool = town()
  const places = mapOf(pool)
  const opts = { start: DEFAULT_START, mode: 'drive' as const }
  const day: PlanStop[] = [
    { id: 'p1', minutes: 45 },
    { id: 'p2', minutes: 75 },
    { id: 'p4', minutes: 45 },
  ]

  it('shifts every later time when a stop gets longer', () => {
    const before = retime(day, places, opts)
    const after = retime(day.map((s, i) => (i === 0 ? { ...s, minutes: 90 } : s)), places, opts)
    expect(after[1]!.starts - before[1]!.starts).toBe(45)
    expect(after[2]!.starts - before[2]!.starts).toBe(45)
  })

  it('closes up the day when a stop is removed', () => {
    const before = retime(day, places, opts)
    const after = retime(removeStop(day, 1), places, opts)
    expect(after.map((t) => t.place.id)).toEqual(['p1', 'p4'])
    expect(after[1]!.starts).toBeLessThan(before[2]!.starts)
  })

  it('moves a stop and drops its set time', () => {
    const held = [{ id: 'p1', minutes: 45 }, { id: 'p3', minutes: 75, at: 11 * 60 + 30 }]
    const moved = moveStop(held, 1, -1)
    expect(moved.map((s) => s.id)).toEqual(['p3', 'p1'])
    expect(moved[0]!.at).toBeUndefined()
    expect(moveStop(held, 0, -1)).toEqual(held)
  })

  it('waits for a place to open, and says when it would be closed', () => {
    const early = retime([{ id: 'p6', minutes: 90 }], places, opts) // supper club opens at 5
    expect(early[0]!.starts).toBe(17 * 60)
    expect(early[0]!.wait).toBe(7 * 60)
    const late = retime([{ id: 'p1', minutes: 45 }], places, { start: 14 * 60 + 30, mode: 'drive' })
    expect(late[0]!.help).toContain("Closes at 3 PM, so you'd have 30 min")
    const after = retime([{ id: 'p1', minutes: 45 }], places, { start: 15 * 60 + 10, mode: 'drive' })
    expect(after[0]!.help).toContain("Closes at 3 PM, you'd arrive 3:10 PM")
  })

  it('says when to leave for an event, and when you’d be late', () => {
    const show = place({ id: 'matinee', kind: 'show', name: 'Matinee', event: { starts: 11 * 60, minutes: 90 } })
    const all = new Map([...places, [show.id, show]])
    const onTime = retime([{ id: 'p1', minutes: 30 }, { id: show.id, minutes: 90 }], all, opts)
    expect(onTime[1]!.starts).toBe(11 * 60)
    expect(onTime[1]!.help[0]).toMatch(/^Starts at 11 AM, leave by \d{1,2}:\d\d AM$/)
    const late = retime([{ id: 'p1', minutes: 90 }, { id: show.id, minutes: 90 }], all, opts)
    expect(late[1]!.help[0]).toMatch(/^Starts at 11 AM, you'd arrive 11:\d\d AM$/)
  })

  it('flags a long drive', () => {
    const far = place({ id: 'far', kind: 'culture', name: 'Far Museum', lat: LAT + 0.25 })
    const all = new Map([...places, [far.id, far]])
    const timed = retime([{ id: 'p1', minutes: 45 }, { id: far.id, minutes: 60 }], all, opts)
    expect(timed[1]!.help.some((h) => /^Long Drive \((\d+ hr)?( ?\d+ min)?\)$/.test(h))).toBe(true)
  })

  it('drops a stop whose place is gone', () => {
    expect(retime([{ id: 'gone', minutes: 45 }, ...day], places, opts)).toHaveLength(3)
  })

  it('brings a saved day back as it was, waits included', () => {
    const built = buildDay(pool, { length: 'half', start: DEFAULT_START, mode: 'drive' })
    const timed = retime(built.stops, places, opts)
    const saved = timed.map((t) => ({ id: t.place.id, minutes: t.minutes, starts: t.starts }))
    const back = retime(restore(saved, places, opts), places, opts)
    expect(back.map((t) => [t.place.id, t.starts])).toEqual(timed.map((t) => [t.place.id, t.starts]))
  })

  it('swaps in a place of the same sort, nearest first, never one already in the day', () => {
    const timed = retime(day, places, opts)
    const options = swapOptions(timed, 1, pool, 'drive')
    expect(options.length).toBeGreaterThan(0)
    expect(options.length).toBeLessThanOrEqual(3)
    for (const o of options) {
      expect(['p1', 'p2', 'p4']).not.toContain(o.place.id)
      expect(['culture', 'shop', 'class', 'general', 'show']).toContain(o.place.kind)
    }
    const swapped = swapStop(day, 1, options[0]!.place, timed[1]!.starts)
    expect(swapped[1]!.id).toBe(options[0]!.place.id)
  })

  it('offers every other place to add, and adds at the end', () => {
    const timed = retime(day, places, opts)
    const options = addOptions(timed, pool, 'drive')
    expect(options.map((o) => o.place.id)).not.toContain('p8') // the dentist, not saved
    expect(options.every((o) => !['p1', 'p2', 'p4'].includes(o.place.id))).toBe(true)
    const added = addStop(day, timed, options[0]!.place)
    expect(added).toHaveLength(4)
    expect(added[3]!.id).toBe(options[0]!.place.id)
    expect(addStop(day, timed, pool[0]!)).toHaveLength(3) // already in the day
  })
})

describe('the route and the words', () => {
  it('sends every stop to Google Maps in order, the last as the destination', () => {
    n = 0
    const a = place({ kind: 'coffee', name: 'Kiln Coffee', street: '12 Auburn Ave', city: 'Atlanta', state: 'GA', zip: '30303' })
    const b = place({ kind: 'culture', name: 'Loom', lat: 33.76, lng: -84.4 })
    const c = place({ kind: 'meal', name: 'Table', street: '9 Peach St', city: 'Atlanta', state: 'GA' })
    const nowhere = place({ kind: 'shop', lat: null, lng: null })
    const url = routeUrl([a, b, nowhere, c], 'walk')!
    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe('https://www.google.com/maps/dir/')
    expect(parsed.searchParams.get('api')).toBe('1')
    expect(parsed.searchParams.get('destination')).toBe('Table, 9 Peach St, Atlanta, GA')
    expect(parsed.searchParams.get('waypoints')).toBe('Kiln Coffee, 12 Auburn Ave, Atlanta, GA 30303|33.76,-84.4')
    expect(parsed.searchParams.get('travelmode')).toBe('walking')
    expect(routeUrl([nowhere], 'drive')).toBeNull()
    expect(new URL(routeUrl([a], 'drive')!).searchParams.get('waypoints')).toBeNull()
  })

  it('writes times for people and for the table', () => {
    expect(clock(600)).toBe('10:00 AM')
    expect(clock(13 * 60 + 35)).toBe('1:35 PM')
    expect(clock(24 * 60 + 30)).toBe('12:30 AM')
    expect(toHHMM(570)).toBe('09:30')
    expect(toHHMM(30 * 60)).toBe('23:45')
    expect(fromHHMM('09:30:00')).toBe(570)
    expect(fromHHMM('9:30')).toBeNull()
  })

  it('sums up the day', () => {
    const { timed } = build(town(), 'half')
    expect(daySummary(timed)).toMatch(/^10:00 AM to \d{1,2}:\d\d PM · 3 Stops$/)
    expect(daySummary([])).toBe('')
  })
})
