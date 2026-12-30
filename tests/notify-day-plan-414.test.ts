// =============================================================================
// Ticket 414 (founder 12-20, pick 4): the evening-before plan reminder.
//   * the copy: subject, heading, the email (Busy as "Busy" with times only,
//     real <a> links) and its plain-text part
//   * which plan: only the first planned day of its Monday-to-Sunday week
//   * runDayReminders: opt-in, 6 to 9 PM local for tomorrow, capped
//     (claimSend), once by the ref "plan:<date>", never throws
//   * runNotifyJob: the reminder runs first and outranks the other capped
//     alerts, so a member it reaches gets nothing else that run
// The cap itself (2 in 7 days, day_plan counted) is in notify-361.
// =============================================================================

import { render } from '@react-email/components'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))

import { reminderDate } from '@/lib/account/planDay'
import { retime, type Busy, type PlannerPlace } from '@/lib/account/dayPlanner'
import {
  DayPlanEmail,
  dayPlanHeading,
  dayPlanSubject,
  dayPlanText,
  type DayEmailItem,
  type HabitFooter,
} from '@/lib/email/templates/habit-alerts'
import { DAY_PLAN_KIND, emailItems, firstOfWeek, planPath, planRef, runDayReminders } from '@/lib/notify/dayReminder'
import { runNotifyJob } from '@/lib/notify/notifyJob'
import { claimSend } from '@/lib/notify/send'
import type { WeeklyHours } from '@/types'

const NY = 'America/New_York'
const LA = 'America/Los_Angeles'
const APP = 'https://app.example.test'
const POSTAL = '123 Sample St, Atlanta, GA 30303'

const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const USER = id(1)
const OTHER = id(2)
const LATE = id(3)
const KILN = id(10)
const EMBER = id(11)
const LOOM = id(12)

