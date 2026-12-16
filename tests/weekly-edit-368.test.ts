// =============================================================================
// Ticket 368: the Weekly Edit and the owner weekly note.
//   * Thursday 8:00 to 8:59 in the member's zone, once a week by local date
//   * the Edit: lists, this weekend near the home city, one Featured business,
//     the footprint, and on a first Thursday last month's Collective, held
//     under 5 receipts; skipped with fewer than 2 sections
//   * the owner note: numbers only on a plan that has them, what is waiting,
//     and One Thing Today
//   * nothing runs without the flag, the unsubscribe secret or the address
//   * the copy: Title Case headings, none of the banned words
// =============================================================================

import { render } from '@react-email/components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/ai/cue/shopData', () => ({ loadShopCatalog: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))
vi.mock('@/lib/analytics/pageCounts', () => ({ pagePeriodCounts: vi.fn() }))
vi.mock('@/lib/dashboard/homeData', () => ({ countReviewsToAnswer: vi.fn(async () => 0) }))
vi.mock('@/lib/spend/counted-spend', () => ({ readCountedSpend: vi.fn() }))

import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import { HABIT_PREVIEWS } from '@/components/admin/HabitEmailPreviews'
import type { OwnerWeeklyData, WeeklyEditData } from '@/lib/email/templates/habit-weekly'
import { localClock } from '@/lib/notify/clock'
import { readCountedSpend } from '@/lib/spend/counted-spend'
import { claimSend } from '@/lib/notify/send'
import { eventWhen, isEditHour, isFirstThursday, previousMonth, runWeeklyJob } from '@/lib/notify/weeklyJob'

const USER = 'user-1'
const ATL = 'city-atl'

// Thursday 17 Dec 2026, 8:30 in New York.
const THU_830_NY = new Date('2026-12-17T13:30:00Z')
// Thursday 7 Jan 2027, 8:30 in New York: a first Thursday.
const FIRST_THU = new Date('2027-01-07T13:30:00Z')

const pref = (over: Record<string, unknown> = {}) => ({
  user_id: USER,
  timezone: 'America/New_York',
  weekly_edit: true,
  owner_weekly: false,
  ...over,
})

const listing = (name: string, over: Record<string, unknown> = {}) => ({
  name,
  slug: name.toLowerCase().replace(/ /g, '-'),
  entity_type: 'business',
  city_id: ATL,
  cities: { slug: 'atlanta-ga' },
  ...over,
})

const approved = (cents: number, listingId: string) => ({
  user_id: USER,
  amount_cents: cents,
  purchase_date: '2026-12-01',
  status: 'approved',
  listing_id: listingId,
})

interface World {
  prefs?: unknown[]
  cityId?: string | null
  events?: unknown[]
  awards?: unknown[]
  receipts?: unknown[]
  page?: unknown
}

function world(w: World) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs') return { data: w.prefs ?? [pref()] }
      if (q.table === 'profiles') return { data: [{ id: USER, city_id: w.cityId === undefined ? ATL : w.cityId }] }
      if (q.table === 'cities') return { data: [{ id: ATL, name: 'Atlanta' }] }
      if (q.table === 'listing_details_event') return { data: w.events ?? [] }
      if (q.table === 'featured_awards') return { data: w.awards ?? [] }
      if (q.table === 'receipt_uploads') return { data: w.receipts ?? [] }
      if (q.table === 'shopping_lists') return { data: [] }
      if (q.table === 'listings') return { data: w.page ? [w.page] : [] }
      if (q.table === 'listing_posts') return { data: [] }
      return undefined
    },
  })
}

const send = vi.fn(async () => {})
const deps = { send, loadCatalog: async () => [], emailOf: async () => 'member@resend.dev' }
type Sent = { subject: string; react: { props: { data: WeeklyEditData & OwnerWeeklyData } } }
const sent = () => (send.mock.calls as unknown as [Sent][]).map((c) => c[0])
const refs = () => vi.mocked(claimSend).mock.calls.map((c) => c[1])

const EVENT = { starts_at: '2026-12-19T23:00:00Z', listings: listing('Holiday Market', { entity_type: 'event' }) }
const AWARD = { score: 9, listings: listing('Golden Hour Goods') }

