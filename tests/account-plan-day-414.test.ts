// =============================================================================
// Ticket 414 (My Account round 3, G0; founder 12-20): Plan Your Day.
//   * the card on My Account: planned (the next plan, its first stops, more
//     plans, Plan Another Day, Hide This Card) and start (date chips as radios,
//     Quick Plan), and the fine print
//   * the planner page: date chips, window chips, From and Until, Busy Time,
//     and the edge notices
//   * Add to Calendar: the .ics file, Busy only as "Busy" and only when asked,
//     its route, and the two old Saturday addresses redirecting
//   * the actions: signed in, flag on, a date Today to Today + 30, the zod
//     refusals, own row, update → insert → 23505 (never upsert), times worked
//     out again on the server; Clear; Hide This Card's cookie
// The engine is in account-day-planner-414, the reads in account-day-data-414,
// the reminder in notify-day-plan-414.
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  user: { id: '00000000-0000-4000-8000-000000000001' } as { id: string } | null,
  client: null as unknown,
  jar: { set: (..._a: unknown[]) => {}, delete: (..._a: unknown[]) => {} },
  loadPlanDay: null as unknown as (...a: unknown[]) => Promise<unknown>,
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => h.jar) }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  permanentRedirect: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}))
vi.mock('next/image', () => ({ default: (p: { src: string; alt: string }) => createElement('img', { src: p.src, alt: p.alt }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => h.client), createServiceClient: vi.fn() }))
vi.mock('@/lib/actions/account/tellUsYourDay', () => ({ tellUsYourDayAction: vi.fn() }))
vi.mock('@/lib/account/memberReads', () => ({
  memberTimezone: vi.fn(async () => 'America/New_York'),
  memberSavedIds: vi.fn(async () => [] as string[]),
  memberHome: vi.fn(async () => ({ hasPlace: false, city: null })),
}))
vi.mock('@/lib/account/dayPlanData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/account/dayPlanData')>()),
  loadPlanDay: (...a: unknown[]) => h.loadPlanDay(...a),
}))

import { revalidatePath } from 'next/cache'
import { permanentRedirect } from 'next/navigation'

import { GET as calendarGET } from '@/app/account/plan/calendar/route'
import { GET as oldCalendarGET } from '@/app/account/saturday/calendar/route'
import SaturdayMoved from '@/app/account/saturday/page'
import { CALENDAR_HREF, DayPlanner, type DayPlannerProps } from '@/components/account/plan/DayPlanner'
import { PLANNER_HREF, PlanYourDay, ReminderLine, REMINDER_SWITCH_HREF } from '@/components/account/refresh/member/PlanYourDay'
import { dayCalendar, foldLine, icsText } from '@/lib/account/dayCalendar'
import type { PlanDay } from '@/lib/account/dayPlanData'
import { composeDayCard, retime, type Busy, type DayCard, type PlannerPlace } from '@/lib/account/dayPlanner'
import { memberTimezone } from '@/lib/account/memberReads'
import { chipHeading, chipLabel, dateChips, startChip } from '@/lib/account/planDay'
import { PLAN_HIDE_COOKIE } from '@/lib/account/planHide'
import { PLAN_NEAR_COOKIE } from '@/lib/account/planNear'
import { clearDayPlanAction, hideDayCardAction, saveDayPlanAction, setPlanNearAction } from '@/lib/actions/account/dayPlan'

const NY = 'America/New_York'
// Seeded-style ids (version 0), as many listings have: the save must take them.
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const USER = id(1)
const KILN = id(10)
const LOOM = id(11)
const PRESS = id(12)

