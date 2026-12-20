// =============================================================================
// Ticket 414 (My Account round 3, G0): Plan Your Saturday.
//   * the coming Saturday in the member's zone, and its label
//   * three places open that Saturday: visitable, open (an override wins),
//     never twice, the home city first
//   * the card: pick, planned, hidden on Not This Week, none when nothing's open
//   * the action: only this week's Saturday, flag on, signed in, own row
//   * the Friday reminder: 6 PM local once, opt-in, held by the 2-a-week cap,
//     and a member it reaches gets no other alert that run
// The cap itself (2 in 7 days, saturday_plan counted) is in notify-361.
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  user: { id: '00000000-0000-4000-8000-000000000001' } as { id: string } | null,
  client: null as unknown,
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/image', () => ({ default: (p: { src: string; alt: string }) => createElement('img', { src: p.src, alt: p.alt }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => h.client), createServiceClient: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))
vi.mock('@/lib/account/memberReads', () => ({
  memberTimezone: vi.fn(async () => 'America/New_York'),
  memberSavedIds: vi.fn(async () => [] as string[]),
  memberHome: vi.fn(async () => ({ hasPlace: false, city: null })),
}))

import { revalidatePath } from 'next/cache'

import { PlanSaturday, ReminderLine, REMINDER_SWITCH_HREF } from '@/components/account/refresh/member/PlanSaturday'
import { memberHome, memberSavedIds } from '@/lib/account/memberReads'
import {
  CHECK_HOURS,
  composeSaturday,
  hoursLabel,
  isSaturday,
  pickSaturdayPlaces,
  reminderSaturday,
  saturdayHours,
  saturdayLabel,
  saturdayOf,
  type SaturdayCandidate,
  type SaturdayCard,
  type SaturdayOption,
} from '@/lib/account/saturday'
import { loadSaturday } from '@/lib/account/saturdayData'
import { saturdayPlanAction } from '@/lib/actions/account/saturdayPlan'
import { runNotifyJob } from '@/lib/notify/notifyJob'
import { claimSend } from '@/lib/notify/send'
import type { DayHours, WeeklyHours } from '@/types'

const NY = 'America/New_York'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const USER = id(1)
const KILN = id(10)
const LOOM = id(11)
const PRESS = id(12)
const MARKET = id(13)
const ONLINE = id(14)