/** A UTC instant from a New York wall clock (December and January are EST, UTC-5). */
const nyAt = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`)
// Monday 28 Dec 2026, 6:30 PM in New York: the reminder is for Tuesday the 29th.
const MON_630 = nyAt('2026-12-28', '18:30')
const TUE = '2026-12-29'

// ─── Fixtures ────────────────────────────────────────────────────────────────

const open = (from: string, to: string) => ({ open: from, close: to, closed: false })
const week = (tuesday = open('09:00', '17:00')): WeeklyHours => ({
  monday: open('09:00', '17:00'),
  tuesday,
  wednesday: open('09:00', '17:00'),
  thursday: open('09:00', '17:00'),
  friday: open('09:00', '17:00'),
  saturday: open('10:00', '16:00'),
  sunday: { open: '00:00', close: '00:00', closed: true },
})

/** A listing as the planner reads it (listings, details, category). */
const listing = (lid: string, name: string, hours: WeeklyHours, street: string, lat: number) => ({
  id: lid,
  name,
  slug: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  entity_type: 'business',
  cover_image_path: null,
  location_type: 'physical',
  categories: { name: 'Museums & Galleries', parent_id: null },
  cities: { name: 'Atlanta', slug: 'atlanta' },
  listing_details_business: { hours, lat, lng: -84.39, address_line_1: street, city_text: 'Atlanta', state: 'GA', zip: '30303' },
})
const kilnRow = listing(KILN, 'Kiln & Clay Studio', week(), '1 Main St', 33.75)
const emberRow = listing(EMBER, 'Ember Supper Club', week(open('15:00', '22:00')), '9 Oak Ave', 33.8)

/**
 * Tuesday: Kiln & Clay at 10, Busy 1 to 3 (with a label smuggled into the
 * row, which no email may show), then Ember Supper Club at 3:15.
 */
const planRow = (over: Record<string, unknown> = {}) => ({
  user_id: USER,
  plan_date: TUE,
  start_time: '10:00:00',
  end_time: '20:00:00',
  busy: [{ starts: '13:00', ends: '15:00', label: 'Dentist Appointment' }],
  travel_mode: 'drive',
  stops: [
    { listing_id: KILN, starts: '10:00', minutes: 60, kind: 'place' },
    { listing_id: EMBER, starts: '15:15', minutes: 90, kind: 'place' },
  ],
  ...over,
})

const livePost = {
  id: id(31),
  listing_id: LOOM,
  headline: 'New Yarn In',
  body: 'Come by.',
  image_path: null,
  button_label: null,
  button_url: null,
  starts_at: '2026-12-28T20:00:00Z',
  ends_at: '2026-12-31T20:00:00Z',
  status: 'active',
  created_at: '2026-12-28T19:00:00Z',
  listings: { name: 'Indigo Loom Room', slug: 'indigo-loom-room', entity_type: 'business', tier: 'starter', cities: { slug: 'atlanta' } },
}

const inFilter = (q: FakeQuery, col: string) => (q.filters.find(([k, c]) => k === 'in' && c === col)?.[2] ?? []) as string[]

function world(
  opts: {
    dayPrefs?: unknown[]
    dayPrefsError?: boolean
    plans?: unknown[]
    plansError?: boolean
    listings?: { id: string }[]
    alertPrefs?: unknown[]
    posts?: unknown[]
  } = {}
) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs' && q.cols?.includes('list_alerts'))
        return { data: opts.alertPrefs ?? [{ user_id: USER, timezone: NY, list_alerts: true }] }
      if (q.table === 'notification_prefs')
        return opts.dayPrefsError
          ? { error: { message: 'column day_plan does not exist' } }
          : { data: opts.dayPrefs ?? [{ user_id: USER, timezone: NY }] }
      if (q.table === 'day_plans')
        return opts.plansError ? { error: { message: 'relation day_plans does not exist' } } : { data: opts.plans ?? [planRow()] }
      if (q.table === 'listings' && q.cols?.startsWith('id, name, slug')) {
        const ids = inFilter(q, 'id')
        return { data: (opts.listings ?? [kilnRow, emberRow]).filter((l) => ids.includes(l.id)) }
      }
      if (q.table === 'listing_posts' && q.cols === 'listing_id') return { data: opts.posts?.length ? [{ listing_id: LOOM }] : [] }
      if (q.table === 'listing_posts') return { data: opts.posts ?? [] }
      if (q.table === 'saves')
        return { data: opts.posts?.length ? inFilter(q, 'user_id').map((u) => ({ user_id: u, listing_id: LOOM })) : [] }
      return undefined
    },
  })
}

interface Sent {
  to: string
  subject: string
  react: unknown
  text?: string
  headers: Record<string, string>
}

const send = vi.fn(async (_msg: Sent) => ({ ok: true }))
const sent = () => send.mock.calls.map((c) => c[0])
const deps = (over: Partial<{ emailOf: () => Promise<string | null>; budget: number }> = {}) => ({
  send: send as never,
  emailOf: async (): Promise<string | null> => 'member@example.test',
  budget: 10,
  ...over,
})

/** Each <a> in rendered HTML: its href and its text. */
function anchors(html: string): { href: string; text: string }[] {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: (/href="([^"]*)"/.exec(m[1]!)?.[1] ?? '').replace(/&amp;/g, '&'),
    // A Button carries Outlook-only spacers in comments: not text.
    text: m[2]!
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]*>/g, '')
      .replace(/&amp;/g, '&')
      .trim(),
  }))
}

const BUSY_ROW = /1:00 PM to 3:00 PM<\/span>(?:<!-- -->)?\s*Busy/

beforeEach(() => {
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.stubEnv('FEATURE_HAPPENING_NOW', 'true')
  vi.stubEnv('EMAIL_PREFS_SECRET', 'x'.repeat(40))
  vi.stubEnv('SENDER_POSTAL_ADDRESS', POSTAL)
  vi.stubEnv('NEXT_PUBLIC_APP_URL', APP)
  vi.mocked(claimSend).mockReset()
  vi.mocked(claimSend).mockResolvedValue('claimed')
  send.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

// ─── The copy ────────────────────────────────────────────────────────────────

describe('dayPlanSubject and dayPlanHeading', () => {
  it('names tomorrow, the first stop, and counts the rest', () => {
    expect(dayPlanSubject('Tue, Dec 29', 'Ember Supper Club')).toBe('Tomorrow, Tue, Dec 29: Ember Supper Club')
    expect(dayPlanSubject('Tue, Dec 29', 'Ember Supper Club', 1)).toBe('Tomorrow, Tue, Dec 29: Ember Supper Club')
    expect(dayPlanSubject('Tue, Dec 29', 'Ember Supper Club', 2)).toBe('Tomorrow, Tue, Dec 29: Ember Supper Club and 1 More Stop')
    expect(dayPlanSubject('Tue, Dec 29', 'Ember Supper Club', 4)).toBe('Tomorrow, Tue, Dec 29: Ember Supper Club and 3 More Stops')
  })

  it('says when the day starts', () => {
    expect(dayPlanHeading('Tue, Dec 29', '6:00 PM')).toBe('Your Plan for Tue, Dec 29 Starts at 6:00 PM')
  })
})

// ─── Which plan ──────────────────────────────────────────────────────────────

describe('firstOfWeek', () => {
  it('is false when an earlier plan falls in the same Monday-to-Sunday week', () => {
    // Monday the 21st blocks Thursday the 24th.
    expect(firstOfWeek('2026-12-24', ['2026-12-21', '2026-12-24'])).toBe(false)
    expect(firstOfWeek('2026-12-27', ['2026-12-23', '2026-12-27'])).toBe(false)
  })

  it('does not count the week before, a later plan, or the date itself', () => {
    // Sunday the 27th ends the week before Monday the 28th.
    expect(firstOfWeek('2026-12-28', ['2026-12-27', '2026-12-28'])).toBe(true)
    expect(firstOfWeek('2026-12-22', ['2026-12-22', '2026-12-26'])).toBe(true)
    expect(firstOfWeek('2026-12-24', ['2026-12-24'])).toBe(true)
    expect(firstOfWeek('2026-12-24', [])).toBe(true)
  })
})

describe('reminderDate', () => {
  it('is the member’s tomorrow from 6 PM local until 9', () => {
    expect(reminderDate(MON_630, NY)).toBe(TUE)
    expect(reminderDate(nyAt('2026-12-28', '17:59'), NY)).toBeNull()
    expect(reminderDate(nyAt('2026-12-28', '20:59'), NY)).toBe(TUE)
    expect(reminderDate(nyAt('2026-12-28', '21:00'), NY)).toBeNull()
    // 6:30 PM in New York is 3:30 PM in Los Angeles: not yet.
    expect(reminderDate(MON_630, LA)).toBeNull()
  })
})

// ─── The rows ────────────────────────────────────────────────────────────────

const place = (pid: string, name: string, over: Partial<PlannerPlace> = {}): PlannerPlace => ({
  id: pid,
  name,
  href: `/atlanta/business/${pid}`,
  imageSrc: null,
  area: null,
  kind: 'culture',
  source: 'saved',
  lat: 33.75,
  lng: -84.39,
  street: null,
  city: 'Atlanta',
  state: 'GA',
  zip: null,
  hours: { open: 540, close: 1020 },
  closed: false,
  event: null,
  ...over,
})

describe('emailItems', () => {
  const places = new Map([
    ['a', place('a', 'Morning Ritual Coffee')],
    ['b', place('b', 'Kiln & Clay Studio', { lat: 33.8 })],
  ])
  const busy: Busy[] = [{ starts: 12 * 60, ends: 13 * 60 }]
  const timed = retime(
    [
      { id: 'a', minutes: 60 },
      { id: 'b', minutes: 60 },
    ],
    places,
    { start: 600, until: 1200, busy, mode: 'drive' }
  )

  it('puts Busy among the stops in time order', () => {
    const rows = emailItems(timed, busy)
    // Kiln & Clay would run into Busy at 11-ish, so it goes after: the 20-minute drive from the coffee leaves at 1 PM.
    expect(rows.map((r) => r.type)).toEqual(['stop', 'busy', 'stop'])
    expect(rows[0]).toEqual({ type: 'stop', time: '10:00 AM', purpose: 'A Visit', name: 'Morning Ritual Coffee', where: null, travel: null, hours: 'Open 9 AM to 5 PM' })
    expect(rows[2]).toMatchObject({
      type: 'stop',
      time: '1:20 PM',
      name: 'Kiln & Clay Studio',
      hours: 'Open 9 AM to 5 PM',
      // The leg line, with Leave By and where the trip is from after Busy.
      travel: expect.stringMatching(/^Leave by 1:00 PM · About 20 min drive · .+ · from Morning Ritual Coffee$/),
    })
  })

  it('puts a Busy time between the stops it falls between', () => {
    const split = retime(
      [
        { id: 'a', minutes: 60 },
        { id: 'b', minutes: 60, at: 14 * 60 },
      ],
      places,
      { start: 600, until: 1200, busy, mode: 'drive' }
    )
    const rows = emailItems(split, busy)
    expect(rows.map((r) => (r.type === 'busy' ? 'Busy' : r.name))).toEqual(['Morning Ritual Coffee', 'Busy', 'Kiln & Clay Studio'])
    expect(rows[2]).toMatchObject({ type: 'stop', time: '2:00 PM', travel: expect.any(String) })
  })

  it('carries the city, never the street, led by In Person for shopping (503)', () => {
    const shop = new Map([
      ['s', place('s', 'Corner Thread Co.', { kind: 'shop', category: 'Retail & Gifts', street: '204 Market Lane', zip: '30303' })],
      ['k', place('k', 'Kiln Studio', { street: '9 Foundry St', lat: 33.76 })],
      ['n', place('n', 'Back Room Prints', { lat: 33.77 })],
    ])
    const t = retime(
      [
        { id: 's', minutes: 45 },
        { id: 'k', minutes: 60 },
        { id: 'n', minutes: 45 },
      ],
      shop,
      { start: 600, until: 1200, busy: [], mode: 'drive' }
    )
    const rows = emailItems(t, [])
    expect(rows.map((r) => (r.type === 'stop' ? r.where : 'busy'))).toEqual(['In Person · Atlanta, GA', 'Atlanta, GA', null])
  })

  it('shows Busy as its times only', () => {
    const row = emailItems(timed, busy).find((r) => r.type === 'busy')
    expect(row).toEqual({ type: 'busy', time: '12:00 PM to 1:00 PM' })
    expect(emailItems(timed, [{ starts: 22 * 60, ends: 24 * 60 }]).at(-1)).toEqual({ type: 'busy', time: '10:00 PM to 12:00 AM' })
  })
})

// ─── The email ───────────────────────────────────────────────────────────────

const footer: HabitFooter = {
  switchLabel: 'Remind Me the Evening Before My Next Plan',
  unsubscribeUrl: 'https://app.example.test/email/unsubscribe/plan',
  manageUrl: 'https://app.example.test/account/notifications',
  postalAddress: POSTAL,
}
const email = {
  day: 'Tue, Dec 29',
  items: [
    { type: 'stop', time: '10:00 AM', purpose: 'A Class', name: 'Kiln & Clay Studio', where: 'Atlanta, GA', travel: null, hours: 'Open 9 AM to 5 PM' },
    { type: 'busy', time: '1:00 PM to 3:00 PM' },
    {
      type: 'stop',
      time: '3:15 PM',
      purpose: 'Dinner',
      name: 'Ember Supper Club',
      where: 'In Person · Atlanta, GA',
      travel: 'Leave by 3:00 PM · About 12 min drive · 4.1 mi',
      hours: 'Hours Not Listed · Check Before You Go',
    },
  ] as DayEmailItem[],
  planUrl: 'https://app.example.test/account/plan/tue',
  routes: [
    { label: 'Route Before Busy', url: 'https://www.google.com/maps/dir/before' },
    { label: 'Route After Busy', url: 'https://www.google.com/maps/dir/after' },
  ],
  footer,
}

describe('DayPlanEmail', () => {
  it('lists the day with a Busy row, real links, the off link and the fine print', async () => {
    const html = await render(createElement(DayPlanEmail, email))
    expect(html).toContain('Your Plan for Tue, Dec 29 Starts at 10:00 AM')
    expect(html).toContain('Kiln &amp; Clay Studio')
    expect(html).toContain('About 12 min drive · 4.1 mi')
    expect(html).toContain('Hours Not Listed · Check Before You Go')
    expect(html).toMatch(BUSY_ROW)
    expect(html).toContain('Travel times are estimates. Your plan stays private.')

    const links = anchors(html)
    const byText = (t: string) => links.find((a) => a.text === t)
    expect(byText('Open My Plan')?.href).toBe(email.planUrl)
    // One route line under Open My Plan (round 5): "Route: Before Busy · After Busy".
    expect(byText('Before Busy')?.href).toBe('https://www.google.com/maps/dir/before')
    expect(byText('After Busy')?.href).toBe('https://www.google.com/maps/dir/after')
    expect(byText('Turn Off Plan Reminders')?.href).toBe(footer.unsubscribeUrl)
    expect(html).toContain(POSTAL)
    // Reading order: the stops, Open My Plan, the route line, Turn Off.
    const at = (t: string) => html.indexOf(t)
    expect(at('Ember Supper Club')).toBeLessThan(at('Open My Plan'))
    expect(at('Open My Plan')).toBeLessThan(at('Before Busy'))
    expect(at('Before Busy')).toBeLessThan(at('Turn Off Plan Reminders'))
  })

  it('shows each city and says in person only when each stop has a public address (503)', async () => {
    const html = await render(createElement(DayPlanEmail, email))
    expect(html).toContain('Atlanta, GA')
    expect(html).toContain('In Person · Atlanta, GA')
    expect(html).toContain('You go to each stop in person.')
    const missing = { ...email, items: email.items.map((i, n) => (n === 0 && i.type === 'stop' ? { ...i, where: null } : i)) }
    expect(await render(createElement(DayPlanEmail, missing))).not.toContain('You go to each stop in person.')
    expect(dayPlanText(missing)).not.toContain('You go to each stop in person.')
    expect(dayPlanText(email)).toContain('  In Person · Atlanta, GA')
  })

  it('offers one Open Route when Busy does not split the day', async () => {
    const html = await render(
      createElement(DayPlanEmail, { ...email, routes: [{ label: 'Open Route in Google Maps', url: 'https://www.google.com/maps/dir/one' }] })
    )
    expect(anchors(html).find((a) => a.text === 'Open Route in Google Maps')?.href).toBe('https://www.google.com/maps/dir/one')
  })
})

describe('dayPlanText', () => {
  it('carries the heading, every stop, Busy, the links and the postal address', () => {
    const text = dayPlanText(email)
    expect(text.split('\n')[0]).toBe('Your Plan for Tue, Dec 29 Starts at 10:00 AM')
    expect(text).toContain('10:00 AM  A Class: Kiln & Clay Studio')
    expect(text).toContain('3:15 PM  Dinner: Ember Supper Club')
    expect(text).toContain('Leave by 3:00 PM · About 12 min drive · 4.1 mi')
    expect(text).toContain('Open 9 AM to 5 PM')
    expect(text).toContain('1:00 PM to 3:00 PM  Busy')
    expect(text).toContain(`Open My Plan: ${email.planUrl}`)
    expect(text).toContain('Route:\n  Before Busy: https://www.google.com/maps/dir/before')
    expect(text).toContain('  After Busy: https://www.google.com/maps/dir/after')
    expect(text).not.toContain('Route Before Busy')
    expect(text).toContain('Travel times are estimates. Your plan stays private.')
    expect(text).toContain(`Turn Off Plan Reminders: ${footer.unsubscribeUrl}`)
    expect(text).toContain(`Manage Your Emails: ${footer.manageUrl}`)
    expect(text.trimEnd().endsWith(POSTAL)).toBe(true)
  })
})

// ─── The pass ────────────────────────────────────────────────────────────────

describe('runDayReminders', () => {
  it('sends tomorrow’s plan as planned, once by its ref, with a text part', async () => {
    const r = await runDayReminders(world().client as never, MON_630, deps())
    expect(r).toMatchObject({ sent: 1, held: {}, noEmail: 0 })
    expect(r.skipped).toBeUndefined()
    expect([...r.sentTo]).toEqual([USER])
    expect(vi.mocked(claimSend).mock.calls[0]![1]).toMatchObject({ userId: USER, kind: 'day_plan', ref: 'plan:2026-12-29', now: MON_630 })

    const msg = sent()[0]!
    expect(msg.to).toBe('member@example.test')
    expect(msg.subject).toBe('Tomorrow, Tue, Dec 29: Kiln & Clay Studio and 1 More Stop')
    expect(msg.headers['List-Unsubscribe']).toContain('day_plan')

    const html = await render(msg.react as never)
    expect(html).toContain('Your Plan for Tue, Dec 29 Starts at 10:00 AM')
    expect(html).toContain('Ember Supper Club')
    expect(html).toMatch(BUSY_ROW)
    expect(html).not.toContain('Dentist')
    const links = anchors(html)
    const plan = links.find((a) => a.text === 'Open My Plan')!
    expect(plan.href.startsWith(`${APP}/api/email/go?to=`)).toBe(true)
    expect(decodeURIComponent(plan.href)).toContain(planPath(TUE))
    expect(links.find((a) => a.text === 'Before Busy')?.href).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\//)
    expect(links.find((a) => a.text === 'After Busy')?.href).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\//)
    expect(links.find((a) => a.text === 'Turn Off Plan Reminders')?.href).toContain(`${APP}/email/unsubscribe?`)

    expect(msg.text).toEqual(expect.any(String))
    expect(msg.text).toContain('Your Plan for Tue, Dec 29 Starts at 10:00 AM')
    expect(msg.text).toContain('Kiln & Clay Studio')
    expect(msg.text).toContain('Ember Supper Club')
    expect(msg.text).toContain('1:00 PM to 3:00 PM  Busy')
    expect(msg.text).not.toContain('Dentist')
    // Ticket 503: cities only, in the rows and inside the route links.
    expect(msg.text).toContain('Atlanta, GA')
    expect(decodeURIComponent(msg.text!)).not.toMatch(/Main St|Oak Ave/)
    expect(msg.text).toContain(POSTAL)
  })

  it('reads only members with the switch on, and plans from tomorrow’s Monday to tomorrow', async () => {
    const f = world()
    await runDayReminders(f.client as never, MON_630, deps())
    expect(f.queries.find((q) => q.table === 'notification_prefs')!.filters).toContainEqual(['eq', 'day_plan', true])
    const plans = f.queries.find((q) => q.table === 'day_plans')!
    expect(plans.filters).toContainEqual(['gte', 'plan_date', '2026-12-28'])
    expect(plans.filters).toContainEqual(['lte', 'plan_date', TUE])
  })

  it('sends nothing with the switch off', async () => {
    const f = world({ dayPrefs: [] })
    const r = await runDayReminders(f.client as never, MON_630, deps())
    expect(r.sent).toBe(0)
    expect(f.queries.some((q) => q.table === 'day_plans')).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })

  it('sends only to members it is 6 to 9 PM for, whose tomorrow has a plan', async () => {
    const f = world({
      dayPrefs: [
        { user_id: USER, timezone: NY },
        { user_id: LATE, timezone: LA },
        { user_id: OTHER, timezone: NY },
      ],
      plans: [planRow(), planRow({ user_id: LATE }), planRow({ user_id: OTHER, plan_date: '2026-12-30' })],
    })
    const r = await runDayReminders(f.client as never, MON_630, deps())
    expect(inFilter(f.queries.find((q) => q.table === 'day_plans')!, 'user_id').sort()).toEqual([USER, OTHER].sort())
    expect(r.sent).toBe(1)
    expect([...r.sentTo]).toEqual([USER])
    expect(vi.mocked(claimSend).mock.calls.map((c) => c[1].userId)).toEqual([USER])
  })

  it('reads no plans outside the evening', async () => {
    const f = world()
    const r = await runDayReminders(f.client as never, nyAt('2026-12-28', '09:00'), deps())
    expect(r.sent).toBe(0)
    expect(f.queries.some((q) => q.table === 'day_plans')).toBe(false)
  })

  it('skips a day that is not the first planned that week', async () => {
    const r = await runDayReminders(world({ plans: [planRow({ plan_date: '2026-12-28' }), planRow()] }).client as never, MON_630, deps())
    expect(r.sent).toBe(0)
    expect(claimSend).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('still sends when the earlier plan was the week before', async () => {
    // Sunday 3 Jan 2027, 6:30 PM: the reminder is for Monday the 4th; Sunday the 3rd is last week.
    const f = world({ plans: [planRow({ plan_date: '2027-01-03' }), planRow({ plan_date: '2027-01-04' })] })
    const r = await runDayReminders(f.client as never, nyAt('2027-01-03', '18:30'), deps())
    expect(r.sent).toBe(1)
    expect(vi.mocked(claimSend).mock.calls[0]![1]).toMatchObject({ ref: 'plan:2027-01-04' })
  })

  it('is held when the claim says no, and counts it', async () => {
    vi.mocked(claimSend).mockResolvedValue('capped')
    const r = await runDayReminders(world().client as never, MON_630, deps())
    expect(r.sent).toBe(0)
    expect(r.held).toEqual({ capped: 1 })
    expect(r.sentTo.size).toBe(0)
    vi.mocked(claimSend).mockResolvedValue('already_sent')
    expect((await runDayReminders(world().client as never, MON_630, deps())).held).toEqual({ already_sent: 1 })
    expect(send).not.toHaveBeenCalled()
  })

  it('counts a member with no email, and sends nothing for places that left the site', async () => {
    const r = await runDayReminders(world().client as never, MON_630, deps({ emailOf: async () => null }))
    expect(r).toMatchObject({ sent: 0, noEmail: 1 })
    expect((await runDayReminders(world({ listings: [] }).client as never, MON_630, deps())).sent).toBe(0)
    expect(claimSend).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('stops at the budget', async () => {
    expect((await runDayReminders(world().client as never, MON_630, deps({ budget: 0 }))).sent).toBe(0)
    expect(send).not.toHaveBeenCalled()
  })

  it('reports a failed read or a failed send as read_failed, without throwing', async () => {
    expect((await runDayReminders(world({ dayPrefsError: true }).client as never, MON_630, deps())).skipped).toBe('read_failed')
    expect((await runDayReminders(world({ plansError: true }).client as never, MON_630, deps())).skipped).toBe('read_failed')
    send.mockRejectedValueOnce(new Error('resend down'))
    await expect(runDayReminders(world().client as never, MON_630, deps())).resolves.toMatchObject({ skipped: 'read_failed', sent: 0 })
  })

  it('names its kind, ref and path', () => {
    expect(DAY_PLAN_KIND).toBe('day_plan')
    expect(planRef(TUE)).toBe('plan:2026-12-29')
    expect(planPath(TUE)).toBe('/account/plan?date=2026-12-29')
  })
})

// ─── In the hourly job ───────────────────────────────────────────────────────

describe('runNotifyJob and the plan reminder', () => {
  const jobDeps = { send: send as never, emailOf: async () => 'member@example.test' }

  it('sends the reminder first and counts it as day_plan', async () => {
    const out = await runNotifyJob(world().client as never, MON_630, jobDeps)
    expect(out.sent).toEqual({ day_plan: 1 })
    expect(sent().map((m) => m.subject)).toEqual(['Tomorrow, Tue, Dec 29: Kiln & Clay Studio and 1 More Stop'])
  })

  it('leaves a member it reached no other alert that run, while others still get theirs', async () => {
    const f = world({
      posts: [livePost],
      alertPrefs: [
        { user_id: USER, timezone: NY, list_alerts: true },
        { user_id: OTHER, timezone: NY, list_alerts: true },
      ],
    })
    const out = await runNotifyJob(f.client as never, MON_630, jobDeps)
    expect(out.sent).toEqual({ day_plan: 1, new_post: 1 })
    expect(vi.mocked(claimSend).mock.calls.map((c) => [c[1].userId, c[1].kind])).toEqual([
      [USER, 'day_plan'],
      [OTHER, 'new_post'],
    ])
    expect(sent().map((m) => m.subject)).toEqual([
      'Tomorrow, Tue, Dec 29: Kiln & Clay Studio and 1 More Stop',
      'Indigo Loom Room Posted Something New',
    ])
  })

  it('counts a held reminder, and the member can still get another alert', async () => {
    vi.mocked(claimSend).mockImplementation(async (_s, args) => (args.kind === 'day_plan' ? 'capped' : 'claimed'))
    const out = await runNotifyJob(world({ posts: [livePost] }).client as never, MON_630, jobDeps)
    expect(out.held).toEqual({ capped: 1 })
    expect(out.sent).toEqual({ new_post: 1 })
  })

  it('steps aside without the 414 column and lets the other alerts run', async () => {
    const out = await runNotifyJob(world({ dayPrefsError: true, posts: [livePost] }).client as never, MON_630, jobDeps)
    expect(out.sent).toEqual({ new_post: 1 })
  })

  it('sends nothing with alerts off sitewide', async () => {
    vi.stubEnv('FEATURE_HABITS', 'false')
    const f = world()
    const out = await runNotifyJob(f.client as never, MON_630, jobDeps)
    expect(out.skipped).toBe('flag_off')
    expect(f.queries).toHaveLength(0)
    expect(send).not.toHaveBeenCalled()
  })
})