/** A UTC instant from a New York wall clock (December and January are EST, UTC-5). */
const nyAt = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`)
// Sunday 20 Dec 2026, 9 AM in New York. Plans open through Tue 19 Jan 2027.
const NOW = nyAt('2026-12-20', '09:00')
const TODAY = '2026-12-20'
const SAT = '2026-12-26'
const LAST = '2027-01-19'

const spot = (pid: string, name: string, over: Partial<PlannerPlace> = {}): PlannerPlace => ({
  id: pid,
  name,
  href: `/atlanta/business/${name.toLowerCase().replace(/[^a-z]+/g, '-')}`,
  imageSrc: null,
  area: 'Museums & Galleries',
  kind: 'culture',
  source: 'saved',
  lat: 33.75,
  lng: -84.39,
  street: '1 Peachtree St',
  city: 'Atlanta',
  state: 'GA',
  zip: '30303',
  hours: { open: 600, close: 1080 },
  closed: false,
  event: null,
  ...over,
})

const BUSY: Busy = { starts: 13 * 60, ends: 14 * 60 }

// ─── The card on My Account ──────────────────────────────────────────────────

type Shown = Extract<DayCard, { show: true }>
type Planned = Extract<DayCard, { mode: 'planned' }>

function planned(over: Partial<Planned> = {}): Planned {
  return {
    show: true,
    mode: 'planned',
    date: SAT,
    heading: 'Saturday, Dec 26',
    meta: '10 AM to 6 PM · 5 Stops',
    rows: [
      { key: `0:${KILN}`, time: '10 AM', purpose: 'Art', name: 'Kiln & Clay Studio', href: '/atlanta/business/kiln-clay', travel: null },
      { key: `1:${LOOM}`, time: '11:15 AM', purpose: 'Shopping', name: 'Loom Room', href: '/atlanta/business/loom-room', travel: 'About 10 min drive · 2.1 mi' },
    ],
    more: 3,
    routes: [],
    others: [{ date: '2026-12-29', label: 'Tue, Dec 29', meta: '6 to 10 PM · 2 Stops' }],
    reminder: 'off',
    nextUp: null,
    ...over,
  }
}

function starting(): Shown {
  const chips = dateChips(TODAY).map((d) => ({ date: d, label: chipLabel(d, TODAY), heading: chipHeading(d, TODAY) }))
  return { show: true, mode: 'start', chips, chosen: startChip(chips.map((c) => c.date)), reminder: 'none', knows: true }
}

/** The opening tag carrying this data-testid. */
const tag = (html: string, testid: string) => new RegExp(`<[a-z]+ [^>]*data-testid="${testid}"[^>]*>`).exec(html)?.[0] ?? ''
/** The radios named `name`, in order: value and checked. */
const radios = (html: string, name: string) =>
  [...html.matchAll(/<input [^>]*type="radio"[^>]*>/g)]
    .map((m) => m[0])
    .filter((t) => t.includes(` name="${name}"`))
    .map((t) => ({ value: /value="([^"]*)"/.exec(t)?.[1], checked: t.includes('checked=""') }))

const card = (c: Shown) => renderToStaticMarkup(createElement(PlanYourDay, { card: c }))

describe('PlanYourDay, with a plan', () => {
  const html = card(planned())

  it('shows the next plan: eyebrow, date heading, meta, two rows with times and travel, then +N More Stops', () => {
    expect(html).toContain('data-state="planned"')
    expect(html).toContain('>Your Next Plan<')
    expect(html).toMatch(/<h2 id="plan-day"[^>]*>Saturday, Dec 26<\/h2>/)
    expect(html).toContain('10 AM to 6 PM · 5 Stops')
    expect(html).toContain('Kiln &amp; Clay Studio')
    expect(html).toContain('href="/atlanta/business/loom-room"')
    expect(html).toContain('About 10 min drive · 2.1 mi')
    expect(html).toContain('+3 More Stops')
    expect(card(planned({ more: 1 }))).toContain('+1 More Stop<')
    expect(card(planned({ more: 0 }))).not.toContain('More Stop')
  })

  it('opens that date’s plan, lists the other plans with times, and offers Plan Another Day', () => {
    expect(tag(html, 'plan-day-open')).toContain(`href="${PLANNER_HREF}?date=${SAT}"`)
    expect(html).toContain('>Open My Plan<')
    expect(html).toContain('aria-label="More Plans"')
    expect(html).toContain(`href="${PLANNER_HREF}?date=2026-12-29"`)
    expect(html).toContain('Tue, Dec 29')
    expect(html).toContain('6 to 10 PM · 2 Stops')
    expect(tag(html, 'plan-day-another')).toContain(`href="${PLANNER_HREF}"`)
    expect(html).toContain('>Plan Another Day<')
    expect(card(planned({ others: [] }))).not.toContain('data-testid="plan-day-others"')
  })

  it('hides until after the plan’s date, keeps plans private, and offers the reminder when it is off', () => {
    expect(html).toContain('>Hide This Card<')
    expect(html).toContain('It comes back after Sat, Dec 26.')
    expect(html).toMatch(/data-testid="plan-fine"[^>]*>.*Your plans stay private\./)
    expect(html).toContain(`href="${REMINDER_SWITCH_HREF}"`)
    expect(REMINDER_SWITCH_HREF).toBe('/account/notifications#notify-day_plan')
    expect(html).toContain('Remind Me the Evening Before My Next Plan')
    // Never the start mode's pieces.
    expect(html).not.toContain('Quick Plan')
    expect(html).not.toContain('type="radio"')
  })

  it('never gives Busy a card row', () => {
    const kiln = spot(KILN, 'Kiln Studio')
    const loom = spot(LOOM, 'Loom Room', { lat: 33.76 })
    const press = spot(PRESS, 'Kettle Hour Coffee', { lat: 33.751 })
    const schedule = { start: 600, until: 1080, busy: [BUSY], mode: 'drive' as const }
    const places = new Map([kiln, loom, press].map((p) => [p.id, p]))
    const timed = retime(
      [
        { id: KILN, minutes: 60 },
        { id: LOOM, minutes: 60 },
        { id: PRESS, minutes: 60 },
      ],
      places,
      schedule
    )
    const c = composeDayCard({ next: { date: SAT, ...schedule, timed }, others: [], chips: [], chosen: SAT, canBuild: true, reminder: 'none' })
    expect(c).toMatchObject({ mode: 'planned', more: 1 })
    expect((c as Planned).rows.map((r) => r.name)).toEqual(['Kiln Studio', 'Loom Room'])
    const out = card(c as Shown)
    expect(out).not.toContain('Busy')
    expect(out).toContain('+1 More Stop<')
  })
})

describe('PlanYourDay, with no plan', () => {
  const html = card(starting())

  it('offers Today, Tomorrow and This Saturday as radios in a fieldset, This Saturday chosen', () => {
    expect(html).toContain('data-state="start"')
    expect(html).toContain('>Plan Your Day<')
    expect(html).toMatch(/<fieldset[^>]*><legend[^>]*>Day<\/legend>/)
    const chips = radios(html, 'plan-day-chip')
    expect(chips.map((r) => r.value)).toEqual([TODAY, '2026-12-21', SAT])
    expect(chips.map((r) => r.checked)).toEqual([false, false, true])
    expect(html).toContain('>Today<')
    expect(html).toContain('>Tomorrow<')
    expect(html).toContain('Sat, Dec 26')
    expect(html).toMatch(/data-testid="plan-day-heading">This Saturday, Dec 26</)
  })

  it('Quick Plan opens the planner on that date and builds it', () => {
    expect(tag(html, 'plan-day-start')).toContain(`href="${PLANNER_HREF}?date=${SAT}&amp;build=1"`)
    expect(html).toContain('>Quick Plan<')
    expect(html).toContain('>Hide This Card<')
    expect(html).toContain('It comes back after Sat, Dec 26.')
    expect(html).not.toContain('Open My Plan')
    // Alerts off sitewide: privacy only, no switch.
    expect(html).toContain('Your plans stay private.')
    expect(html).not.toContain(REMINDER_SWITCH_HREF)
  })
})

describe('ReminderLine', () => {
  it('says what the reminder does when on, offers it when off, and nothing while alerts are off', () => {
    const on = renderToStaticMarkup(createElement(ReminderLine, { reminder: 'on' }))
    expect(on).toContain('One reminder the evening before, then nothing. Your plans stay private.')
    expect(on).not.toContain(REMINDER_SWITCH_HREF)
    const off = renderToStaticMarkup(createElement(ReminderLine, { reminder: 'off' }))
    expect(off).toContain(`href="${REMINDER_SWITCH_HREF}"`)
    expect(off).toContain('>Remind Me the Evening Before My Next Plan<')
    const none = renderToStaticMarkup(createElement(ReminderLine, { reminder: 'none' }))
    expect(none).toContain('Your plans stay private.')
    expect(none).not.toContain('Remind Me')
  })
})

// ─── The planner page ────────────────────────────────────────────────────────

describe('DayPlanner', () => {
  const pool = [
    spot(KILN, 'Kiln Studio'),
    spot(LOOM, 'Loom Room', { lat: 33.76, source: 'pick' }),
    spot(PRESS, 'Kettle Hour Coffee', { kind: 'coffee', area: 'Cafes & Coffee', lat: 33.751, hours: { open: 420, close: 900 } }),
  ]
  const base: DayPlannerProps = {
    date: SAT,
    today: TODAY,
    now: 9 * 60,
    saved: false,
    start: 600,
    until: 1080,
    busy: [],
    mode: 'drive',
    stops: [],
    pool,
    origin: null,
    from: 'none',
    reminder: 'none',
    upcoming: [],
    build: false,
    asked: null,
    hoursChanged: null,
  }
  const render = (over: Partial<DayPlannerProps> = {}) => renderToStaticMarkup(createElement(DayPlanner, { ...base, ...over }))
  const selectOf = (html: string, testid: string) => new RegExp(`<select[^>]*data-testid="${testid}"[^>]*>(.*?)</select>`).exec(html)?.[1] ?? ''
  const options = (inner: string) => [...inner.matchAll(/<option value="(\d+)"( selected="")?>([^<]*)<\/option>/g)]
  const savedDay: Partial<DayPlannerProps> = {
    saved: true,
    busy: [BUSY],
    stops: [
      { id: KILN, minutes: 60 },
      // After the 1 PM Busy time and its 15 minutes, so Busy splits the day.
      { id: LOOM, minutes: 60, at: 14 * 60 + 15 },
    ],
  }

  it("shows where the day starts from: their location, their area, or Not Set", () => {
    const area = render({ from: 'area', origin: { lat: 33.75, lng: -84.39 } })
    expect(area).toMatch(/data-testid="plan-start" data-from="area"/)
    expect(area).toMatch(/Starting From/)
    expect(area).toMatch(/data-testid="plan-start-label">.*Your Area<\/p>/)
    expect(area).toMatch(/data-testid="plan-start-here">Use My Location<\/button>/)
    expect(area).not.toContain('plan-start-area')

    const none = render()
    expect(none).toMatch(/data-testid="plan-start-label">.*Not Set<\/p>/)
    expect(none).toContain('Use your location, or set your area on My Account.')

    const here = render({ from: 'here', origin: { lat: 33.75, lng: -84.39 } })
    expect(here).toMatch(/data-testid="plan-start" data-from="here"/)
    expect(here).toMatch(/data-testid="plan-start-label">.*Your Location<\/p>/)
    expect(here).toMatch(/data-testid="plan-start-area">Stop Using My Location<\/button>/)
    expect(here).toContain('Rounded to about half a mile, never saved.')
    expect(here).not.toContain('plan-start-here')
    expect(here).not.toContain('plan-start-failure')
  })

  it('shows the date, the date chips as radios, and the window chips as radios with their times', () => {
    const html = render()
    expect(html).toMatch(/data-testid="plan-day-heading">Saturday, December 26</)
    expect(html).toMatch(/<legend[^>]*>Day<\/legend>/)
    const dates = radios(html, 'plan-date')
    expect(dates.map((r) => r.value)).toEqual([TODAY, '2026-12-21', SAT])
    expect(dates.find((r) => r.checked)?.value).toBe(SAT)
    expect(html).toContain('Pick a Date')

    expect(html).toMatch(/<legend[^>]*>Window<\/legend>/)
    const windows = radios(html, 'plan-window')
    expect(windows.map((r) => r.value)).toEqual(['morning', 'afternoon', 'evening', 'daytime'])
    // 10 AM to 6 PM is the Daytime chip.
    expect(windows.find((r) => r.checked)?.value).toBe('daytime')
    for (const t of ['8 AM to 12 PM', '12 to 5 PM', '5 to 10 PM', '10 AM to 6 PM']) expect(html).toContain(t)
    expect(html).toContain('data-testid="plan-status">8 Hours<')
    expect(html).toContain('One place in this window')
    // Nothing to save yet.
    expect(html).not.toContain('data-testid="plan-footer"')
  })

  it('offers From 6:00 AM to 11:30 PM and Until 6:30 AM to Midnight, every 30 minutes', () => {
    const html = render()
    const from = options(selectOf(html, 'plan-from'))
    expect(from).toHaveLength(36)
    expect(from[0]![3]).toBe('6:00 AM')
    expect(from.at(-1)![3]).toBe('11:30 PM')
    expect(from.find((m) => m[2])?.[1]).toBe('600')
    expect(from.map((m) => m[3])).toContain('12:00 PM Noon')
    const until = options(selectOf(html, 'plan-until'))
    expect(until).toHaveLength(36)
    expect(until[0]![3]).toBe('6:30 AM')
    expect(until.at(-1)).toMatchObject({ 1: '1440', 3: '12:00 AM Midnight' })
    expect(until.find((m) => m[2])?.[1]).toBe('1080')
  })

  it('marks Until at or before From inline, and says so', () => {
    const html = render({ until: 600 })
    expect(html).toMatch(/<select[^>]*aria-invalid="true"[^>]*aria-describedby="plan-until-error"[^>]*data-testid="plan-until"/)
    expect(html).toContain('Pick an Until Time After 10:00 AM')
    expect(html).not.toContain('data-testid="plan-status"')
  })

  it('has a Busy Time fieldset; each Busy row and its Remove are named by its times', () => {
    const empty = render()
    expect(empty).toMatch(/<fieldset[^>]*data-testid="plan-busy"><legend[^>]*>Busy Time<\/legend>/)
    expect(empty).toContain('Add Busy Time')
    expect(empty).not.toContain('data-testid="plan-busy-row"')

    const html = render({ busy: [BUSY] })
    expect(html).toContain('role="group" aria-label="1:00 PM to 2:00 PM, Busy"')
    expect(html).toContain('aria-label="Remove Busy Time, 1:00 PM to 2:00 PM"')
    expect(html).toContain('data-testid="plan-status">8 Hours · 7 Hours to Plan Around Busy<')

    const four = render({
      busy: [
        { starts: 600, ends: 630 },
        { starts: 700, ends: 730 },
        { starts: 800, ends: 830 },
        { starts: 900, ends: 930 },
      ],
    })
    expect(four.match(/data-testid="plan-busy-row"/g)).toHaveLength(4)
    expect(four).toContain('4 of 4 Busy Times. Remove One to Add Another.')
  })

  it('says a Busy time overlaps another, by its times', () => {
    const html = render({ busy: [BUSY, { starts: 13 * 60 + 30, ends: 15 * 60 }] })
    expect(html).toContain('Overlaps Your 1:00 PM to 2:00 PM Busy Time')
  })

  it('a saved day with Busy: the Busy band between stops, split routes, Add to Calendar and Include Busy Times', () => {
    const html = render(savedDay)
    expect([...html.matchAll(/data-testid="plan-stop" data-place="([^"]+)"/g)].map((m) => m[1])).toEqual([KILN, LOOM])
    expect(html).toContain('data-testid="plan-busy-band"')
    expect(html).toContain('>Saved<')
    expect(html).not.toContain('Not Saved Yet')
    expect(html).toContain('Route Before Busy')
    expect(html).toContain('Route After Busy')
    // Busy goes in the file only when ticked; it starts unticked.
    expect(html).toContain(`href="${CALENDAR_HREF}?date=${SAT}"`)
    expect(html).not.toContain('busy=1')
    expect(html).toContain('Include Busy Times')
    expect(html).toContain('Clear Plan')
  })

  it('Quick Plan builds on arrival, not saved yet: Add to Calendar is a button that saves first', () => {
    const html = render({ build: true })
    expect(html.match(/data-testid="plan-stop"/g)?.length).toBeGreaterThan(0)
    expect(html).toMatch(/Built your day: \d Stops?\./)
    expect(html).toContain('Not Saved Yet')
    // No link to the file yet: the button saves, then fetches it.
    expect(html).not.toContain(CALENDAR_HREF)
    expect(html).toMatch(/<button type="button" aria-describedby="plan-calendar-saves"[^>]*data-testid="plan-calendar">.*Add to Calendar<\/button>/)
    expect(html).toContain('Add to Calendar saves your plan first.')
  })

  it('arriving to build a date already planned asks first', () => {
    const html = render({ ...savedDay, build: true })
    expect(html).toContain('You Have a Plan for Sat, Dec 26')
    expect(html).toContain('>Open It<')
    expect(html).toContain('>Start Over<')
  })

  it('says a ?date= has passed or is not open yet', () => {
    const passed = render({ asked: 'passed' })
    expect(passed).toContain('data-testid="plan-edge-passed-date"')
    expect(passed).toContain('That Day Has Passed')
    expect(passed).toContain('Plan Another Day')
    const notOpen = render({ asked: 'not-open' })
    expect(notOpen).toContain('data-testid="plan-edge-not-open"')
    expect(notOpen).toContain('Too Far Ahead · Plans Open 30 Days Ahead')
    expect(render()).not.toMatch(/plan-edge-(passed-date|not-open)/)
  })

  it('says when hours changed since saving, only on a saved day', () => {
    const html = render({ ...savedDay, hoursChanged: 'Now Opens 11 AM' })
    expect(html).toContain('Hours Changed · Now Opens 11 AM')
    expect(html).toContain('Rebuild Around It')
    expect(render({ hoursChanged: 'Now Opens 11 AM' })).not.toContain('Hours Changed')
  })

  it('lists Your Plans, and counts plans outside the chips on Pick a Date', () => {
    const html = render({
      upcoming: [
        { date: '2026-12-21', start: 600, until: 1080, stops: 2 },
        { date: '2026-12-29', start: 1020, until: 1320, stops: 2 },
        { date: '2027-01-02', start: 480, until: 720, stops: 1 },
      ],
    })
    expect(html).toContain('data-testid="plan-your-plans"')
    expect(html.match(/data-testid="plan-your-plans-row"/g)).toHaveLength(3)
    expect(html).toContain('5 to 10 PM · 2 Stops')
    expect(html).toContain('Pick a Date · 2 More Planned')
    expect(html).toContain('Planned')
  })

  describe('round 4: See the Day', () => {
    const here = { ...savedDay, from: 'here' as const, origin: { lat: 33.745, lng: -84.39 } }
    const text = (html: string) => html.replace(/<[^>]+>/g, '')

    it('numbers the stops, says what each is for under its time and why it is in the day', () => {
      const html = render(here)
      expect([...html.matchAll(/data-testid="plan-stop-number">(\d+)</g)].map((m) => m[1])).toEqual(['1', '2'])
      expect(html).toMatch(/<span class="sr-only">Stop 1: <\/span>Kiln Studio/)
      expect([...html.matchAll(/data-testid="plan-stop-purpose">([^<]+)</g)].map((m) => m[1])).toEqual(['A Visit', 'A Visit'])
      expect([...html.matchAll(/data-testid="plan-why">([^<]+)</g)].map((m) => m[1])).toEqual(['You Saved This', 'Picked for You'])
      // The purpose sits in the time column, after the end time.
      expect(html).toMatch(/to 11:00 AM<\/span><span[^>]*data-testid="plan-stop-purpose">A Visit</)
    })

    it('puts Leave By on every leg, from the stop before Busy, and never says After Busy', () => {
      const html = render(here)
      const legs = [...html.matchAll(/data-testid="plan-travel">(?:<svg.*?<\/svg>)?([^<]+)</g)].map((m) => m[1])
      expect(legs).toHaveLength(1)
      expect(legs[0]).toMatch(/^Leave by 2:\d\d PM · About \d+ min drive · [\d.]+ mi · from Kiln Studio$/)
      // Only the route link says it.
      // The route links say it (phone text "After Busy", label "Route After Busy"); no leg line does.
      expect(html.replaceAll('Route After Busy', '').replaceAll('>After Busy</a>', '')).not.toContain('After Busy')
    })

    it('opens with the Starting From leg above stop 1', () => {
      const html = render(here)
      expect(html).toContain('data-testid="plan-start-leg"')
      expect(text(html)).toMatch(/From Your LocationLeave by about 9:5\d AM · About \d+ min drive · Under 1 mi/)
      // Before the first stop in the list.
      expect(html.indexOf('plan-start-leg')).toBeLessThan(html.indexOf('data-testid="plan-stop"'))
      // No start point, no start leg.
      expect(render(savedDay)).not.toContain('plan-start-leg')
    })

    it('draws the strip: words outside the picture, Busy under its block, a numbered key', () => {
      const html = render(here)
      expect(html).toMatch(/data-testid="plan-summary">2 In-Person Stops · 9:5\d AM to 3:15 PM</)
      expect(html).toMatch(/data-testid="plan-summary-detail">Busy 1 to 2 PM · \d+ min Driving · .+ Free</)
      expect(html).toMatch(/<figure role="img" aria-label="Day strip, your plan 10 AM to 6 PM: 2 stops from 9:5\d AM to 3:15 PM, Busy 1 to 2 PM\."/)
      // The summary is not inside the picture.
      expect(html.indexOf('plan-summary"')).toBeLessThan(html.indexOf('plan-strip-img'))
      expect([...html.matchAll(/data-testid="plan-strip-stop">(\d)</g)].map((m) => m[1])).toEqual(['1', '2'])
      // "Busy" hangs under the bar, in the 18px kept for it, never in the grey block.
      expect(html).toMatch(/style="padding-bottom:18px"/)
      expect(html).toMatch(/<span class="absolute bottom-0 -translate-x-1\/2[^"]*"[^>]*data-testid="plan-strip-busy">Busy<\/span>/)
      expect(html).toMatch(/<span class="absolute inset-y-0 bg-\[#DDDCE2\]"[^>]*><\/span>/)
      expect(text(html)).toContain('Stop 1: A Visit10:00')
    })

    it('shows a picture of a map that takes no focus, with the stretch across Busy dashed', () => {
      const html = render(here)
      const map = /<figure class="m-0 grid gap-2" data-testid="plan-map">(.*?)<\/figure>/.exec(html)?.[1] ?? ''
      expect(map).toMatch(/<svg[^>]*role="img" aria-label="Map of your day: all 2 stops, numbered in order, starting from your location\." focusable="false"/)
      expect(map).not.toMatch(/<a |<button|tabindex/)
      expect(map.match(/data-testid="plan-map-pin"/g)).toHaveLength(2)
      expect(map).toContain('data-busy="true"')
      expect(map).toContain('data-testid="plan-map-start"')
    })

    it('puts the map behind a real button on a phone and beside the list on a computer', () => {
      const html = render(here)
      expect(html).toMatch(/<button type="button" aria-expanded="false" aria-controls="plan-map-box" class="[^"]*" data-testid="plan-map-toggle">.*Map<\/button>/)
      expect(html).toMatch(/<div id="plan-map-box" class="hidden lg:sticky lg:top-4 lg:order-last lg:block">/)
      expect(html).toContain('lg:grid-cols-[minmax(0,1fr)_300px]')
    })
  })

  describe('round 5: the whole experience (founder 12-21)', () => {
    it('folds the setup to one line with Change once there are stops (W2 B)', () => {
      const html = render(savedDay)
      expect(html).toMatch(/data-testid="plan-setup" data-folded="yes"/)
      // A window chip says its name; any other span says its times.
      expect(html).toMatch(/data-testid="plan-setup-line">Daytime · Drive<\/p>/)
      expect(render({ ...savedDay, start: 11 * 60, mode: 'walk' })).toMatch(/data-testid="plan-setup-line">11 AM to 6 PM · Walk<\/p>/)
      expect(render({ ...savedDay, from: 'here', origin: { lat: 33.75, lng: -84.39 } })).toMatch(/plan-setup-line">Daytime · Your Location · Drive</)
      expect(html).toMatch(/aria-expanded="false" aria-controls="plan-setup-full"[^>]*data-testid="plan-setup-change">/)
      expect(html).toMatch(/<div id="plan-setup-full" hidden="" class="hidden">/)
      // No stops yet: the setup is open, with no fold line.
      const empty = render()
      expect(empty).toMatch(/data-folded="no"/)
      expect(empty).not.toContain('plan-setup-line')
    })

    it('reads first: where each stop is, Directions and Change; the controls wait behind Change (W1 A, W3 B)', () => {
      const html = render(savedDay)
      expect([...html.matchAll(/data-testid="plan-where" data-address="yes"><svg[^]*?<\/svg><span class="min-w-0">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual([
        '1 Peachtree St',
        '1 Peachtree St',
      ])
      expect(html).toContain('aria-label="Directions to Kiln Studio"')
      expect(html).toMatch(/aria-expanded="false" aria-controls="plan-change-[^"]+" aria-label="Change Stop 1"/)
      expect(html).toMatch(/<div id="plan-change-[^"]+" hidden=""/)
      expect(html).not.toContain('aria-label="Remove, Kiln Studio"')
      expect(html).not.toContain('aria-label="Move Earlier, Kiln Studio"')
      // Listed hours that the time already covers stay off the card.
      expect(html).not.toContain('data-testid="plan-hours"')
    })

    it('says In Person for shopping, and No Public Address with no street', () => {
      const shop = spot(PRESS, 'Thread Market', { kind: 'shop', area: 'Clothing Boutiques', category: 'Clothing Boutiques' })
      const bare = spot(LOOM, 'Loom Room', { street: null })
      const html = render({ ...savedDay, busy: [], pool: [shop, bare], stops: [{ id: PRESS, minutes: 60 }, { id: LOOM, minutes: 60 }] })
      expect(html).toMatch(/<b class="font-semibold">In Person · <\/b>1 Peachtree St/)
      expect(html).toMatch(/data-address="no">.*No Public Address · See Their Page/)
    })

    it('says Saved to My Account in words when saved, and nothing before', () => {
      expect(render(savedDay)).toMatch(/data-testid="plan-saved-tag">.*Saved to My Account<\/p>/)
      expect(render({ ...savedDay, saved: false })).not.toContain('plan-saved-tag')
    })

    it('marks Next Up on the saved plan on its own day only (W4 A)', () => {
      const today = render({ ...savedDay, date: TODAY, now: 9 * 60 })
      expect([...today.matchAll(/data-testid="plan-next-up"/g)]).toHaveLength(1)
      expect(today).toMatch(/border-2 border-ink[^"]*" data-testid="plan-stop" data-place="[^"]+" data-open="no">/)
      expect(render(savedDay)).not.toContain('plan-next-up')
      expect(render({ ...savedDay, date: TODAY, saved: false })).not.toContain('plan-next-up')
    })

    it('says Route: beside the Map button and Open Route: at the end', () => {
      const html = render(savedDay)
      const top = /data-testid="plan-routes-top">(.*?)<\/p>/.exec(html)?.[1] ?? ''
      const end = /data-testid="plan-routes-end">(.*?)<\/p>/.exec(html)?.[1] ?? ''
      expect(top).toContain('Route:')
      expect(top).not.toContain('Open Route:')
      expect(end).toContain('Open Route:')
    })
  })
})

// ─── Add to Calendar ─────────────────────────────────────────────────────────

describe('Add to Calendar', () => {
  const kiln = spot(KILN, 'Kiln, Clay; Studio')
  const loom = spot(LOOM, 'Loom Room', { lat: 33.76, street: null })
  const schedule = { start: 600, until: 1080, busy: [BUSY], mode: 'drive' as const }
  const timed = retime(
    [
      { id: KILN, minutes: 60 },
      { id: LOOM, minutes: 45 },
    ],
    new Map([kiln, loom].map((p) => [p.id, p])),
    schedule
  )
  const ics = (busy?: readonly Busy[]) => dayCalendar({ date: SAT, tz: NY, timed, busy, site: 'https://theblacqlist.com/', now: NOW })

  it('writes one event per stop in UTC from the member zone', () => {
    const file = ics()
    expect(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    // 10 AM New York on 26 Dec is 15:00 UTC.
    expect(file).toContain('DTSTART:20261226T150000Z')
    expect(file).toContain('DTEND:20261226T160000Z')
    expect(file).toContain('DTSTAMP:20261220T140000Z')
  })

  it('escapes text, links the page, and gives no LOCATION when there is no street (round 5)', () => {
    const unfolded = ics().replace(/\r\n /g, '')
    // Round 4 (S9): "A Visit: Kiln, Clay; Studio", what the stop is for, then the name.
    expect(unfolded).toMatch(/SUMMARY:[A-Za-z ]+: Kiln\\, Clay\\; Studio\r\n/)
    // Ticket 503: the name and city, never the street or zip.
    expect(unfolded).toContain('LOCATION:Kiln\\, Clay\\; Studio\\, Atlanta\\, GA\r\n')
    expect(unfolded).not.toMatch(/Peachtree|30303/)
    expect(unfolded).toContain('URL:https://theblacqlist.com/atlanta/business/kiln-clay-studio')
    expect(unfolded).toContain('Getting There: Leave by ')
    // Only a stop with a public street gets one; a city alone is no place to go.
    expect(unfolded.match(/^LOCATION:/gm)).toHaveLength(1)
    expect(unfolded).not.toContain('LOCATION:Atlanta')
  })

  it('leaves Busy out by default, and puts it in only as "Busy" when asked', () => {
    expect(ics()).not.toContain('Busy')
    expect(ics([])).not.toContain('Busy')
    // A stray label never reaches the file.
    const file = ics([{ ...BUSY, label: 'Dentist' } as Busy])
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    const event = /BEGIN:VEVENT\r\nUID:[^\r]*busy[^]*?END:VEVENT/.exec(file)![0]
    expect(event).toContain('SUMMARY:Busy\r\n')
    // 1 PM to 2 PM New York.
    expect(event).toContain('DTSTART:20261226T180000Z')
    expect(event).toContain('DTEND:20261226T190000Z')
    expect(event).not.toMatch(/DESCRIPTION|LOCATION|URL/)
    expect(file).not.toContain('Dentist')
    expect(file.match(/Busy/g)).toHaveLength(1)
  })

  it('folds long lines to 75 octets and escapes TEXT', () => {
    for (const line of ics([BUSY]).split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(icsText('a\nb')).toBe('a\\nb')
    expect(icsText('a\\b')).toBe('a\\\\b')
    expect(foldLine('x'.repeat(75))).toBe('x'.repeat(75))
    expect(foldLine('x'.repeat(80))).toBe(`${'x'.repeat(75)}\r\n ${'x'.repeat(5)}`)
  })
})

describe('the calendar route', () => {
  const kiln = spot(KILN, 'Kiln Studio')
  const day = (over: Partial<PlanDay> = {}): PlanDay => ({
    date: SAT,
    today: TODAY,
    now: 540,
    timezone: NY,
    saved: true,
    start: 600,
    until: 1080,
    busy: [BUSY],
    mode: 'drive',
    stops: [{ id: KILN, minutes: 60 }],
    pool: [kiln],
    origin: null,
    from: 'none',
    reminder: 'none',
    hoursChanged: null,
    upcoming: [],
    ...over,
  })
  const get = (query: string) => calendarGET(new Request(`https://bl.test/account/plan/calendar${query}`))
  const loads = vi.fn(async (..._a: unknown[]) => day() as PlanDay | null)

  beforeEach(() => {
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'true')
    h.user = { id: USER }
    h.client = { auth: { getUser: async () => ({ data: { user: h.user } }) } }
    loads.mockReset()
    loads.mockResolvedValue(day())
    h.loadPlanDay = loads
  })
  afterEach(() => vi.unstubAllEnvs())

  it('sends the member’s own saved day for ?date=, with no Busy unless asked', async () => {
    const res = await get(`?date=${SAT}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8')
    expect(res.headers.get('Content-Disposition')).toBe(`attachment; filename="plan-${SAT}.ics"`)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    const body = await res.text()
    expect(body).toMatch(/SUMMARY:[A-Za-z ]+: Kiln Studio\r\n/)
    expect(body).not.toContain('Busy')
    expect(loads).toHaveBeenCalledWith(h.client, USER, { date: SAT, cover: null, more: [] })

    const withBusy = await (await get(`?date=${SAT}&busy=1`)).text()
    expect(withBusy).toContain('SUMMARY:Busy')
    expect(withBusy.match(/BEGIN:VEVENT/g)).toHaveLength(2)
  })

  it('is not found with the flag off, a bad date, nothing saved, or another date', async () => {
    expect((await get('?date=2026-12-32')).status).toBe(404)
    expect((await get('')).status).toBe(404)
    loads.mockResolvedValue(day({ saved: false }))
    expect((await get(`?date=${SAT}`)).status).toBe(404)
    loads.mockResolvedValue(day({ date: '2026-12-27' }))
    expect((await get(`?date=${SAT}`)).status).toBe(404)
    loads.mockResolvedValue(null)
    expect((await get(`?date=${SAT}`)).status).toBe(404)
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'false')
    loads.mockResolvedValue(day())
    expect((await get(`?date=${SAT}`)).status).toBe(404)
  })

  it('sends a signed-out member to sign in and back', async () => {
    h.user = null
    const res = await get(`?date=${SAT}`)
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe(`https://bl.test/sign-in?next=${encodeURIComponent(`/account/plan?date=${SAT}`)}`)
    expect(loads).not.toHaveBeenCalled()
  })
})

