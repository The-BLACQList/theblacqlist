// =============================================================================
// Ticket 414 (founder 12-20): Plan Your Day, the pure parts.
//   * dates: Today to Today + 30 in the member's zone, chips, headings, weeks,
//     the evening-before reminder window
//   * hours: weekly hours with Holiday Hours winning, the Hours May Differ dates
//   * the window: chips, From-Until with Midnight, Busy (no labels), the status
//     line, edge states and refusals
//   * Build My Day: inside the window, clear of Busy and its 15 minutes, ending
//     by Until, Just One Stop, kinds that follow the clock
//   * retime with Busy, split routes, the timeline, the card, Hours Changed
// =============================================================================

import { describe, expect, it } from 'vitest'

import {
  addDays,
  CHECK_HOURS,
  chipHeading,
  chipLabel,
  dateChips,
  dayHours,
  hoursMayDiffer,
  isPlanDate,
  lastPlanDate,
  mayDifferLine,
  minutesNow,
  reminderDate,
  startChip,
  todayOf,
  weekStartOf,
} from '@/lib/account/planDay'
import {
  addOptions,
  addStop,
  BUSY_BUFFER,
  busyLabel,
  busyProblem,
  buildDay,
  canBuild,
  clock,
  composeDayCard,
  dayRoutes,
  daySummary,
  DEFAULT_START,
  DEFAULT_UNTIL,
  freeSpans,
  FROM_CHOICES,
  fromHHMM,
  fromUntil,
  hoursChanged,
  hoursLine,
  hoursMinutes,
  MAX_BUSY,
  MIDNIGHT,
  moveStop,
  rangeLabel,
  removeStop,
  restore,
  retime,
  routeUrl,
  scheduleError,
  startFrom,
  statusLine,
  swapOptions,
  swapStop,
  timelineItems,
  timeOption,
  toHHMM,
  travelBetween,
  nextDoor,
  travelLabel,
  travelMinutes,
  UNTIL_CHOICES,
  untilHHMM,
  visitKind,
  WINDOWS,
  windowOf,
  windowState,
  type Busy,
  type PlannerPlace,
  type PlanStop,
  type Schedule,
  type TimedStop,
} from '@/lib/account/dayPlanner'
import type { HoursOverride, WeeklyHours } from '@/types'

// ─── Fixtures ────────────────────────────────────────────────────────────────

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
    street: '1 Example St',
    city: 'Atlanta',
    state: null,
    zip: null,
    hours: null,
    closed: false,
    event: null,
    ...over,
  }
}

/** HH:MM open and close; a close at or before the open runs past midnight. */
const H = (open: string, close: string) => hoursMinutes({ open, close })!
const mapOf = (pool: PlannerPlace[]) => new Map(pool.map((p) => [p.id, p]))

function town() {
  n = 0
  return [
    place({ kind: 'coffee', name: 'Morning Kiln Coffee', hours: H('07:00', '15:00') }), // p1
    place({ kind: 'culture', name: 'Loom Gallery', hours: H('10:00', '18:00') }), // p2
    place({ kind: 'meal', name: 'Sweet Auburn Table', hours: H('11:00', '22:00') }), // p3
    place({ kind: 'shop', name: 'Paper & Thread Books' }), // p4
    place({ kind: 'culture', name: 'Southside Story Museum', hours: H('09:00', '17:00') }), // p5
    place({ kind: 'meal', name: 'Ember Supper Club', hours: H('17:00', '23:00') }), // p6
    place({ kind: 'drinks', name: 'Low Lamp Lounge', hours: H('16:00', '02:00') }), // p7
    place({ kind: 'service', name: 'Bright Smile Dental', hours: H('09:00', '13:00') }), // p8
    place({ kind: 'shop', name: 'Kente Corner' }), // p9
    place({ kind: 'show', name: 'Night Owl Stage', hours: H('18:00', '23:30') }), // p10
    place({ kind: 'class', name: 'Clay Hands Studio', hours: H('09:00', '17:00') }), // p11
    place({ kind: 'treat', name: 'Velvet Scoop', hours: H('12:00', '21:00') }), // p12
  ]
}

const sched = (over: Partial<Schedule> = {}): Schedule => ({
  start: DEFAULT_START,
  until: DEFAULT_UNTIL,
  busy: [],
  mode: 'drive',
  ...over,
})

function build(pool: PlannerPlace[], over: Partial<Schedule> & { oneStop?: boolean; prefer?: string[] } = {}) {
  const { oneStop, prefer, ...rest } = over
  const s = sched(rest)
  const result = buildDay(pool, { ...s, oneStop, prefer })
  return { ...result, s, timed: retime(result.stops, mapOf(pool), s) }
}

/** Every stop inside the window, clear of Busy and its buffer, in order, never overlapping. */
function expectFits(timed: readonly TimedStop[], s: Schedule) {
  for (const [i, t] of timed.entries()) {
    expect(t.starts).toBeGreaterThanOrEqual(s.start)
    expect(t.ends).toBeLessThanOrEqual(s.until)
    expect(t.help.filter((h) => h.startsWith('Runs Past'))).toEqual([])
    for (const b of s.busy) {
      const clear = t.ends <= b.starts - BUSY_BUFFER || t.starts >= b.ends + BUSY_BUFFER
      expect(clear, `${t.place.name} ${clock(t.starts)} vs ${busyLabel(b)}`).toBe(true)
    }
    const prev = timed[i - 1]
    if (prev) expect(t.starts).toBeGreaterThanOrEqual(prev.ends + (t.afterBusy ? 0 : t.travel!.minutes))
  }
}

// Sunday, Dec 20 2026, 10:00 AM in New York.
const NOW = new Date('2026-12-20T15:00:00Z')
const NY = 'America/New_York'

// ─── Dates ───────────────────────────────────────────────────────────────────

