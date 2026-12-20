import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@react-email/components'

import type { PlannerPlace } from '@/lib/account/saturdayPlanner'

// Ticket 414: the Friday reminder lists the planned day (times, travel, hours)
// with Open My Plan and the route. Still opt-in, capped (claimSend) and once.

vi.mock('server-only', () => ({}))

const h = vi.hoisted(() => ({
  places: new Map<string, PlannerPlace>(),
  loads: [] as Array<{ ids: readonly string[]; opts: unknown }>,
  claim: 'claimed' as string,
  sends: [] as Array<{ to: string; subject: string; react: unknown }>,
  plans: [] as Array<Record<string, unknown>>,
  prefs: [] as Array<{ user_id: string; timezone: string | null }>,
}))

vi.mock('@/lib/account/saturdayData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/account/saturdayData')>()),
  loadPlannerPlaces: async (_s: unknown, ids: readonly string[], opts: unknown) => {
    h.loads.push({ ids, opts })
    return new Map([...h.places].filter(([id]) => ids.includes(id)))
  },
}))
vi.mock('@/lib/notify/footer', () => ({
  habitFooter: () => ({ switchLabel: 'Your Saturday Plan', unsubscribeUrl: 'https://x/u', manageUrl: 'https://x/m', postalAddress: '1 Main St' }),
  habitLink: (path: string) => `https://example.test/api/email/go?to=${encodeURIComponent(path)}`,
}))
vi.mock('@/lib/notify/send', () => ({ claimSend: async () => h.claim }))
vi.mock('@/lib/notify/token', () => ({ listUnsubscribeHeaders: () => ({}) }))

import { emailStops, PLAN_PATH, runSaturdayReminders, saturdayRef } from '@/lib/notify/saturdayReminder'
import { saturdayPlanSubject } from '@/lib/email/templates/habit-alerts'

// Friday Dec 25 2026, 6:30 PM in New York.
const NOW = new Date('2026-12-25T23:30:00Z')
const SAT = '2026-12-26'

const spot = (id: string, name: string, over: Partial<PlannerPlace> = {}): PlannerPlace => ({
  id,
  name,
  href: `/atlanta/business/${id}`,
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

function service() {
  const builder = (table: string) => {
    const b = {
      select: () => b,
      in: () => b,
      eq: () => b,
      limit: async () => ({ data: h.prefs, error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ data: table === 'saturday_plans' ? h.plans : [], error: null }),
    }
    return b
  }
  return { from: builder } as never
}

const deps = () => ({
  send: (async (msg: { to: string; subject: string; react: unknown }) => {
    h.sends.push(msg)
    return { ok: true }
  }) as never,
  emailOf: async () => 'member@example.test',
  budget: 10,
})

beforeEach(() => {
  h.places = new Map([
    ['a', spot('a', 'Morning Ritual Coffee', { kind: 'coffee' })],
    ['b', spot('b', 'Kiln & Clay Studio', { lat: 33.8 })],
  ])
  h.loads = []
  h.claim = 'claimed'
  h.sends = []
  h.prefs = [{ user_id: 'u-1', timezone: 'America/New_York' }]
  h.plans = [
    {
      user_id: 'u-1',
      saturday: SAT,
      status: 'planned',
      start_time: '10:00:00',
      travel_mode: 'drive',
      stops: [
        { listing_id: 'a', starts: '10:00', minutes: 45, kind: 'place' },
        { listing_id: 'gone', starts: '11:00', minutes: 60, kind: 'place' },
        { listing_id: 'b', starts: '11:00', minutes: 60, kind: 'place' },
      ],
    },
  ]
})

describe('saturdayPlanSubject', () => {
  it('names the first stop and counts the rest', () => {
    expect(saturdayPlanSubject('Morning Ritual Coffee')).toBe('Tomorrow: Morning Ritual Coffee')
    expect(saturdayPlanSubject('Morning Ritual Coffee', 2)).toBe('Tomorrow: Morning Ritual Coffee and 1 More Stop')
    expect(saturdayPlanSubject('Morning Ritual Coffee', 4)).toBe('Tomorrow: Morning Ritual Coffee and 3 More Stops')
  })
})

describe('runSaturdayReminders', () => {
  it('sends the day as planned, listed places only, with Open My Plan and the route', async () => {
    const r = await runSaturdayReminders(service(), NOW, deps())
    expect(r.sent).toBe(1)
    expect(h.loads[0]).toEqual({ ids: ['a', 'gone', 'b'], opts: { saturday: SAT, timezone: 'America/New_York' } })
    const msg = h.sends[0]!
    expect(msg.subject).toBe('Tomorrow: Morning Ritual Coffee and 1 More Stop')
    const html = await render(msg.react as never)
    expect(html).toContain('Tomorrow Starts at 10:00 AM')
    expect(html).toContain('Morning Ritual Coffee')
    expect(html).toContain('Kiln &amp; Clay Studio')
    expect(html).toMatch(/About \d+ min drive · 3\.\d mi/)
    expect(html).toContain('Open 9 AM to 5 PM')
    expect(html).toContain('Open My Plan')
    expect(html).toContain(encodeURIComponent(PLAN_PATH))
    expect(html).toContain('Open Route in Google Maps')
    expect(html).toContain('https://www.google.com/maps/dir/')
    expect(html).toContain('Your plan stays private.')
  })

  it('sends nothing when every place is gone, or the cap holds it', async () => {
    h.places = new Map()
    expect((await runSaturdayReminders(service(), NOW, deps())).sent).toBe(0)
    h.places = new Map([['a', spot('a', 'Morning Ritual Coffee')]])
    h.claim = 'capped'
    const r = await runSaturdayReminders(service(), NOW, deps())
    expect(r.sent).toBe(0)
    expect(r.held).toEqual({ capped: 1 })
    expect(h.sends).toEqual([])
  })

  it('counts a member with no email, stops at the budget, and reports a failed read', async () => {
    const noMail = { ...deps(), emailOf: async () => null }
    expect((await runSaturdayReminders(service(), NOW, noMail)).noEmail).toBe(1)
    expect((await runSaturdayReminders(service(), NOW, { ...deps(), budget: 0 })).sent).toBe(0)
    const broken = { from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: null, error: { message: 'x' } }) }) }) }) } as never
    expect((await runSaturdayReminders(broken, NOW, deps())).skipped).toBe('read_failed')
    expect(h.sends).toEqual([])
  })

  it('only on Friday evening in the member zone, and only for that Saturday', async () => {
    expect((await runSaturdayReminders(service(), new Date('2026-12-25T15:00:00Z'), deps())).sent).toBe(0)
    h.plans = [{ ...h.plans[0], saturday: '2027-01-02' }]
    expect((await runSaturdayReminders(service(), NOW, deps())).sent).toBe(0)
    expect(saturdayRef(SAT)).toBe('saturday:2026-12-26')
  })
})

describe('emailStops', () => {
  it('shows the first stop without travel', async () => {
    const { retime } = await import('@/lib/account/saturdayPlanner')
    const places = new Map([...h.places])
    const rows = emailStops(retime([{ id: 'a', minutes: 45 }, { id: 'b', minutes: 60 }], places, { start: 600, mode: 'walk' }))
    expect(rows[0]).toEqual({ time: '10:00 AM', name: 'Morning Ritual Coffee', travel: null, hours: 'Open 9 AM to 5 PM' })
    expect(rows[1]!.travel).toMatch(/walk/)
  })
})