describe('the old Saturday addresses', () => {
  it('/account/saturday moves to /account/plan', () => {
    SaturdayMoved()
    expect(permanentRedirect).toHaveBeenCalledWith('/account/plan')
  })

  it('/account/saturday/calendar moves to /account/plan/calendar, keeping the query', () => {
    const res = oldCalendarGET(new Request(`https://bl.test/account/saturday/calendar?date=${SAT}&busy=1`))
    expect(res.status).toBe(308)
    expect(res.headers.get('location')).toBe(`https://bl.test/account/plan/calendar?date=${SAT}&busy=1`)
  })
})

// ─── The actions ─────────────────────────────────────────────────────────────

const placeRow = (listingId: string, lat: number) => ({
  id: listingId,
  name: `Place ${listingId.slice(-2)}`,
  slug: `place-${listingId.slice(-2)}`,
  entity_type: 'business',
  cover_image_path: null,
  location_type: 'physical',
  categories: { name: 'Museums & Galleries', parent_id: null },
  cities: { name: 'Atlanta', slug: 'atlanta' },
  listing_details_business: { hours: null, lat, lng: -84.39, address_line_1: null, city_text: null, state: null, zip: null },
})

describe('the plan actions', () => {
  let f: ReturnType<typeof fakeService>
  const listings = () => ({ data: [placeRow(KILN, 33.75), placeRow(LOOM, 33.76)] })
  const serve = (answer: Parameters<typeof fakeService>[0]['answer']) => {
    f = fakeService({ answer })
    h.client = { ...f.client, auth: { getUser: async () => ({ data: { user: h.user } }) } }
  }
  const listed = () => serve((q) => (q.table === 'listings' ? listings() : undefined))
  const input = (over: Record<string, unknown> = {}) => ({
    date: SAT,
    start: '10:00',
    until: '18:00',
    busy: [{ starts: '13:00', ends: '14:00' }],
    mode: 'drive',
    stops: [
      { id: KILN, minutes: 60 },
      { id: LOOM, minutes: 45, at: '11:30' },
    ],
    ...over,
  })
  const save = (over: Record<string, unknown> = {}) => saveDayPlanAction(input(over))
  const plans = () => f.queries.filter((x) => x.table === 'day_plans')
  const WRONG = { error: 'Something went wrong. Please try again.' }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'true')
    h.user = { id: USER }
    listed()
    vi.mocked(revalidatePath).mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('saves the day as the member’s own row: update, then insert, never an upsert', async () => {
    expect(await save()).toEqual({ success: true, saved: 2, dropped: 0 })
    const ops = plans()
    expect(ops.map((q) => q.op)).toEqual(['update', 'insert'])
    expect(ops[0]).toMatchObject({
      filters: [
        ['eq', 'user_id', USER],
        ['eq', 'plan_date', SAT],
      ],
    })
    // Only the columns the member's grant allows; never user_id or plan_date.
    expect(Object.keys(ops[0]!.values as object).sort()).toEqual(['busy', 'end_time', 'start_time', 'stops', 'travel_mode', 'updated_at'])
    expect(ops[1]!.rows).toMatchObject({
      user_id: USER,
      plan_date: SAT,
      start_time: '10:00',
      end_time: '18:00',
      busy: [{ starts: '13:00', ends: '14:00' }],
      travel_mode: 'drive',
      stops: [
        { listing_id: KILN, starts: '10:00', minutes: 60, kind: 'place' },
        // Held for its set time.
        { listing_id: LOOM, starts: '11:30', minutes: 45, kind: 'place' },
      ],
    })
    expect(f.queries.some((q) => q.op === 'upsert')).toBe(false)
    expect(revalidatePath).toHaveBeenCalledWith('/account')
    expect(revalidatePath).toHaveBeenCalledWith('/account/plan')
  })

  it('works the times out again on the server: a stop asked for inside Busy moves after it, and browser times are ignored', async () => {
    await save({
      stops: [
        { id: KILN, minutes: 60, at: '13:00', starts: '13:00' },
        { id: LOOM, minutes: 45, starts: '07:00' },
      ],
    })
    const row = plans()[1]!.rows as { stops: { listing_id: string; starts: string }[] }
    // 1 PM is Busy: after 2 PM and its 15 minutes.
    expect(row.stops[0]).toEqual({ listing_id: KILN, starts: '14:15', minutes: 60, kind: 'place' })
    expect(row.stops[1]!.starts > '15:15').toBe(true)
    expect(JSON.stringify(row)).not.toContain('07:00')
  })

  it('keeps Midnight as 24:00, and Busy as times only', async () => {
    await save({ start: '20:00', until: '24:00', busy: [{ starts: '22:00', ends: '24:00' }], stops: [{ id: KILN, minutes: 60 }] })
    expect(plans()[1]!.rows).toMatchObject({ start_time: '20:00', end_time: '24:00', busy: [{ starts: '22:00', ends: '24:00' }] })
    for (const b of (plans()[1]!.rows as { busy: object[] }).busy) expect(Object.keys(b).sort()).toEqual(['ends', 'starts'])
  })

  it('takes Today and Today + 30, and turns away yesterday and Today + 31', async () => {
    expect(await save({ date: TODAY, start: '12:00', until: '18:00', busy: [] })).toMatchObject({ success: true })
    expect(await save({ date: LAST })).toMatchObject({ success: true })
    serve(() => undefined)
    expect(await save({ date: '2026-12-19' })).toEqual({ error: 'That Day Has Passed.' })
    expect(await save({ date: '2027-01-20' })).toEqual({ error: 'Too Far Ahead · Plans Open 30 Days Ahead.' })
    expect(await save({ date: '2026-02-30' })).toEqual(WRONG)
    expect(plans()).toHaveLength(0)
  })

  it('reads Today in the member’s own zone', async () => {
    // 11 AM Sunday in New York is 1 AM Monday in Tokyo: Sunday has passed there, and Jan 20 is Today + 30.
    vi.setSystemTime(nyAt('2026-12-20', '11:00'))
    vi.mocked(memberTimezone).mockResolvedValueOnce('Asia/Tokyo')
    expect(await save({ date: TODAY })).toEqual({ error: 'That Day Has Passed.' })
    vi.mocked(memberTimezone).mockResolvedValueOnce('Asia/Tokyo')
    expect(await save({ date: '2027-01-20' })).toMatchObject({ success: true })
  })

  it('turns away a bad window or Busy before anything is read', async () => {
    serve(() => undefined)
    expect(await save({ until: '10:00' })).toEqual({ error: 'Pick an Until Time After 10:00 AM.' })
    expect(await save({ until: '09:30' })).toEqual({ error: 'Pick an Until Time After 10:00 AM.' })
    expect(
      await save({
        busy: [
          { starts: '13:00', ends: '14:00' },
          { starts: '13:30', ends: '15:00' },
        ],
      })
    ).toEqual({ error: 'Overlaps Your 1:00 PM to 2:00 PM Busy Time.' })
    expect(await save({ busy: [{ starts: '09:00', ends: '11:00' }] })).toEqual({ error: 'Keep Busy Times Inside Your Window.' })
    expect(await save({ busy: [{ starts: '17:00', ends: '19:00' }] })).toEqual({ error: 'Keep Busy Times Inside Your Window.' })
    expect(await save({ busy: [{ starts: '14:00', ends: '13:00' }] })).toEqual({ error: 'Pick a Busy End Time After Its Start.' })
    const five = ['10:00', '11:00', '12:00', '13:00', '14:00'].map((s) => ({ starts: s, ends: s.replace(':00', ':30') }))
    expect(await save({ busy: five })).toEqual(WRONG)
    expect(f.queries).toHaveLength(0)
    // Four is the most, and fine.
    listed()
    expect(await save({ busy: five.slice(0, 4) })).toMatchObject({ success: true })
  })

  it('takes no Busy label, and no other key', async () => {
    serve(() => undefined)
    expect(await save({ busy: [{ starts: '13:00', ends: '14:00', label: 'Dentist' }] })).toEqual(WRONG)
    expect(await save({ busy: [{ starts: '13:00', ends: '14:00', note: 'x' }] })).toEqual(WRONG)
    expect(f.queries).toHaveLength(0)
  })

  it('turns away bad times, modes, stops and ids, and takes seeded-style ids', async () => {
    serve(() => undefined)
    const nine = Array.from({ length: 9 }, (_, i) => ({ id: id(100 + i), minutes: 45 }))
    for (const bad of [
      { start: '24:00' },
      { start: '9:00' },
      { until: '24:30' },
      { mode: 'fly' },
      { stops: [] },
      { stops: nine },
      { stops: [{ id: KILN, minutes: 5 }] },
      { stops: [{ id: KILN, minutes: 300 }] },
      { stops: [{ id: 'not-a-guid', minutes: 45 }] },
      { stops: [{ id: `${KILN}x`, minutes: 45 }] },
      {
        stops: [
          { id: KILN, minutes: 45 },
          { id: KILN, minutes: 45 },
        ],
      },
      { date: 'Saturday' },
    ])
      expect(await save(bad)).toEqual(WRONG)
    expect(f.queries).toHaveLength(0)
    listed()
    // Version-0 ids, as seeded listings have, are taken.
    expect(await save({ stops: [{ id: KILN, minutes: 45 }] })).toMatchObject({ success: true, saved: 1 })
  })

  it('drops a place no longer listed, and refuses a day with none left', async () => {
    serve((q) => (q.table === 'listings' ? { data: [placeRow(KILN, 33.75)] } : undefined))
    expect(await save()).toEqual({ success: true, saved: 1, dropped: 1 })
    serve(() => undefined)
    expect(await save()).toEqual({ error: 'Those places are no longer listed. Build your day again.' })
    expect(plans()).toHaveLength(0)
  })

  it('changes the date’s row in place when there is one', async () => {
    serve((q) => (q.table === 'listings' ? listings() : q.op === 'update' ? { data: [{ plan_date: SAT }] } : undefined))
    expect(await save()).toMatchObject({ success: true })
    expect(plans().map((q) => q.op)).toEqual(['update'])
  })

  it('changes the row when another tab added it first (23505)', async () => {
    let updates = 0
    serve((q) => {
      if (q.table === 'listings') return listings()
      if (q.op === 'update') return { data: updates++ === 0 ? [] : [{ plan_date: SAT }] }
      if (q.op === 'insert') return { error: { code: '23505' } }
    })
    expect(await save()).toMatchObject({ success: true })
    expect(plans().map((q) => q.op)).toEqual(['update', 'insert', 'update'])
    expect(plans()[2]).toMatchObject({
      filters: [
        ['eq', 'user_id', USER],
        ['eq', 'plan_date', SAT],
      ],
    })
  })

  it('says so when the save fails', async () => {
    serve((q) => (q.table === 'listings' ? listings() : q.op === 'insert' ? { error: { code: '42501' } } : undefined))
    expect(await save()).toEqual({ error: "We couldn't save that. Please try again." })
    serve((q) => (q.table === 'listings' ? listings() : q.op === 'update' ? { error: { code: '42501' } } : undefined))
    expect(await save()).toEqual({ error: "We couldn't save that. Please try again." })
    expect(plans().map((q) => q.op)).toEqual(['update'])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('turns away a signed-out member and the flag off, reading nothing', async () => {
    h.user = null
    expect(await save()).toEqual({ error: 'Please sign in again to do that.' })
    expect(await clearDayPlanAction({ date: SAT })).toEqual({ error: 'Please sign in again to do that.' })
    h.user = { id: USER }
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'false')
    expect(await save()).toEqual(WRONG)
    expect(await clearDayPlanAction({ date: SAT })).toEqual(WRONG)
    expect(f.queries).toHaveLength(0)
  })

  it('clears only the member’s own row for that date, a past one too', async () => {
    expect(await clearDayPlanAction({ date: SAT })).toEqual({ success: true })
    expect(plans()).toEqual([
      expect.objectContaining({
        op: 'delete',
        filters: [
          ['eq', 'user_id', USER],
          ['eq', 'plan_date', SAT],
        ],
      }),
    ])
    expect(revalidatePath).toHaveBeenCalledWith('/account/plan')
    expect(await clearDayPlanAction({ date: '2026-12-01' })).toEqual({ success: true })
    expect(await clearDayPlanAction({ date: 'all' })).toEqual(WRONG)
    expect(plans()).toHaveLength(2)
    serve((q) => (q.op === 'delete' ? { error: { code: '42501' } } : undefined))
    expect(await clearDayPlanAction({ date: SAT })).toEqual({ error: "We couldn't save that. Please try again." })
  })
})