describe('the date window', () => {
  it('opens Today to Today + 30, and refuses +31, yesterday and non-dates', () => {
    expect(todayOf(NOW, NY)).toBe('2026-12-20')
    expect(lastPlanDate(NOW, NY)).toBe('2027-01-19')
    expect(isPlanDate('2026-12-20', NOW, NY)).toBe(true)
    expect(isPlanDate('2027-01-19', NOW, NY)).toBe(true)
    expect(isPlanDate('2027-01-20', NOW, NY)).toBe(false)
    expect(isPlanDate('2026-12-19', NOW, NY)).toBe(false)
    expect(isPlanDate('2026-02-30', NOW, NY)).toBe(false)
    expect(isPlanDate('12/26/2026', NOW, NY)).toBe(false)
    expect(isPlanDate(null, NOW, NY)).toBe(false)
  })

  it('reads Today in the member’s zone, not the server’s', () => {
    // 10 PM Sunday in New York is already Monday in UTC.
    const late = new Date('2026-12-21T03:00:00Z')
    expect(todayOf(late, NY)).toBe('2026-12-20')
    expect(todayOf(late, 'UTC')).toBe('2026-12-21')
    expect(minutesNow(late, NY)).toBe(22 * 60)
    expect(isPlanDate('2026-12-20', late, NY)).toBe(true)
    expect(isPlanDate('2026-12-20', late, 'UTC')).toBe(false)
    expect(isPlanDate('2027-01-20', late, 'UTC')).toBe(true)
    expect(isPlanDate('2027-01-20', late, NY)).toBe(false)
    // A bad zone falls back to New York.
    expect(todayOf(late, 'Not/AZone')).toBe('2026-12-20')
  })

  it('adds days across a month and a year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })
})

describe('date chips and headings', () => {
  it('offers Today, Tomorrow and the next weekend day, starting on This Saturday', () => {
    const chips = dateChips('2026-12-20') // a Sunday
    expect(chips).toEqual(['2026-12-20', '2026-12-21', '2026-12-26'])
    expect(startChip(chips)).toBe('2026-12-26')
    expect(chips.map((d) => chipLabel(d, '2026-12-20'))).toEqual(['Today', 'Tomorrow', 'Sat, Dec 26'])
    expect(chips.map((d) => chipHeading(d, '2026-12-20'))).toEqual([
      'Today, Dec 20',
      'Tomorrow, Dec 21',
      'This Saturday, Dec 26',
    ])
  })

  it('on a Saturday, Sunday is Tomorrow, so the third chip is next Saturday', () => {
    const chips = dateChips('2026-12-26')
    expect(chips).toEqual(['2026-12-26', '2026-12-27', '2027-01-02'])
    expect(startChip(chips)).toBe('2026-12-26')
    expect(chips.map((d) => chipLabel(d, '2026-12-26'))).toEqual(['Today', 'Tomorrow', 'Sat, Jan 2'])
    expect(chipHeading('2026-12-26', '2026-12-26')).toBe('Today, Dec 26')
    expect(chipHeading('2027-01-02', '2026-12-26')).toBe('Next Saturday, Jan 2')
  })

  it('on a Friday, the weekend chip is Sunday', () => {
    expect(dateChips('2026-12-25')).toEqual(['2026-12-25', '2026-12-26', '2026-12-27'])
    expect(startChip(dateChips('2026-12-25'))).toBe('2026-12-26')
  })

  it('starts on the third chip, else Today, when no chip is a Saturday', () => {
    expect(startChip(['2026-12-21', '2026-12-22', '2026-12-27'])).toBe('2026-12-27')
    expect(startChip(['2026-12-21'])).toBe('2026-12-21')
  })

  it('heads a date by how far off it is', () => {
    expect(chipHeading('2026-12-24', '2026-12-20')).toBe('This Thursday, Dec 24')
    expect(chipHeading('2026-12-29', '2026-12-20')).toBe('Next Tuesday, Dec 29')
    expect(chipHeading('2027-01-02', '2026-12-20')).toBe('Next Saturday, Jan 2')
    expect(chipHeading('2027-01-05', '2026-12-20')).toBe('Tuesday, Jan 5')
  })

  it('starts a week on Monday', () => {
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14') // Sunday ends the week
    expect(weekStartOf('2026-12-21')).toBe('2026-12-21')
    expect(weekStartOf('2026-12-26')).toBe('2026-12-21')
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28')
  })
})

describe('the reminder window', () => {
  it('is for tomorrow, from 6 PM to before 9 PM local only', () => {
    expect(reminderDate(new Date('2026-12-20T22:59:00Z'), NY)).toBeNull() // 5:59 PM
    expect(reminderDate(new Date('2026-12-20T23:00:00Z'), NY)).toBe('2026-12-21') // 6 PM
    expect(reminderDate(new Date('2026-12-21T01:59:00Z'), NY)).toBe('2026-12-21') // 8:59 PM
    expect(reminderDate(new Date('2026-12-21T02:00:00Z'), NY)).toBeNull() // 9 PM
    expect(reminderDate(new Date('2026-12-20T15:00:00Z'), NY)).toBeNull() // 10 AM
    // The same instant is 3 PM in Los Angeles: not yet.
    expect(reminderDate(new Date('2026-12-20T23:00:00Z'), 'America/Los_Angeles')).toBeNull()
  })
})

// ─── Hours ───────────────────────────────────────────────────────────────────

describe('a day’s hours', () => {
  const open = (o: string, c: string) => ({ open: o, close: c, closed: false })
  const week: WeeklyHours = {
    monday: open('09:00', '17:00'),
    tuesday: open('09:00', '17:00'),
    wednesday: open('09:00', '17:00'),
    thursday: open('09:00', '17:00'),
    friday: open('09:00', '20:00'),
    saturday: open('10:00', '16:00'),
    sunday: { open: '00:00', close: '00:00', closed: true },
  }
  const override = (over: Partial<HoursOverride>): HoursOverride => ({
    date: '2026-12-26',
    closed: false,
    open: null,
    close: null,
    label: null,
    ...over,
  })

  it('reads that weekday’s hours, null when closed or not listed', () => {
    expect(dayHours(week, '2026-12-26', null)).toEqual(open('10:00', '16:00')) // Saturday
    expect(dayHours(week, '2026-12-25', null)).toEqual(open('09:00', '20:00')) // Friday
    expect(dayHours(week, '2026-12-20', null)).toBeNull() // Sunday, closed
    expect(dayHours(null, '2026-12-26', null)).toBeNull()
  })

  it('lets Holiday Hours win over the week', () => {
    expect(dayHours(week, '2026-12-26', override({ open: '12:00', close: '14:00' }))).toEqual(open('12:00', '14:00'))
    expect(dayHours(week, '2026-12-26', override({ closed: true }))).toBeNull()
    // Open on a day the week says closed.
    expect(dayHours(week, '2026-12-20', override({ date: '2026-12-20', open: '11:00', close: '15:00' }))).toEqual(
      open('11:00', '15:00')
    )
    // An open override with no times is bad data: back to the week.
    expect(dayHours(week, '2026-12-26', override({ open: '12:00' }))).toEqual(open('10:00', '16:00'))
    expect(dayHours(null, '2026-12-26', override({ open: '12:00', close: '14:00' }))).toEqual(open('12:00', '14:00'))
  })

  it('turns HH:MM hours into minutes, past midnight and all day', () => {
    expect(hoursMinutes({ open: '10:00', close: '16:00' })).toEqual({ open: 600, close: 960 })
    expect(hoursMinutes({ open: '18:00', close: '02:00' })).toEqual({ open: 1080, close: 1560 })
    expect(hoursMinutes({ open: '00:00', close: '00:00' })).toEqual({ open: 0, close: 1440 })
    expect(hoursMinutes({ open: 'noon', close: '16:00' })).toBeNull()
  })

  it('knows the dates hours may differ, and only those', () => {
    for (const d of ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-06-19', '2027-07-04', '2026-11-11'])
      expect(hoursMayDiffer(d), d).toBe(true)
    expect(hoursMayDiffer('2027-01-18')).toBe(true) // third Monday in January
    expect(hoursMayDiffer('2027-02-15')).toBe(true) // third Monday in February
    expect(hoursMayDiffer('2027-05-31')).toBe(true) // last Monday in May
    expect(hoursMayDiffer('2027-09-06')).toBe(true) // first Monday in September
    expect(hoursMayDiffer('2027-10-11')).toBe(true) // second Monday in October
    expect(hoursMayDiffer('2026-11-26')).toBe(true) // fourth Thursday in November
    for (const d of ['2026-12-26', '2027-01-11', '2027-01-25', '2027-05-24', '2026-11-19', 'not-a-date'])
      expect(hoursMayDiffer(d), d).toBe(false)
    expect(mayDifferLine('2026-12-25')).toBe('Hours May Differ Dec 25 · Check Before You Go')
  })

  it('shows the hours line a stop carries', () => {
    n = 0
    expect(hoursLine(place({ kind: 'culture', hours: H('10:00', '16:00') }))).toBe('Open 10 AM to 4 PM')
    expect(hoursLine(place({ kind: 'drinks', hours: H('00:00', '00:00') }))).toBe('Open All Day')
    expect(hoursLine(place({ kind: 'shop' }))).toBe(CHECK_HOURS)
    const note = mayDifferLine('2026-12-25')
    expect(hoursLine(place({ kind: 'shop', note }))).toBe(note)
    expect(hoursLine(place({ kind: 'shop', hours: H('10:00', '14:00'), note }))).toBe(`Open 10 AM to 2 PM · ${note}`)
    expect(hoursLine(place({ kind: 'shop', closed: true }))).toBe('Closed That Day')
    expect(hoursLine(place({ kind: 'show', event: { starts: 14 * 60, minutes: 120 } }))).toBe('Event · 2 PM to 4 PM')
  })
})

// ─── The window ──────────────────────────────────────────────────────────────

describe('the window', () => {
  it('has four chips with their times, and Daytime is the default', () => {
    expect(WINDOWS.morning).toMatchObject({ start: 480, until: 720 })
    expect(WINDOWS.afternoon).toMatchObject({ start: 720, until: 1020 })
    expect(WINDOWS.evening).toMatchObject({ start: 1020, until: 1320 })
    expect(WINDOWS.daytime).toMatchObject({ start: 600, until: 1080 })
    expect([DEFAULT_START, DEFAULT_UNTIL]).toEqual([600, 1080])
    expect(windowOf(1020, 1320)).toBe('evening')
    expect(windowOf(600, 1080)).toBe('daytime')
    expect(windowOf(600, 1020)).toBeNull()
    expect(rangeLabel(WINDOWS.morning.start, WINDOWS.morning.until)).toBe('8 AM to 12 PM')
    expect(rangeLabel(WINDOWS.afternoon.start, WINDOWS.afternoon.until)).toBe('12 to 5 PM')
    expect(rangeLabel(WINDOWS.daytime.start, WINDOWS.daytime.until)).toBe('10 AM to 6 PM')
  })

  it('offers From 6:00 AM to 11:30 PM and Until 6:30 AM to Midnight, half-hourly', () => {
    expect(FROM_CHOICES).toHaveLength(36)
    expect([FROM_CHOICES[0], FROM_CHOICES[35]]).toEqual([360, 1410])
    expect(UNTIL_CHOICES).toHaveLength(36)
    expect([UNTIL_CHOICES[0], UNTIL_CHOICES[35]]).toEqual([390, MIDNIGHT])
    expect(timeOption(720)).toBe('12:00 PM Noon')
    expect(timeOption(MIDNIGHT)).toBe('12:00 AM Midnight')
    expect(timeOption(630)).toBe('10:30 AM')
  })

  it('stores Midnight as 24:00 and reads it back as 1440', () => {
    expect(MIDNIGHT).toBe(1440)
    expect(fromUntil('24:00')).toBe(1440)
    expect(fromUntil('24:00:00')).toBe(1440)
    expect(fromUntil('22:30')).toBe(1350)
    expect(fromUntil('24:30')).toBeNull()
    expect(fromHHMM('24:00')).toBeNull() // a From is never Midnight
    expect(untilHHMM(1440)).toBe('24:00')
    expect(untilHHMM(1350)).toBe('22:30')
    expect(untilHHMM(fromUntil('24:00')!)).toBe('24:00')
    expect(rangeLabel(1320, MIDNIGHT)).toBe('10 PM to Midnight')
    expect(rangeLabel(1020, MIDNIGHT)).toBe('5 PM to Midnight')
    expect(rangeLabel(1080, 1320)).toBe('6 to 10 PM')
    expect(busyLabel({ starts: 1380, ends: MIDNIGHT })).toBe('11:00 PM to 12:00 AM')
  })

  it('writes the status line, with the Busy part only when there is Busy', () => {
    expect(statusLine({ start: 600, until: 1080, busy: [] })).toBe('8 Hours')
    expect(statusLine({ start: 600, until: 1080, busy: [{ starts: 780, ends: 900 }] })).toBe(
      '8 Hours · 6 Hours to Plan Around Busy'
    )
    expect(statusLine({ start: 600, until: 1080, busy: [{ starts: 780, ends: 870 }] })).toBe(
      '8 Hours · 6.5 Hours to Plan Around Busy'
    )
    expect(statusLine({ start: 1020, until: 1080, busy: [] })).toBe('1 Hour')
  })

  it('takes Busy and 15 minutes either side out of the window', () => {
    expect(freeSpans({ start: 600, until: 1080, busy: [{ starts: 780, ends: 840 }] })).toEqual([
      { start: 600, end: 765 },
      { start: 855, end: 1080 },
    ])
    // Busy at the very start: nothing before it.
    expect(freeSpans({ start: 600, until: 1080, busy: [{ starts: 600, ends: 660 }] })).toEqual([{ start: 675, end: 1080 }])
    // Out of order in, in order out.
    expect(
      freeSpans({
        start: 600,
        until: 1080,
        busy: [
          { starts: 900, ends: 960 },
          { starts: 690, ends: 720 },
        ],
      })
    ).toEqual([
      { start: 600, end: 675 },
      { start: 735, end: 885 },
      { start: 975, end: 1080 },
    ])
  })

  it('names what’s wrong with a window before anything is built', () => {
    const w = (start: number, until: number, busy: Busy[] = []) => ({ start, until, busy })
    expect(windowState(w(600, 1080), null)).toBe('ok')
    expect(windowState(w(600, 600), null)).toBe('until-before-from')
    expect(windowState(w(600, 540), null)).toBe('until-before-from')
    expect(windowState(w(600, 1080), 1080)).toBe('passed')
    expect(windowState(w(600, 720, [{ starts: 600, ends: 720 }]), null)).toBe('busy-full')
    expect(windowState(w(600, 640), null)).toBe('too-short')
    // Busy leaves 15 minutes either side: no room.
    expect(windowState(w(600, 720, [{ starts: 630, ends: 690 }]), null)).toBe('too-short')
    // Today: the window starts now.
    expect(windowState(w(600, 1080), 1000)).toBe('ok')
    expect(windowState(w(600, 1080), 1050)).toBe('too-short')
    expect(startFrom(600, 607)).toBe(615)
    expect(startFrom(600, 540)).toBe(600)
    expect(startFrom(600, null)).toBe(600)
  })
})

describe('Busy refusals', () => {
  it('refuses Until at or before From', () => {
    expect(scheduleError(600, 600, [])).toBe('Pick an Until Time After 10:00 AM.')
    expect(scheduleError(600, 540, [])).toBe('Pick an Until Time After 10:00 AM.')
    expect(scheduleError(600, 1080, [])).toBeNull()
    expect(scheduleError(1320, MIDNIGHT, [{ starts: 1380, ends: MIDNIGHT }])).toBeNull()
  })

  it('refuses an overlap, but not Busy times that touch', () => {
    const busy = [
      { starts: 780, ends: 900 },
      { starts: 840, ends: 960 },
    ]
    expect(busyProblem(busy, 600, 1080)).toEqual({ index: 1, kind: 'overlap', other: busy[0] })
    expect(scheduleError(600, 1080, busy)).toBe('Overlaps Your 1:00 PM to 3:00 PM Busy Time.')
    expect(
      busyProblem(
        [
          { starts: 780, ends: 840 },
          { starts: 840, ends: 900 },
        ],
        600,
        1080
      )
    ).toBeNull()
  })

  it('refuses Busy outside the window, ending before it starts, and more than 4', () => {
    expect(busyProblem([{ starts: 540, ends: 660 }], 600, 1080)).toEqual({ index: 0, kind: 'outside' })
    expect(busyProblem([{ starts: 1020, ends: 1140 }], 600, 1080)).toEqual({ index: 0, kind: 'outside' })
    expect(scheduleError(600, 1080, [{ starts: 1020, ends: 1140 }])).toBe('Keep Busy Times Inside Your Window.')
    expect(busyProblem([{ starts: 900, ends: 840 }], 600, 1080)).toEqual({ index: 0, kind: 'order' })
    expect(scheduleError(600, 1080, [{ starts: 900, ends: 900 }])).toBe('Pick a Busy End Time After Its Start.')
    const five = Array.from({ length: MAX_BUSY + 1 }, (_, i) => ({ starts: 600 + i * 60, ends: 630 + i * 60 }))
    expect(MAX_BUSY).toBe(4)
    expect(busyProblem(five.slice(0, 4), 600, 1080)).toBeNull()
    expect(busyProblem(five, 600, 1080)).toEqual({ index: 4, kind: 'outside' })
    expect(scheduleError(600, 1080, five)).toBe('Keep Busy Times Inside Your Window.')
  })
})

// ─── Kinds and travel ────────────────────────────────────────────────────────

describe('visit kinds', () => {
  it('reads the category, then its parent', () => {
    expect(visitKind('Cafes & Coffee', 'Food & Dining')).toBe('coffee')
    expect(visitKind('Restaurants', 'Food & Dining')).toBe('meal')
    expect(visitKind('Bars & Lounges', 'Food & Dining')).toBe('drinks')
    expect(visitKind('Museums & Galleries', 'Arts & Culture')).toBe('culture')
    expect(visitKind('Clothing Boutiques', 'Fashion & Apparel')).toBe('shop')
    expect(visitKind('Food & Dining', null)).toBe('meal')
  })

  it('counts appointment-only services as services, and no category as general', () => {
    expect(visitKind('Dentists', 'Healthcare')).toBe('service')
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
    const t = travelBetween(a, { lat: LAT + 0.05, lng: LNG }, 'drive')
    expect(t.miles).toBeCloseTo(3.45, 1)
    expect(travelLabel(t)).toBe(`About ${t.minutes} min drive · 3.5 mi`)
    const unknown = travelBetween(a, { lat: null, lng: null }, 'walk')
    expect(unknown).toEqual({ mode: 'walk', minutes: 15, miles: null })
    expect(travelLabel(unknown)).toBe('No Map Pin · About 15 min')
    expect(travelLabel(travelBetween(a, a, 'drive'))).toBe('Next Door · About 5 min')
    expect(travelLabel({ mode: 'walk', minutes: 0, miles: 0 })).toBe('Next Door')
    // A few steps over is next door, not a drive (Creative 12-21).
    const hop = { mode: 'drive' as const, minutes: 10, miles: 0.02 }
    expect(travelLabel(hop)).toBe('Next Door · About 10 min')
    expect(nextDoor(hop)).toBe(true)
    expect(nextDoor({ minutes: 15, miles: null })).toBe(false)
    expect(travelLabel({ ...t, from: 'Long Table Kitchen' })).toBe(`About ${t.minutes} min drive · 3.5 mi · from Long Table Kitchen`)
  })
})

// ─── Build My Day ────────────────────────────────────────────────────────────

describe('Build My Day', () => {
  it('fills the Daytime window from From to Until, never a service, never a place twice', () => {
    const { timed, s, empty } = build(town())
    expect(empty).toBe(false)
    expect(timed.length).toBeGreaterThanOrEqual(3)
    expect(timed.length).toBeLessThanOrEqual(6)
    expect(timed[0]!.starts).toBe(DEFAULT_START)
    expect(timed[0]!.place.kind).toBe('coffee')
    expect(timed.map((t) => t.place.kind)).not.toContain('service')
    expect(new Set(timed.map((t) => t.place.id)).size).toBe(timed.length)
    expectFits(timed, s)
    // Lunch waits for 11:30.
    const lunch = timed.find((t) => t.place.kind === 'meal')!
    expect(lunch.starts).toBeGreaterThanOrEqual(11 * 60 + 30)
  })

  it('keeps every stop clear of Busy and its 15 minutes, and measures the trip after it from the stop before', () => {
    const busy = [{ starts: 13 * 60, ends: 14 * 60 }]
    const { timed, s } = build(town(), { busy })
    expectFits(timed, s)
    const after = timed.filter((t) => t.starts >= 14 * 60)
    expect(after.length).toBeGreaterThan(0)
    expect(timed.filter((t) => t.ends <= 13 * 60).length).toBeGreaterThan(0)
    const first = after[0]!
    const before = timed[timed.indexOf(first) - 1]!
    expect(first.afterBusy).toBe(true)
    expect(first.travel).toEqual({ ...travelBetween(before.place, first.place, 'drive'), from: before.place.name })
    expect(travelLabel(first.travel!)).toMatch(new RegExp(`· from ${before.place.name}$`))
    expect(first.starts).toBeGreaterThanOrEqual(14 * 60 + Math.max(BUSY_BUFFER, first.travel!.minutes))
    expect(first.leaveBy).toBe(first.starts - first.travel!.minutes)
    expect(first.leaveBy).toBeGreaterThanOrEqual(14 * 60)
    expect(timed.filter((t) => t.afterBusy)).toHaveLength(1)
  })

  it('fits around two Busy times', () => {
    const busy = [
      { starts: 11 * 60, ends: 12 * 60 },
      { starts: 15 * 60, ends: 16 * 60 },
    ]
    const { timed, s } = build(town(), { busy })
    expect(timed.length).toBeGreaterThan(0)
    expectFits(timed, s)
  })

  it('ends by Until, in every window chip', () => {
    for (const w of Object.values(WINDOWS)) {
      const { timed, s } = build(town(), { start: w.start, until: w.until })
      expect(timed.length, w.label).toBeGreaterThan(0)
      expectFits(timed, s)
    }
  })

  it('makes Just One Stop a single stop inside the window', () => {
    const { stops, timed, s } = build(town(), { oneStop: true })
    expect(stops).toHaveLength(1)
    expectFits(timed, s)
    expect(timed[0]!.place.kind).not.toBe('service')
    // A breakfast window gets coffee.
    const early = build(town(), { start: 8 * 60, until: 10 * 60, oneStop: true })
    expect(early.timed.map((t) => t.place.kind)).toEqual(['coffee'])
    // A window that opens at lunch gets lunch; an Evening window gets dinner.
    const lunch = build(town(), { start: 11 * 60, until: 14 * 60, oneStop: true })
    expect(lunch.timed.map((t) => t.place.kind)).toEqual(['meal'])
    const dinner = build(town(), { start: WINDOWS.evening.start, until: WINDOWS.evening.until, oneStop: true })
    expect(dinner.timed.map((t) => t.place.kind)).toEqual(['meal'])
    expectFits(dinner.timed, dinner.s)
  })

  it('makes Just One Stop wait for the meal a window holds', () => {
    // 10 AM to 6 PM holds lunch: lunch at 11:30, not coffee at 10.
    const day = build(town(), { start: 10 * 60, until: 18 * 60, oneStop: true })
    expect(day.timed.map((t) => [t.place.kind, t.starts])).toEqual([['meal', 11 * 60 + 30]])
    expectFits(day.timed, day.s)
    // 3 to 8 PM holds dinner: dinner at 5, not the gallery at 3.
    const late = build(town(), { start: 15 * 60, until: 20 * 60, oneStop: true })
    expect(late.timed.map((t) => [t.place.kind, t.starts])).toEqual([['meal', 17 * 60]])
    expectFits(late.timed, late.s)
  })

  it('gives Just One Stop a place at From when no meal fits, and a preferred place first', () => {
    const noMeals = town().filter((p) => p.kind !== 'meal')
    const day = build(noMeals, { start: 10 * 60, until: 18 * 60, oneStop: true })
    expect(day.timed).toHaveLength(1)
    expect(day.timed[0]!.starts).toBe(10 * 60)
    const pool = town()
    const gallery = pool.find((p) => p.name === 'Loom Gallery')!
    const liked = build(pool, { start: 10 * 60, until: 18 * 60, oneStop: true, prefer: [gallery.id] })
    expect(liked.timed.map((t) => [t.place.id, t.starts])).toEqual([[gallery.id, 10 * 60]])
  })

  it('gives an Evening window dinner, then drinks or a show: never coffee or a class', () => {
    const { timed, s } = build(town(), { start: WINDOWS.evening.start, until: WINDOWS.evening.until })
    expectFits(timed, s)
    const kinds = timed.map((t) => t.place.kind)
    expect(kinds[0]).toBe('meal')
    expect(timed[0]!.starts).toBeGreaterThanOrEqual(17 * 60)
    expect(timed[0]!.minutes).toBe(90) // dinner runs longer than lunch
    expect(kinds.slice(1).some((k) => k === 'drinks' || k === 'show')).toBe(true)
    expect(kinds).not.toContain('coffee')
    expect(kinds).not.toContain('class')
    expect(kinds.filter((k) => k === 'meal')).toHaveLength(1)
  })

  it('gives a short weekday lunch window one stop: lunch', () => {
    const { timed, s } = build(town(), { start: 12 * 60, until: 13 * 60 + 30 })
    expect(timed.map((t) => t.place.kind)).toEqual(['meal'])
    expect(timed[0]!.minutes).toBe(75)
    expectFits(timed, s)
  })

  it('says when nothing fits', () => {
    n = 0
    const closed = [place({ kind: 'coffee', closed: true }), place({ kind: 'service' })]
    expect(buildDay(closed, sched())).toEqual({ stops: [], empty: true })
    expect(canBuild(closed)).toBe(false)
    // A bar alone can't fill a morning.
    const bar = [place({ kind: 'drinks', hours: H('16:00', '02:00') })]
    expect(buildDay(bar, sched({ start: 480, until: 720 })).empty).toBe(true)
    expect(canBuild(bar)).toBe(true)
  })

  it('treats a place listed twice (same name, same city) as one place', () => {
    const pool = town()
    const twin = { ...pool[3]!, id: 'twin', name: ' paper & thread books ', lat: pool[3]!.lat! + 0.0001 }
    pool.push(twin)
    const { timed } = build(pool)
    expect(timed.filter((t) => t.place.name.trim().toLowerCase() === 'paper & thread books').length).toBeLessThanOrEqual(1)
    const adds = addOptions(timed, pool, 'drive').map((x) => x.place.name.trim().toLowerCase())
    expect(adds.length).toBe(new Set(adds).size)
    expect(addOptions([], [pool[3]!, { ...twin, city: 'Decatur' }], 'drive')).toHaveLength(2)
  })

  it('never puts a place where it is closed, or past its closing time', () => {
    const pool = town()
    pool.push(place({ kind: 'culture', name: 'Shut Hall', closed: true, source: 'saved' }))
    const { timed } = build(pool)
    expect(timed.map((t) => t.place.name)).not.toContain('Shut Hall')
    for (const t of timed) if (t.place.hours) expect(t.ends).toBeLessThanOrEqual(t.place.hours.close)
  })

  it('keeps every leg within reach: 1.5 mi on foot', () => {
    const pool = town()
    pool.push(place({ kind: 'culture', name: 'Far Saved Gallery', source: 'saved', lat: LAT + 0.3 }))
    const { timed } = build(pool, { mode: 'walk' })
    expect(timed.map((t) => t.place.name)).not.toContain('Far Saved Gallery')
    for (const t of timed.slice(1)) if (t.travel?.miles != null) expect(t.travel.miles).toBeLessThanOrEqual(1.5)
  })

  it('holds a saved event at its time and fills around it', () => {
    const pool = town()
    const show = place({ kind: 'show', name: 'Afternoon Matinee', source: 'saved', event: { starts: 14 * 60, minutes: 120 } })
    pool.push(show)
    const { timed } = build(pool)
    const at = timed.find((t) => t.place.id === show.id)!
    expect([at.starts, at.ends]).toEqual([14 * 60, 16 * 60])
    const i = timed.indexOf(at)
    if (i > 0) expect(timed[i - 1]!.ends + at.travel!.minutes).toBeLessThanOrEqual(14 * 60)
  })

  it('leaves out a saved event that lands in Busy', () => {
    const pool = town()
    const show = place({ kind: 'show', name: 'Busy Hour Matinee', source: 'saved', event: { starts: 14 * 60, minutes: 60 } })
    pool.push(show)
    const { timed } = build(pool, { busy: [{ starts: 14 * 60 + 30, ends: 15 * 60 + 30 }] })
    expect(timed.map((t) => t.place.id)).not.toContain(show.id)
  })

  describe('when nothing fits right away, it looks later (ticket 470)', () => {
    const coffee = () => place({ kind: 'coffee', name: 'Coffee', hours: H('07:00', '15:00') })
    const lunch = () => place({ kind: 'meal', name: 'Lunch Spot', hours: H('11:00', '22:00') })
    const row = (timed: readonly TimedStop[]) => timed.map((t) => [t.place.name, clock(t.starts)])

    it('goes on to lunch after a 10 AM coffee with no shop or museum near', () => {
      n = 0
      const { timed, s } = build([coffee(), lunch()])
      expect(row(timed)).toEqual([['Coffee', '10:00 AM'], ['Lunch Spot', '11:30 AM']])
      expectFits(timed, s)
    })

    it('has lunch, then the museum and shop that open at noon', () => {
      n = 0
      const pool = [
        coffee(),
        lunch(),
        place({ kind: 'shop', name: 'Shop Noon', hours: H('12:00', '18:00') }),
        place({ kind: 'culture', name: 'Museum Noon', hours: H('12:00', '18:00') }),
      ]
      const { timed, s } = build(pool)
      expect(timed.map((t) => t.place.name)).toEqual(['Coffee', 'Lunch Spot', 'Museum Noon', 'Shop Noon'])
      expectFits(timed, s)
    })

    it('starts the day at lunch when nothing is open at From', () => {
      n = 0
      const { timed, s, empty } = build([lunch()])
      expect(empty).toBe(false)
      expect(row(timed)).toEqual([['Lunch Spot', '11:30 AM']])
      expectFits(timed, s)
    })

    it('leaves two hours free at most between stops', () => {
      n = 0
      const late = (open: string) => [coffee(), place({ kind: 'shop', name: 'Late Shop', hours: H(open, '18:00') })]
      expect(build(late('12:30')).timed.map((t) => t.place.name)).toEqual(['Coffee', 'Late Shop'])
      expect(build(late('14:00')).timed.map((t) => t.place.name)).toEqual(['Coffee'])
    })

    it('still keeps a saved event at its time', () => {
      n = 0
      const show = place({ kind: 'show', name: 'Matinee', source: 'saved', event: { starts: 14 * 60, minutes: 120 } })
      const { timed, s } = build([coffee(), lunch(), show])
      expect(row(timed)).toEqual([['Coffee', '10:00 AM'], ['Lunch Spot', '11:30 AM'], ['Matinee', '2:00 PM']])
      expectFits(timed, s)
    })

    it('still keeps clear of Busy', () => {
      n = 0
      const { timed, s } = build([coffee(), lunch()], { busy: [{ starts: 11 * 60 + 30, ends: 12 * 60 + 30 }] })
      expect(timed.map((t) => t.place.name)).toEqual(['Coffee', 'Lunch Spot'])
      expectFits(timed, s)
    })
  })

  it('keeps lunch planned for after Busy after it, not at 10 AM before it', () => {
    n = 0
    const pool = [
      place({ kind: 'coffee', name: 'Coffee', hours: H('07:00', '15:00') }),
      place({ kind: 'meal', name: 'Early Kitchen', hours: H('07:00', '22:00') }),
    ]
    const { timed, s } = build(pool, { start: 8 * 60, busy: [{ starts: 11 * 60, ends: 12 * 60 }] })
    expect(timed.map((t) => t.place.name)).toEqual(['Coffee', 'Early Kitchen'])
    expect(timed[1]!.starts).toBeGreaterThanOrEqual(12 * 60 + BUSY_BUFFER)
    expectFits(timed, s)
  })

  describe('with no start point and places in two cities (ticket 470)', () => {
    const two = (over: Partial<PlannerPlace> = {}) => {
      n = 0
      const west = { lat: 34, lng: -118.33 }
      return [
        place({ kind: 'coffee', name: 'Far Coffee', source: 'pick', ...over }),
        place({ kind: 'coffee', name: 'West Coffee', ...west }),
        place({ kind: 'shop', name: 'West Shop', ...west }),
        place({ kind: 'meal', name: 'West Table', ...west }),
        place({ kind: 'culture', name: 'West Gallery', ...west }),
      ]
    }
    const names = (timed: readonly TimedStop[]) => timed.map((t) => t.place.name)

    it('takes the city that fills the day, not a pick on its own in another', () => {
      const { timed, s } = build(two())
      expect(timed).toHaveLength(4)
      expect(names(timed)).not.toContain('Far Coffee')
      expectFits(timed, s)
    })

    it('never drops a save, or a place they asked for, to do it', () => {
      expect(names(build(two({ source: 'saved' })).timed)).toEqual(['Far Coffee'])
      const pool = two()
      expect(names(build(pool, { prefer: [pool[0]!.id] }).timed)).toEqual(['Far Coffee'])
    })

    it('stays near a known start point', () => {
      const pool = two()
      const built = buildDay(pool, { ...sched(), origin: { lat: LAT, lng: LNG } })
      expect(built.stops.map((x) => x.id)).toEqual([pool[0]!.id])
    })
  })

  it('starts with the places Tell Us Your Day picked', () => {
    const ids = build(town(), { prefer: ['p4', 'p9'] }).timed.map((t) => t.place.id)
    expect(ids).toContain('p4')
    expect(ids).toContain('p9')
  })
})

// ─── Retime and edits ───────────────────────────────────────────────────────

describe('retime and edits', () => {
  const pool = town()
  const places = mapOf(pool)
  const opts = sched()
  const day: PlanStop[] = [
    { id: 'p1', minutes: 45 },
    { id: 'p2', minutes: 75 },
    { id: 'p4', minutes: 45 },
  ]

  it('keeps clear of Busy after an edit, the trip in from the stop before Busy', () => {
    const busy = [{ starts: 11 * 60, ends: 12 * 60 }]
    const timed = retime(day, places, { ...opts, busy })
    const leg = travelBetween(places.get('p1')!, places.get('p2')!, 'drive')
    expect(timed[0]!.starts).toBe(600)
    expect(timed[0]!.leaveBy).toBeNull()
    expect(timed[1]!.starts).toBe(12 * 60 + Math.max(BUSY_BUFFER, leg.minutes))
    expect(timed[1]!.afterBusy).toBe(true)
    expect(timed[1]!.travel).toEqual({ ...leg, from: places.get('p1')!.name })
    expect(timed[1]!.leaveBy).toBe(timed[1]!.starts - leg.minutes)
    expect(timed[2]!.afterBusy).toBeUndefined()
    expectFits(timed, { ...opts, busy })
    // A longer coffee would run into Busy's 15 minutes: it moves after Busy, and the rest follow.
    const longer = retime(
      day.map((s, i) => (i === 0 ? { ...s, minutes: 60 } : s)),
      places,
      { ...opts, busy }
    )
    expect(longer[0]!.starts).toBe(12 * 60 + BUSY_BUFFER)
    expect(longer[0]!.afterBusy).toBe(true)
    expect(longer[1]!.afterBusy).toBeUndefined()
    expectFits(longer, { ...opts, busy })
  })

  it('says a stop runs past Until, Midnight included', () => {
    const tight = retime(day, places, { ...opts, until: 11 * 60 })
    expect(tight[0]!.help).not.toContain('Runs Past 11 AM')
    expect(tight[1]!.help).toContain('Runs Past 11 AM')
    n = 100
    const late = place({ kind: 'drinks', name: 'Last Call Lounge', hours: H('16:00', '02:00') })
    const atNight = retime([{ id: late.id, minutes: 90 }], mapOf([late]), sched({ start: 23 * 60, until: MIDNIGHT }))
    expect(atNight[0]!.help).toContain('Runs Past Midnight')
  })

  it('shifts every later time when a stop gets longer', () => {
    const before = retime(day, places, opts)
    const after = retime(
      day.map((s, i) => (i === 0 ? { ...s, minutes: 90 } : s)),
      places,
      opts
    )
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
    const held = [
      { id: 'p1', minutes: 45 },
      { id: 'p3', minutes: 75, at: 11 * 60 + 30 },
    ]
    const moved = moveStop(held, 1, -1)
    expect(moved.map((s) => s.id)).toEqual(['p3', 'p1'])
    expect(moved[0]!.at).toBeUndefined()
    expect(moveStop(held, 0, -1)).toEqual(held)
  })

  it('waits for a place to open, and says when it would be closed', () => {
    const early = retime([{ id: 'p6', minutes: 90 }], places, opts) // supper club opens at 5
    expect(early[0]!.starts).toBe(17 * 60)
    expect(early[0]!.wait).toBe(7 * 60)
    const late = retime([{ id: 'p1', minutes: 45 }], places, sched({ start: 14 * 60 + 30 }))
    expect(late[0]!.help).toContain("Closes at 3 PM, so you'd have 30 min")
    const after = retime([{ id: 'p1', minutes: 45 }], places, sched({ start: 15 * 60 + 10 }))
    expect(after[0]!.help).toContain("Closes at 3 PM, you'd arrive 3:10 PM")
  })

  it('says when to leave for an event, and when you’d be late', () => {
    const show = place({
      id: 'matinee',
      kind: 'show',
      name: 'Matinee',
      lat: LAT + 3 * STEP,
      event: { starts: 11 * 60, minutes: 90 },
    })
    const all = new Map([...places, [show.id, show]])
    const onTime = retime(
      [
        { id: 'p1', minutes: 30 },
        { id: show.id, minutes: 90 },
      ],
      all,
      opts
    )
    expect(onTime[1]!.starts).toBe(11 * 60)
    expect(onTime[1]!.help[0]).toMatch(/^Starts at 11 AM, leave by \d{1,2}:\d\d AM$/)
    const late = retime(
      [
        { id: 'p1', minutes: 90 },
        { id: show.id, minutes: 90 },
      ],
      all,
      opts
    )
    expect(late[1]!.help[0]).toMatch(/^Starts at 11 AM, you'd arrive 11:\d\d AM$/)
  })

  it('drops a stop whose place is gone', () => {
    expect(retime([{ id: 'gone', minutes: 45 }, ...day], places, opts)).toHaveLength(3)
  })

  it('brings a saved day back as it was, waits and Busy included', () => {
    const s = sched({ busy: [{ starts: 13 * 60, ends: 14 * 60 }] })
    const built = buildDay(pool, s)
    const timed = retime(built.stops, places, s)
    const saved = timed.map((t) => ({ id: t.place.id, minutes: t.minutes, starts: t.starts }))
    const back = retime(restore(saved, places, s), places, s)
    expect(back.map((t) => [t.place.id, t.starts])).toEqual(timed.map((t) => [t.place.id, t.starts]))
  })

  it('swaps in a place of the same sort, never one already in the day', () => {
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
    const added = addStop(day, timed, options[0]!.place, opts.start)
    expect(added).toHaveLength(4)
    expect(added[3]!.id).toBe(options[0]!.place.id)
    expect(addStop(day, timed, pool[0]!, opts.start)).toHaveLength(3) // already in the day
  })
})

// ─── Hours Changed ───────────────────────────────────────────────────────────

describe('Hours Changed', () => {
  n = 200
  const gallery = place({ id: 'g', kind: 'culture', name: 'Indigo Gallery', hours: H('11:00', '18:00') })
  const late = place({ id: 'l', kind: 'meal', name: 'Half Past Kitchen', hours: H('11:30', '21:00') })
  const unlisted = place({ id: 'u', kind: 'shop', name: 'Unlisted Goods' })
  const show = place({
    id: 'e',
    kind: 'show',
    name: 'Morning Reading',
    hours: H('12:00', '20:00'),
    event: { starts: 600, minutes: 60 },
  })
  const places = mapOf([gallery, late, unlisted, show])

  it('says when a saved stop now opens after its saved time', () => {
    expect(hoursChanged([{ id: 'g', starts: 600 }], places)).toBe('Now Opens 11 AM')
    expect(
      hoursChanged(
        [
          { id: 'g', starts: 660 },
          { id: 'l', starts: 690 },
        ],
        places
      )
    ).toBeNull()
    expect(
      hoursChanged(
        [
          { id: 'g', starts: 660 },
          { id: 'l', starts: 660 },
        ],
        places
      )
    ).toBe('Now Opens 11:30 AM')
  })

  it('ignores events, places with no hours, and places that are gone', () => {
    expect(hoursChanged([{ id: 'e', starts: 600 }], places)).toBeNull()
    expect(hoursChanged([{ id: 'u', starts: 300 }], places)).toBeNull()
    expect(hoursChanged([{ id: 'gone', starts: 300 }], places)).toBeNull()
    expect(hoursChanged([], places)).toBeNull()
  })
})

// ─── Routes, the timeline, the card ─────────────────────────────────────────

describe('routes', () => {
  it('sends every stop to Google Maps in order, the last as the destination', () => {
    n = 0
    const a = place({ kind: 'coffee', name: 'Kiln Coffee', street: '12 Auburn Ave', city: 'Atlanta', state: 'GA', zip: '30303' })
    const b = place({ kind: 'culture', name: 'Loom', street: null, lat: 33.76, lng: -84.4 })
    const c = place({ kind: 'meal', name: 'Table', street: '9 Peach St', city: 'Atlanta', state: 'GA' })
    const nowhere = place({ kind: 'shop', street: null, lat: null, lng: null })
    const parsed = new URL(routeUrl([a, b, nowhere, c], 'walk')!)
    expect(parsed.origin + parsed.pathname).toBe('https://www.google.com/maps/dir/')
    expect(parsed.searchParams.get('api')).toBe('1')
    // Ticket 503: name and city only. Loom shows no address, so its pin never goes in either.
    expect(parsed.searchParams.get('destination')).toBe('Table, Atlanta, GA')
    expect(parsed.searchParams.get('waypoints')).toBe('Kiln Coffee, Atlanta, GA')
    expect(decodeURIComponent(parsed.search)).not.toMatch(/Auburn|Peach|30303|33\.76/)
    expect(parsed.searchParams.get('travelmode')).toBe('walking')
    expect(routeUrl([nowhere], 'drive')).toBeNull()
    expect(new URL(routeUrl([a], 'drive')!).searchParams.get('waypoints')).toBeNull()
  })

  it('splits into Route Before Busy and Route After Busy only when Busy splits the day', () => {
    const pool = town()
    const places = mapOf(pool)
    const day: PlanStop[] = [
      { id: 'p1', minutes: 45 },
      { id: 'p2', minutes: 75 },
      { id: 'p4', minutes: 45 },
    ]
    const busy = [{ starts: 11 * 60, ends: 12 * 60 }]
    const split = retime(day, places, sched({ busy }))
    const routes = dayRoutes(split, busy, 'drive')
    expect(routes.map((r) => r.label)).toEqual(['Route Before Busy', 'Route After Busy'])
    expect(new URL(routes[0]!.url).searchParams.get('waypoints')).toBeNull() // just the coffee
    expect(new URL(routes[1]!.url).searchParams.get('waypoints')).not.toBeNull() // gallery, then books

    const plain = retime(day, places, sched())
    expect(dayRoutes(plain, [], 'drive').map((r) => r.label)).toEqual(['Open Route in Google Maps'])
    // Busy after the last stop splits nothing.
    const evening = [{ starts: 17 * 60, ends: 18 * 60 }]
    expect(dayRoutes(plain, evening, 'drive').map((r) => r.label)).toEqual(['Open Route in Google Maps'])
    expect(dayRoutes([], [], 'drive')).toEqual([])
  })

  it('names the middle stretch between two Busy times', () => {
    const pool = town()
    const busy = [
      { starts: 11 * 60, ends: 11 * 60 + 30 },
      { starts: 13 * 60 + 30, ends: 14 * 60 },
    ]
    const timed = retime(
      [
        { id: 'p1', minutes: 45 },
        { id: 'p2', minutes: 75 },
        { id: 'p4', minutes: 45 },
      ],
      mapOf(pool),
      sched({ busy })
    )
    expectFits(timed, sched({ busy }))
    expect(dayRoutes(timed, busy, 'drive').map((r) => r.label)).toEqual([
      'Route Before Busy',
      'Route Between Busy Times',
      'Route After Busy',
    ])
  })
})

describe('the timeline', () => {
  it('puts stops and Busy bands in time order, Busy first on a tie', () => {
    const pool = town()
    const busy = [
      { starts: 15 * 60, ends: 16 * 60 },
      { starts: 11 * 60, ends: 12 * 60 },
    ]
    const timed = retime(
      [
        { id: 'p1', minutes: 45 },
        { id: 'p2', minutes: 75 },
      ],
      mapOf(pool),
      sched({ busy })
    )
    const items = timelineItems(timed, busy)
    expect(items.map((i) => (i.type === 'stop' ? `stop:${i.stop.place.id}` : `busy:${i.index}`))).toEqual([
      'stop:p1',
      'busy:1',
      'stop:p2',
      'busy:0',
    ])
    const tie = timelineItems([{ ...timed[0]!, starts: 15 * 60 }], busy)
    expect(tie.map((i) => i.type)).toEqual(['busy', 'busy', 'stop'])
  })

  it('sums up the day', () => {
    const { timed } = build(town(), { start: 600, until: 720 })
    expect(daySummary(timed)).toMatch(/^\d Stops? · 10 AM to \d{1,2}(:\d\d)? (AM|PM)$/)
    expect(daySummary(timed, 595)).toMatch(/^\d Stops? · 9:55 AM to /)
    expect(daySummary([])).toBe('')
  })
})

describe('the card', () => {
  const pool = town()
  const busy = [{ starts: 11 * 60, ends: 12 * 60 }]
  const timed = retime(
    [
      { id: 'p1', minutes: 45 },
      { id: 'p2', minutes: 75 },
      { id: 'p4', minutes: 45 },
    ],
    mapOf(pool),
    sched({ busy })
  )
  const others = [
    { date: '2026-12-29', start: 1080, until: 1320, stops: 2 },
    { date: '2027-01-02', start: 600, until: 1080, stops: 1 },
    { date: '2027-01-09', start: 480, until: 720, stops: 3 },
  ]
  const dates = dateChips('2026-12-20')
  const chips = dates.map((d) => ({ date: d, label: chipLabel(d, '2026-12-20'), heading: chipHeading(d, '2026-12-20') }))

  it('shows the next plan: heading, meta, two rows, More, routes and two other plans', () => {
    const card = composeDayCard({
      next: { date: '2026-12-26', start: 600, until: 1080, busy, timed, mode: 'drive' },
      others,
      chips,
      chosen: '2026-12-26',
      canBuild: true,
      reminder: 'on',
    })
    expect(card.show && card.mode).toBe('planned')
    if (!card.show || card.mode !== 'planned') return
    expect(card.heading).toBe('Saturday, Dec 26')
    expect(card.meta).toBe('10 AM to 6 PM · 3 Stops')
    expect(card.rows).toHaveLength(2)
    expect(card.rows[0]).toMatchObject({ time: '10 AM', purpose: 'Coffee', name: 'Morning Kiln Coffee', travel: null })
    expect(card.rows[1]!.travel).toMatch(/^About \d+ min drive · [\d.]+ mi · from Morning Kiln Coffee$/)
    expect(card.more).toBe(1)
    expect(card.routes.map((r) => r.label)).toEqual(['Route Before Busy', 'Route After Busy'])
    expect(card.others).toEqual([
      { date: '2026-12-29', label: 'Tue, Dec 29', meta: '6 to 10 PM · 2 Stops' },
      { date: '2027-01-02', label: 'Sat, Jan 2', meta: '10 AM to 6 PM · 1 Stop' },
    ])
    expect(card.reminder).toBe('on')
    // Busy never takes a row.
    expect(card.rows.map((r) => r.name)).not.toContain('Busy')
  })

  it('shows date chips to start when there’s no plan, or every planned place is gone', () => {
    const start = composeDayCard({ next: null, others: [], chips, chosen: startChip(dates), canBuild: true, reminder: 'off' })
    expect(start).toEqual({ show: true, mode: 'start', chips, chosen: '2026-12-26', reminder: 'off', knows: false })
    const emptied = composeDayCard({
      next: { date: '2026-12-26', start: 600, until: 1080, busy: [], timed: [], mode: 'drive' },
      others,
      chips,
      chosen: '2026-12-26',
      canBuild: true,
      reminder: 'none',
    })
    expect(emptied.show && emptied.mode).toBe('start')
  })

  it('hides with nowhere to go, or no chips', () => {
    expect(composeDayCard({ next: null, others: [], chips, chosen: '2026-12-26', canBuild: false, reminder: 'on' })).toEqual({
      show: false,
    })
    expect(composeDayCard({ next: null, others: [], chips: [], chosen: '2026-12-26', canBuild: true, reminder: 'on' })).toEqual({
      show: false,
    })
  })
})

describe('the table', () => {
  it('writes times for people and for the table', () => {
    expect(clock(600)).toBe('10:00 AM')
    expect(clock(13 * 60 + 35)).toBe('1:35 PM')
    expect(clock(24 * 60 + 30)).toBe('12:30 AM')
    expect(toHHMM(570)).toBe('09:30')
    expect(toHHMM(MIDNIGHT)).toBe('23:45') // no stop starts at Midnight
    expect(fromHHMM('09:30:00')).toBe(570)
    expect(fromHHMM('9:30')).toBeNull()
  })
})