beforeEach(() => {
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.stubEnv('EMAIL_PREFS_SECRET', 'x'.repeat(40))
  vi.stubEnv('SENDER_POSTAL_ADDRESS', '123 Sample St, Atlanta, GA 30303')
  vi.stubEnv('FEATURE_HAPPENING_NOW', 'true')
  vi.mocked(claimSend).mockReset()
  vi.mocked(claimSend).mockResolvedValue('claimed')
  vi.mocked(readCountedSpend).mockReset().mockResolvedValue({ data: [], error: null })
  vi.mocked(pagePeriodCounts).mockReset()
  vi.mocked(pagePeriodCounts).mockResolvedValue({ views: 128, taps: 4, shares: 1, saves: 9 })
  send.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

describe('the Thursday clock', () => {
  it('is 8:00 to 8:59 on Thursday in the member zone', () => {
    expect(isEditHour(localClock(THU_830_NY, 'America/New_York'))).toBe(true)
    expect(isEditHour(localClock(THU_830_NY, 'America/Chicago'))).toBe(false)
    expect(isEditHour(localClock(new Date('2026-12-17T14:30:00Z'), 'America/Chicago'))).toBe(true)
    expect(isEditHour(localClock(new Date('2026-12-19T13:30:00Z'), 'America/New_York'))).toBe(false)
  })

  it('knows a first Thursday and last month', () => {
    expect(isFirstThursday(localClock(FIRST_THU, 'America/New_York'))).toBe(true)
    expect(isFirstThursday(localClock(THU_830_NY, 'America/New_York'))).toBe(false)
    expect(previousMonth('2027-01-07')).toEqual({ from: '2026-12-01', until: '2027-01-01', label: 'December' })
    expect(previousMonth('2026-12-03')).toEqual({ from: '2026-11-01', until: '2026-12-01', label: 'November' })
  })

  it('writes an event time in the member zone', () => {
    expect(eventWhen('2026-12-19T23:00:00Z', 'America/New_York')).toBe('Sat, Dec 19, 6:00 PM')
    expect(eventWhen('2026-12-19T23:00:00Z', 'America/Los_Angeles')).toBe('Sat, Dec 19, 3:00 PM')
  })
})

describe('runWeeklyJob gates', () => {
  it.each([
    ['FEATURE_HABITS', 'flag_off'],
    ['EMAIL_PREFS_SECRET', 'no_link'],
    ['SENDER_POSTAL_ADDRESS', 'no_postal'],
  ])('reads and sends nothing without %s', async (name, why) => {
    vi.stubEnv(name, '')
    const f = world({})
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.skipped).toBe(why)
    expect(f.queries).toHaveLength(0)
  })

  it('reads nothing more when nobody is at 8:00 Thursday', async () => {
    const f = world({ prefs: [pref({ timezone: 'America/Los_Angeles' })] })
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.due).toBe(0)
    expect(f.queries.map((q) => q.table)).toEqual(['notification_prefs'])
  })
})