describe('Hide This Card', () => {
  const set = vi.fn()
  const del = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    set.mockReset()
    del.mockReset()
    h.jar = { set, delete: del }
  })
  afterEach(() => vi.useRealTimers())

  it('keeps the card off through the date it showed, on this browser', async () => {
    expect(await hideDayCardAction({ date: SAT })).toEqual({ success: true })
    expect(PLAN_HIDE_COOKIE).toBe('bl_plan_hide')
    expect(set).toHaveBeenCalledWith('bl_plan_hide', SAT, expect.objectContaining({ path: '/', maxAge: 60 * 60 * 24 * 32, sameSite: 'lax', httpOnly: true }))
    expect(del).not.toHaveBeenCalled()
  })

  it('never hides past the 30 days a plan can be ahead', async () => {
    await hideDayCardAction({ date: '2027-06-01' })
    expect(set.mock.calls[0]![1]).toBe('2027-01-20')
  })

  it('Undo brings it back', async () => {
    expect(await hideDayCardAction({ date: null })).toEqual({ success: true })
    expect(del).toHaveBeenCalledWith('bl_plan_hide')
    expect(set).not.toHaveBeenCalled()
  })

  it('turns away anything but a date or null', async () => {
    for (const date of ['soon', '2026-13-01', undefined, 20261226]) expect(await hideDayCardAction({ date })).toEqual({ error: 'Something went wrong. Please try again.' })
    expect(set).not.toHaveBeenCalled()
    expect(del).not.toHaveBeenCalled()
  })
})