/** A UTC instant from a New York wall clock (December is EST, UTC-5). */
const nyAt = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`)
// Thursday 17 Dec 2026; Saturday is the 19th.
const THU = nyAt('2026-12-17', '09:00')
const SAT = '2026-12-19'

const day = (open: string, close: string, closed = false): DayHours => ({ open, close, closed })
const week = (saturday: DayHours = day('10:00', '16:00')): WeeklyHours => ({
  monday: day('09:00', '17:00'),
  tuesday: day('09:00', '17:00'),
  wednesday: day('09:00', '17:00'),
  thursday: day('09:00', '17:00'),
  friday: day('09:00', '17:00'),
  saturday,
  sunday: day('00:00', '00:00', true),
})

function candidate(listingId: string, over: Partial<SaturdayCandidate> = {}): SaturdayCandidate {
  return {
    listingId,
    name: `Place ${listingId.slice(-2)}`,
    href: `/atlanta/business/place-${listingId.slice(-2)}`,
    imageSrc: null,
    area: 'Ceramics',
    cityId: 'atl',
    locationType: 'physical',
    hours: week(),
    override: null,
    ...over,
  }
}

describe('the coming Saturday', () => {
  it('is this week’s Saturday in the member’s zone, and today on a Saturday', () => {
    expect(saturdayOf(THU, NY)).toBe(SAT)
    expect(saturdayOf(nyAt('2026-12-19', '23:30'), NY)).toBe(SAT)
    // Sunday rolls to the next Saturday.
    expect(saturdayOf(nyAt('2026-12-20', '08:00'), NY)).toBe('2026-12-26')
    // Late Friday in New York is already Saturday in Tokyo.
    expect(saturdayOf(nyAt('2026-12-18', '22:00'), 'Asia/Tokyo')).toBe(SAT)
    // Across a year end.
    expect(saturdayOf(nyAt('2026-12-28', '12:00'), NY)).toBe('2027-01-02')
  })

  it('only takes real Saturdays as dates', () => {
    expect(isSaturday(SAT)).toBe(true)
    expect(isSaturday('2026-12-18')).toBe(false)
    expect(isSaturday('2026-02-30')).toBe(false)
    expect(isSaturday('Saturday')).toBe(false)
    expect(isSaturday(20261219)).toBe(false)
  })

  it('labels the date as month and day', () => {
    expect(saturdayLabel(SAT)).toBe('Dec 19')
    expect(saturdayLabel('2027-01-02')).toBe('Jan 2')
  })
})

describe('Saturday hours', () => {
  it('reads the weekly hours, short', () => {
    expect(hoursLabel(day('10:00', '16:00'))).toBe('Open 10 AM to 4 PM')
    expect(hoursLabel(day('09:30', '19:30'))).toBe('Open 9:30 AM to 7:30 PM')
    expect(hoursLabel(day('00:00', '00:00'))).toBe('Open All Day')
  })

  it('lets an override for that Saturday win, and is null when closed', () => {
    const late = { date: SAT, closed: false, open: '12:00', close: '20:00', label: 'Market Day' }
    expect(saturdayHours(week(), late)).toEqual(day('12:00', '20:00'))
    expect(saturdayHours(week(), { ...late, closed: true, open: null, close: null })).toBeNull()
    expect(saturdayHours(week(day('00:00', '00:00', true)), null)).toBeNull()
    expect(saturdayHours(week(day('00:00', '00:00', true)), late)).toEqual(day('12:00', '20:00'))
    expect(saturdayHours(null, null)).toBeNull()
  })
})

describe('picking three places open Saturday', () => {
  it('keeps three, in the order given', () => {
    const out = pickSaturdayPlaces([candidate(KILN), candidate(LOOM), candidate(PRESS), candidate(MARKET)])
    expect(out.map((o) => o.listingId)).toEqual([KILN, LOOM, PRESS])
    expect(out[0]).toMatchObject({ hours: 'Open 10 AM to 4 PM', area: 'Ceramics' })
  })

  it('leaves out closed, online and come-to-you places', () => {
    const out = pickSaturdayPlaces([
      candidate(KILN, { hours: week(day('00:00', '00:00', true)) }),
      candidate(ONLINE, { locationType: 'online' }),
      candidate(LOOM, { locationType: 'mobile' }),
      candidate(MARKET, { locationType: 'hybrid' }),
    ])
    expect(out.map((o) => o.listingId)).toEqual([MARKET])
  })

  it('fills with places that list no hours, after the known-open ones, saying to check', () => {
    const out = pickSaturdayPlaces([candidate(PRESS, { hours: null }), candidate(KILN), candidate(LOOM, { hours: null }), candidate(MARKET)])
    expect(out.map((o) => o.listingId)).toEqual([KILN, MARKET, PRESS])
    expect(out[2]).toMatchObject({ hours: CHECK_HOURS, checkHours: true })
    expect(out[0]!.checkHours).toBeUndefined()
    expect(CHECK_HOURS).toBe('Hours Not Listed · Check Before You Go')
  })

  it('shows the card from saves with no hours at all (founder 12-20)', () => {
    const out = pickSaturdayPlaces([candidate(KILN, { hours: null }), candidate(LOOM, { hours: null, cityId: 'nyc' }), candidate(PRESS, { hours: null })], {
      homeCityId: 'atl',
    })
    expect(out.map((o) => o.listingId)).toEqual([KILN, PRESS, LOOM])
    expect(composeSaturday({ saturday: SAT, row: null, options: out, planned: null, reminder: 'none' })).toMatchObject({ show: true, mode: 'pick' })
  })

  it('trusts an override over missing weekly hours', () => {
    const closed = { date: SAT, closed: true, open: null, close: null, label: 'Inventory' }
    const opened = { date: SAT, closed: false, open: '11:00', close: '15:00', label: null }
    const out = pickSaturdayPlaces([candidate(KILN, { hours: null, override: closed }), candidate(LOOM, { hours: null, override: opened })])
    expect(out).toMatchObject([{ listingId: LOOM, hours: 'Open 11 AM to 3 PM' }])
  })

  it('counts a place closed for a holiday as closed, and one open by override as open', () => {
    const closed = { date: SAT, closed: true, open: null, close: null, label: 'Inventory' }
    const opened = { date: SAT, closed: false, open: '11:00', close: '15:00', label: null }
    const out = pickSaturdayPlaces([
      candidate(KILN, { override: closed }),
      candidate(LOOM, { hours: week(day('00:00', '00:00', true)), override: opened }),
    ])
    expect(out).toMatchObject([{ listingId: LOOM, hours: 'Open 11 AM to 3 PM' }])
  })

  it('never shows one place twice', () => {
    const out = pickSaturdayPlaces([candidate(KILN), candidate(KILN), candidate(LOOM)])
    expect(out.map((o) => o.listingId)).toEqual([KILN, LOOM])
  })

  it('puts the home city first and keeps the order within each', () => {
    const out = pickSaturdayPlaces(
      [candidate(KILN, { cityId: 'nyc' }), candidate(LOOM), candidate(PRESS, { cityId: 'nyc' }), candidate(MARKET)],
      { homeCityId: 'atl' }
    )
    expect(out.map((o) => o.listingId)).toEqual([LOOM, MARKET, KILN])
  })
})

describe('the card', () => {
  const options: SaturdayOption[] = [KILN, LOOM, PRESS].map((l) => ({
    listingId: l,
    name: `Place ${l.slice(-2)}`,
    href: `/p/${l}`,
    imageSrc: null,
    area: 'Ceramics',
    hours: 'Open 10 AM to 4 PM',
  }))
  const base = { saturday: SAT, options, planned: null, reminder: 'none' as const }

  it('offers the places with no row, and hides with none open', () => {
    expect(composeSaturday({ ...base, row: null })).toMatchObject({ show: true, mode: 'pick', label: 'Dec 19', plan: null })
    expect(composeSaturday({ ...base, row: null, options: [] })).toEqual({ show: false })
  })

  it('shows a plan, even with nothing else open', () => {
    const card = composeSaturday({ ...base, options: [], row: { status: 'planned', listingId: KILN }, planned: options[0]! })
    expect(card).toMatchObject({ show: true, mode: 'planned', plan: { listingId: KILN } })
  })

  it('hides on Not This Week', () => {
    expect(composeSaturday({ ...base, row: { status: 'skipped', listingId: null } })).toEqual({ show: false })
  })
})

// ─── The reads ───────────────────────────────────────────────────────────────

const listingRow = (listingId: string, over: Record<string, unknown> = {}) => ({
  id: listingId,
  name: `Place ${listingId.slice(-2)}`,
  slug: `place-${listingId.slice(-2)}`,
  entity_type: 'business',
  cover_image_path: null,
  city_id: 'atl',
  location_type: 'physical',
  categories: { name: 'Ceramics' },
  cities: { name: 'Atlanta', slug: 'atlanta' },
  listing_details_business: { hours: week() },
  ...over,
})

function memberWorld(opts: { plan?: unknown; planError?: boolean; listings?: unknown[]; overrides?: unknown[] }) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'saturday_plans') return opts.planError ? { error: { message: 'relation does not exist' } } : { data: opts.plan ?? null }
      if (q.table === 'listings') return { data: opts.listings ?? [] }
      if (q.table === 'listing_hours_overrides') return { data: opts.overrides ?? [] }
      return undefined
    },
  })
}

const pick = (listingId: string) => ({ listingId }) as never

describe('loadSaturday', () => {
  beforeEach(() => {
    vi.mocked(memberSavedIds).mockResolvedValue([])
    vi.mocked(memberHome).mockResolvedValue({ hasPlace: false, city: null } as never)
  })

  it('reads the pick, saves and other picks, for this Saturday', async () => {
    vi.mocked(memberSavedIds).mockResolvedValue([LOOM])
    const f = memberWorld({ listings: [listingRow(PRESS), listingRow(LOOM), listingRow(KILN)] })
    const card = await loadSaturday(f.client as never, USER, { cover: pick(KILN), more: [pick(PRESS)], now: THU })
    expect(card).toMatchObject({ show: true, mode: 'pick', saturday: SAT, reminder: 'none' })
    expect((card as Extract<SaturdayCard, { show: true }>).options.map((o) => o.listingId)).toEqual([KILN, LOOM, PRESS])
    const listings = f.queries.find((q) => q.table === 'listings')!
    expect(listings.filters).toContainEqual(['in', 'id', [KILN, LOOM, PRESS]])
    expect(listings.filters).toContainEqual(['eq', 'status', 'published'])
    expect(f.queries.find((q) => q.table === 'listing_hours_overrides')!.filters).toContainEqual(['eq', 'date', SAT])
  })

  it('applies that Saturday’s override', async () => {
    const f = memberWorld({
      listings: [listingRow(KILN), listingRow(LOOM)],
      overrides: [{ listing_id: KILN, date: SAT, closed: true, open: null, close: null, label: null }],
    })
    const card = await loadSaturday(f.client as never, USER, { cover: pick(KILN), more: [pick(LOOM)], now: THU })
    expect((card as Extract<SaturdayCard, { show: true }>).options.map((o) => o.listingId)).toEqual([LOOM])
  })

  it('shows the plan, saying so when the place has closed for the day', async () => {
    const f = memberWorld({
      plan: { status: 'planned', listing_id: KILN },
      listings: [listingRow(KILN, { listing_details_business: { hours: week(day('00:00', '00:00', true)) } })],
    })
    const card = await loadSaturday(f.client as never, USER, { cover: null, more: [], now: THU })
    expect(card).toMatchObject({ show: true, mode: 'planned', plan: { listingId: KILN, hours: 'Closed This Saturday' } })
  })

  it('is hidden after Not This Week, and when the table is missing', async () => {
    const skipped = memberWorld({ plan: { status: 'skipped', listing_id: null }, listings: [listingRow(KILN)] })
    expect(await loadSaturday(skipped.client as never, USER, { cover: pick(KILN), more: [], now: THU })).toEqual({ show: false })
    expect(skipped.queries.some((q) => q.table === 'listings')).toBe(false)
    const missing = memberWorld({ planError: true, listings: [listingRow(KILN)] })
    expect(await loadSaturday(missing.client as never, USER, { cover: pick(KILN), more: [], now: THU })).toEqual({ show: false })
  })

  it('shows the reminder switch state only with alerts on, and not on the Saturday', async () => {
    vi.stubEnv('FEATURE_HABITS', 'true')
    const f = fakeService({
      answer: (q) => {
        if (q.table === 'notification_prefs') return { data: { saturday_plan: true } }
        if (q.table === 'listings') return { data: [listingRow(KILN)] }
        return undefined
      },
    })
    expect(await loadSaturday(f.client as never, USER, { cover: pick(KILN), more: [], now: THU })).toMatchObject({ reminder: 'on' })
    expect(await loadSaturday(f.client as never, USER, { cover: pick(KILN), more: [], now: nyAt(SAT, '09:00') })).toMatchObject({
      reminder: 'none',
    })
    vi.unstubAllEnvs()
  })
})

// ─── The card on the page ────────────────────────────────────────────────────

function shown(over: Partial<Extract<SaturdayCard, { show: true }>> = {}): Extract<SaturdayCard, { show: true }> {
  return {
    show: true,
    mode: 'pick',
    saturday: SAT,
    label: 'Dec 19',
    options: [
      { listingId: KILN, name: 'Kiln & Clay Studio', href: '/atlanta/business/kiln-clay', imageSrc: null, area: 'Ceramics', hours: 'Open 10 AM to 4 PM' },
      { listingId: LOOM, name: 'Loom Room', href: '/atlanta/business/loom-room', imageSrc: 'https://img.test/l.jpg', area: 'Textiles', hours: 'Open 11 AM to 5 PM' },
    ],
    plan: null,
    reminder: 'none',
    ...over,
  }
}

describe('PlanSaturday', () => {
  it('offers the places as one radio group with their hours, and the two buttons', () => {
    const html = renderToStaticMarkup(createElement(PlanSaturday, { card: shown() }))
    expect(html).toContain('Plan Your Saturday · Dec 19')
    expect(html).toContain('Pick One Place for Saturday')
    expect(html.match(/type="radio"/g)).toHaveLength(2)
    expect(html).toContain('Ceramics · Open 10 AM to 4 PM')
    expect(html).toContain('Add to Saturday')
    expect(html).toContain('Not This Week')
    expect(html).toContain('data-state="pick"')
    // The first place is chosen; a place without a photo shows its letter, not a grey tile.
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="[^"]*0010"/)
    expect(html).not.toMatch(/<input[^>]*checked=""[^>]*value="[^"]*0011"/)
    expect(html).toContain('>K</span>')
  })

  it('shows a plan with its page link and Change Plan', () => {
    const card = shown({ mode: 'planned', plan: shown().options[0]! })
    const html = renderToStaticMarkup(createElement(PlanSaturday, { card }))
    expect(html).toContain('data-state="planned"')
    expect(html).toContain('Saturday at Kiln &amp; Clay Studio')
    expect(html).toContain('href="/atlanta/business/kiln-clay"')
    expect(html).toContain('Change Plan')
    expect(html).not.toContain('type="radio"')
  })

  it('keeps the plan private and offers the reminder only while alerts are live', () => {
    const none = renderToStaticMarkup(createElement(ReminderLine, { reminder: 'none' }))
    expect(none).toContain('Your plan stays private.')
    expect(none).not.toContain(REMINDER_SWITCH_HREF)
    const off = renderToStaticMarkup(createElement(ReminderLine, { reminder: 'off' }))
    expect(off).toContain(`href="${REMINDER_SWITCH_HREF}"`)
    expect(off).toContain('Remind Me Friday at 6 PM')
    expect(renderToStaticMarkup(createElement(ReminderLine, { reminder: 'on' }))).toContain('One reminder Friday at 6 PM, then nothing.')
  })
})

// ─── The action ──────────────────────────────────────────────────────────────

describe('saturdayPlanAction', () => {
  let f: ReturnType<typeof fakeService>
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(THU)
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'true')
    f = fakeService({})
    h.user = { id: USER }
    h.client = { ...f.client, auth: { getUser: async () => ({ data: { user: h.user } }) } }
    vi.mocked(revalidatePath).mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('saves a plan as the member’s own row', async () => {
    expect(await saturdayPlanAction({ action: 'plan', saturday: SAT, listingId: KILN })).toEqual({ success: true })
    const ops = f.queries.filter((x) => x.table === 'saturday_plans')
    // Never an upsert: members may not update user_id or saturday (the column grant).
    expect(ops.map((q) => q.op)).toEqual(['update', 'insert'])
    expect(ops[0]).toMatchObject({ filters: [['eq', 'user_id', USER], ['eq', 'saturday', SAT]] })
    expect(Object.keys(ops[0]!.values as object).sort()).toEqual(['listing_id', 'status', 'updated_at'])
    expect(ops[1]!.rows).toMatchObject({ user_id: USER, saturday: SAT, status: 'planned', listing_id: KILN })
    expect(revalidatePath).toHaveBeenCalledWith('/account')
  })

  it('changes this Saturday’s row in place when there is one', async () => {
    f = fakeService({ answer: (q) => (q.op === 'update' ? { data: [{ saturday: SAT }] } : undefined) })
    h.client = { ...f.client, auth: { getUser: async () => ({ data: { user: h.user } }) } }
    expect(await saturdayPlanAction({ action: 'plan', saturday: SAT, listingId: LOOM })).toEqual({ success: true })
    expect(f.queries.map((q) => q.op)).toEqual(['update'])
    expect(f.queries[0]!.values).toMatchObject({ status: 'planned', listing_id: LOOM })
  })

  it('changes the row when another tab added it first', async () => {
    let updates = 0
    f = fakeService({
      answer: (q) => {
        if (q.op === 'update') return { data: updates++ === 0 ? [] : [{ saturday: SAT }] }
        if (q.op === 'insert') return { error: { code: '23505' } }
      },
    })
    h.client = { ...f.client, auth: { getUser: async () => ({ data: { user: h.user } }) } }
    expect(await saturdayPlanAction({ action: 'plan', saturday: SAT, listingId: KILN })).toEqual({ success: true })
    expect(f.queries.map((q) => q.op)).toEqual(['update', 'insert', 'update'])
  })

  it('says so when the save fails', async () => {
    f = fakeService({ answer: (q) => (q.op === 'insert' ? { error: { code: '42501' } } : undefined) })
    h.client = { ...f.client, auth: { getUser: async () => ({ data: { user: h.user } }) } }
    expect(await saturdayPlanAction({ action: 'plan', saturday: SAT, listingId: KILN })).toEqual({ error: "We couldn't save that. Please try again." })
  })

  it('skips without a fresh render, so the Undo stays', async () => {
    expect(await saturdayPlanAction({ action: 'skip', saturday: SAT })).toEqual({ success: true })
    expect(f.queries[0]!.values).toMatchObject({ status: 'skipped', listing_id: null })
    expect(f.queries[1]!.rows).toMatchObject({ status: 'skipped', listing_id: null })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('clears only the member’s own row', async () => {
    await saturdayPlanAction({ action: 'clear', saturday: SAT })
    expect(f.queries[0]).toMatchObject({ op: 'delete', filters: [['eq', 'user_id', USER], ['eq', 'saturday', SAT]] })
  })

  it('turns away bad input, a passed Saturday, signed out and the flag off', async () => {
    expect(await saturdayPlanAction({ action: 'delete', saturday: SAT })).toHaveProperty('error')
    expect(await saturdayPlanAction({ action: 'plan', saturday: '2026-12-18', listingId: KILN })).toHaveProperty('error')
    expect(await saturdayPlanAction({ action: 'plan', saturday: SAT, listingId: 'not-a-uuid' })).toHaveProperty('error')
    expect(await saturdayPlanAction({ action: 'plan', saturday: '2026-11-28', listingId: KILN })).toEqual({ error: 'That Saturday has passed.' })
    h.user = null
    expect(await saturdayPlanAction({ action: 'skip', saturday: SAT })).toEqual({ error: 'Please sign in again to do that.' })
    h.user = { id: USER }
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'false')
    expect(await saturdayPlanAction({ action: 'skip', saturday: SAT })).toHaveProperty('error')
    expect(f.queries).toHaveLength(0)
  })
})

// ─── The Friday reminder ─────────────────────────────────────────────────────

// Friday 18 Dec 2026, 6:30 PM in New York.
const FRI_630 = nyAt('2026-12-18', '18:30')

const planRow = (over: Record<string, unknown> = {}) => ({
  user_id: USER,
  saturday: SAT,
  listing_id: KILN,
  listings: {
    name: 'Kiln & Clay Studio',
    slug: 'kiln-clay',
    entity_type: 'business',
    status: 'published',
    deleted_at: null,
    cities: { slug: 'atlanta' },
    listing_details_business: { hours: week() },
  },
  ...over,
})

function notifyWorld(opts: { saturdayPrefs?: unknown[]; saturdayError?: boolean; plans?: unknown[]; posts?: unknown[] }) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs' && q.cols?.includes('list_alerts')) return { data: [{ user_id: USER, timezone: NY, list_alerts: true }] }
      if (q.table === 'notification_prefs')
        return opts.saturdayError ? { error: { message: 'column saturday_plan does not exist' } } : { data: opts.saturdayPrefs ?? [{ user_id: USER, timezone: NY }] }
      if (q.table === 'saturday_plans') return { data: opts.plans ?? [planRow()] }
      if (q.table === 'listing_posts' && q.cols === 'listing_id') return { data: opts.posts?.length ? [{ listing_id: LOOM }] : [] }
      if (q.table === 'listing_posts') return { data: opts.posts ?? [] }
      if (q.table === 'saves') return { data: opts.posts?.length ? [{ user_id: USER, listing_id: LOOM }] : [] }
      return undefined
    },
  })
}

const livePost = {
  id: id(31),
  listing_id: LOOM,
  headline: 'New Yarn In',
  body: 'Come by.',
  image_path: null,
  button_label: null,
  button_url: null,
  starts_at: '2026-12-18T20:00:00Z',
  ends_at: '2026-12-21T20:00:00Z',
  status: 'active',
  created_at: '2026-12-18T19:00:00Z',
  listings: { name: 'Loom Room', slug: 'loom-room', entity_type: 'business', tier: 'starter', cities: { slug: 'atlanta' } },
}

describe('the Friday reminder', () => {
  const send = vi.fn(async () => {})
  const deps = { send, emailOf: async () => 'member@resend.dev' }
  const calls = () => send.mock.calls as unknown as [{ subject: string; headers: Record<string, string>; to: string }][]

  beforeEach(() => {
    vi.stubEnv('FEATURE_HABITS', 'true')
    vi.stubEnv('EMAIL_PREFS_SECRET', 'x'.repeat(40))
    vi.stubEnv('SENDER_POSTAL_ADDRESS', '123 Sample St, Atlanta, GA 30303')
    vi.stubEnv('FEATURE_HAPPENING_NOW', 'true')
    vi.mocked(claimSend).mockReset()
    vi.mocked(claimSend).mockResolvedValue('claimed')
    send.mockClear()
  })
  afterEach(() => vi.unstubAllEnvs())

  it('is due Friday from 6 PM local, for tomorrow, until 9', () => {
    expect(reminderSaturday(FRI_630, NY)).toBe(SAT)
    expect(reminderSaturday(nyAt('2026-12-18', '17:59'), NY)).toBeNull()
    expect(reminderSaturday(nyAt('2026-12-18', '20:59'), NY)).toBe(SAT)
    expect(reminderSaturday(nyAt('2026-12-18', '21:00'), NY)).toBeNull()
    expect(reminderSaturday(THU, NY)).toBeNull()
    // 6:30 PM in New York is 3:30 PM in Los Angeles: not yet.
    expect(reminderSaturday(FRI_630, 'America/Los_Angeles')).toBeNull()
  })

  it('sends once per Saturday, through the claim, with the unsubscribe headers', async () => {
    const f = notifyWorld({})
    const out = await runNotifyJob(f.client as never, FRI_630, deps)
    expect(vi.mocked(claimSend).mock.calls[0]![1]).toMatchObject({ userId: USER, kind: 'saturday_plan', ref: `saturday:${SAT}` })
    expect(calls().map((c) => c[0].subject)).toEqual(['Tomorrow: Kiln & Clay Studio'])
    expect(calls()[0]![0].headers['List-Unsubscribe']).toContain('k=saturday_plan')
    expect(out.sent).toEqual({ saturday_plan: 1 })
    // Only members with the switch on, and only planned rows for their Saturday.
    expect(f.queries.find((q) => q.table === 'notification_prefs')!.filters).toContainEqual(['eq', 'saturday_plan', true])
    const plans = f.queries.find((q) => q.table === 'saturday_plans')!
    expect(plans.filters).toContainEqual(['eq', 'status', 'planned'])
    expect(plans.filters).toContainEqual(['in', 'saturday', [SAT]])
  })

  it('is held by the 2-a-week cap and sends nothing', async () => {
    vi.mocked(claimSend).mockResolvedValue('capped')
    const out = await runNotifyJob(notifyWorld({}).client as never, FRI_630, deps)
    expect(send).not.toHaveBeenCalled()
    expect(out.held).toEqual({ capped: 1 })
    expect(out.sent).toEqual({})
  })

  it('leaves the member no other alert that run', async () => {
    const out = await runNotifyJob(notifyWorld({ posts: [livePost] }).client as never, FRI_630, deps)
    expect(calls().map((c) => c[0].subject)).toEqual(['Tomorrow: Kiln & Clay Studio'])
    expect(out.sent).toEqual({ saturday_plan: 1 })
  })

  it('reads no plans outside Friday evening', async () => {
    const f = notifyWorld({})
    await runNotifyJob(f.client as never, THU, deps)
    expect(f.queries.some((q) => q.table === 'saturday_plans')).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })

  it('sends nothing for a place that left the site', async () => {
    const gone = planRow({ listings: { ...planRow().listings, status: 'unpublished' } })
    await runNotifyJob(notifyWorld({ plans: [gone] }).client as never, FRI_630, deps)
    expect(claimSend).not.toHaveBeenCalled()
  })

  it('steps aside without the 414 column and lets the other alerts run', async () => {
    const out = await runNotifyJob(notifyWorld({ saturdayError: true, posts: [livePost] }).client as never, FRI_630, deps)
    expect(out.sent).toEqual({ new_post: 1 })
  })

  it('sends nothing with alerts off sitewide', async () => {
    vi.stubEnv('FEATURE_HABITS', '')
    const f = notifyWorld({})
    await runNotifyJob(f.client as never, FRI_630, deps)
    expect(f.queries).toHaveLength(0)
  })
})