describe('the Weekly Edit', () => {
  it('sends with two sections, once by local Thursday', async () => {
    const f = world({ events: [EVENT], awards: [AWARD] })
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.sent.weekly_edit).toBe(1)
    expect(refs()[0]).toMatchObject({ userId: USER, kind: 'weekly_edit', ref: 'weekly_edit:2026-12-17' })
    const mail = sent()[0]!
    expect(mail.subject).toBe('Your Weekly Edit From The BLACQList')
    const data = mail.react.props.data
    expect(data.cityName).toBe('Atlanta')
    expect(data.weekend).toEqual([
      { name: 'Holiday Market', when: 'Sat, Dec 19, 6:00 PM', href: expect.stringContaining('/api/email/go?to=') },
    ])
    expect(decodeURIComponent(data.weekend[0]!.href)).toContain('/atlanta-ga/event/holiday-market')
    expect(data.business?.name).toBe('Golden Hour Goods')
    expect(data.collective).toBeNull()
    // The events read is limited to the next four days and to published pages.
    const ev = f.queries.find((q) => q.table === 'listing_details_event')!
    expect(ev.filters).toContainEqual(['eq', 'listings.status', 'published'])
    expect(ev.filters).toContainEqual(['in', 'listings.city_id', [ATL]])
    const featured = f.queries.find((q) => q.table === 'featured_awards')!
    expect(featured.filters).toContainEqual(['eq', 'week_start', '2026-12-07'])
  })

  it('is skipped with one section, and the footprint counts approved receipts only', async () => {
    const thin = world({ cityId: null, receipts: [approved(4500, 'l1'), { ...approved(9900, 'l2'), status: 'pending_review' }] })
    const out = await runWeeklyJob(thin.client as never, THU_830_NY, deps)
    expect(out.thin).toBe(1)
    expect(send).not.toHaveBeenCalled()
    expect(claimSend).not.toHaveBeenCalled()

    const two = world({ cityId: null, awards: [AWARD], receipts: [approved(4500, 'l1'), { ...approved(9900, 'l2'), status: 'pending_review' }] })
    await runWeeklyJob(two.client as never, THU_830_NY, deps)
    expect(sent()[0]!.react.props.data.footprint).toMatchObject({ amount: '$45', businesses: 1 })
    expect(sent()[0]!.react.props.data.weekend).toEqual([])
  })

  it('prefers a Featured business in the home city', async () => {
    const elsewhere = { score: 50, listings: listing('Far Away Books', { city_id: 'city-chi' }) }
    const f = world({ events: [EVENT], awards: [elsewhere, AWARD] })
    await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(sent()[0]!.react.props.data.business?.name).toBe('Golden Hour Goods')
  })

  it('adds last month on The Collective on a first Thursday, held under 5 receipts', async () => {
    const row = (i: number, created_at: string) => ({ id: `s${i}`, amount_cents: 2000, listing_id: `l${i % 3}`, created_at })
    const five = Array.from({ length: 5 }, (_, i) => row(i, '2026-12-1' + i + 'T12:00:00Z'))
    // Outside December: November and January rows are left out of the total.
    const others = [row(7, '2026-11-30T23:00:00Z'), row(8, '2027-01-01T01:00:00Z')]
    vi.mocked(readCountedSpend).mockResolvedValue({ data: [...five, ...others], error: null })
    const f = world({ awards: [AWARD] })
    await runWeeklyJob(f.client as never, FIRST_THU, deps)
    expect(sent()[0]!.react.props.data.collective).toMatchObject({ month: 'December', amount: '$100', receipts: 5, businesses: 3 })
    expect(readCountedSpend).toHaveBeenCalledWith(f.client)

    send.mockClear()
    vi.mocked(readCountedSpend).mockResolvedValue({ data: [...five.slice(0, 4), ...others], error: null })
    const held = world({ awards: [AWARD], events: [EVENT] })
    await runWeeklyJob(held.client as never, FIRST_THU, deps)
    expect(sent()[0]!.react.props.data.collective).toBeNull()

    // Not a first Thursday: The Collective is not read at all.
    vi.mocked(readCountedSpend).mockClear()
    const mid = world({ awards: [AWARD], events: [EVENT] })
    await runWeeklyJob(mid.client as never, THU_830_NY, deps)
    expect(readCountedSpend).not.toHaveBeenCalled()
  })

  it('a held claim sends nothing', async () => {
    vi.mocked(claimSend).mockResolvedValue('already_sent')
    const f = world({ events: [EVENT], awards: [AWARD] })
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.held.already_sent).toBe(1)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('the owner weekly note', () => {
  const page = (over: Record<string, unknown> = {}) => ({
    id: 'page-1',
    name: 'Sweet Auburn Bakery',
    slug: 'sweet-auburn-bakery',
    status: 'published',
    entity_type: 'business',
    tier: 'starter',
    tagline: 'Pies',
    meta_title: null,
    cover_image_path: 'c.jpg',
    cities: { slug: 'atlanta-ga' },
    listing_details_business: { description: 'd', phone: '1', website_url: null, cta_type: 'call' },
    ...over,
  })
  const owner = pref({ weekly_edit: false, owner_weekly: true })

  it('has the week numbers on a plan with them, and one thing to try', async () => {
    const f = world({ prefs: [owner], page: page() })
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.sent.owner_weekly).toBe(1)
    expect(refs()[0]).toMatchObject({ kind: 'owner_weekly', ref: 'owner_weekly:2026-12-17' })
    const mail = sent()[0]!
    expect(mail.subject).toBe('Your Week on The BLACQList: Sweet Auburn Bakery')
    expect(mail.react.props.data.stats).toEqual({ views: 128, saves: 9 })
    expect(mail.react.props.data.oneThing.label).toBeTruthy()
    expect(mail.react.props.data.oneThing.href).toContain('/api/email/go?to=')
    const [, listingId, from, to] = vi.mocked(pagePeriodCounts).mock.calls[0]!
    expect(listingId).toBe('page-1')
    expect(Date.parse(to) - Date.parse(from)).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('reads no numbers for a free page, and sends nothing without a page', async () => {
    const free = world({ prefs: [owner], page: page({ tier: 'free' }) })
    await runWeeklyJob(free.client as never, THU_830_NY, deps)
    expect(pagePeriodCounts).not.toHaveBeenCalled()
    expect(sent()[0]!.react.props.data.stats).toBeNull()

    send.mockClear()
    const none = world({ prefs: [owner] })
    const out = await runWeeklyJob(none.client as never, THU_830_NY, deps)
    expect(out.noPage).toBe(1)
    expect(send).not.toHaveBeenCalled()
  })

  it('reads the owner page with the service client, scoped to the owner', async () => {
    const f = world({ prefs: [owner], page: page() })
    await runWeeklyJob(f.client as never, THU_830_NY, deps)
    const read = f.queries.find((q) => q.table === 'listings')!
    expect(read.filters).toContainEqual(['eq', 'owner_user_id', USER])
    expect(read.filters).toContainEqual(['is', 'deleted_at', null])
  })
})

describe('the copy', () => {
  const BANNED = [/verified/i, /confirmed/i, /\ball\b/i, /\bevery\b/i, /\bonly\b/i, /100%/, /—/, /[()]/]

  it.each(['weekly-edit', 'owner-weekly', 'owner-weekly-shop'])('%s has none of the banned words', async (key) => {
    const p = HABIT_PREVIEWS.find((x) => x.key === key)!
    expect(p).toBeTruthy()
    const text = await render(p.email, { plainText: true })
    // The footer's postal sample and links are not copy.
    const copy = text.split('You’re getting this')[0]!.split("You're getting this")[0]!.replace(/\[https?:[^\]]*\]/g, '')
    for (const re of BANNED) expect(copy).not.toMatch(re)
    expect(p.subject).not.toMatch(/verified|—/i)
  })
})