describe('Use My Location', () => {
  const set = vi.fn()
  const del = vi.fn()

  beforeEach(() => {
    set.mockReset()
    del.mockReset()
    h.jar = { set, delete: del }
  })

  it('keeps a rounded point for two hours, on the planner only, on this browser', async () => {
    expect(await setPlanNearAction({ lat: 33.748995, lng: -84.387982 })).toEqual({ success: true })
    expect(PLAN_NEAR_COOKIE).toBe('bl_plan_near')
    expect(set).toHaveBeenCalledWith(
      'bl_plan_near',
      '33.75,-84.39',
      expect.objectContaining({ path: '/account/plan', maxAge: 2 * 60 * 60, sameSite: 'lax', httpOnly: true })
    )
    expect(del).not.toHaveBeenCalled()
  })

  it('Stop Using My Location forgets it', async () => {
    expect(await setPlanNearAction(null)).toEqual({ success: true })
    expect(del).toHaveBeenCalledWith({ name: 'bl_plan_near', path: '/account/plan' })
    expect(set).not.toHaveBeenCalled()
  })

  it('turns away anything but a real point', async () => {
    for (const p of [{ lat: '33.75', lng: -84.39 }, { lat: 120, lng: 0 }, { lat: NaN, lng: 0 }, { lat: undefined, lng: undefined }]) {
      expect(await setPlanNearAction(p)).toEqual({ error: 'Something went wrong. Please try again.' })
    }
    expect(set).not.toHaveBeenCalled()
    expect(del).not.toHaveBeenCalled()
  })
})
