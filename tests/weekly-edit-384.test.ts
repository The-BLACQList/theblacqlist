// =============================================================================
// Ticket 384 (My Account H7): the Weekly Edit on the account page's builder,
// and the owner weekly note (both from 368, trimmed for main).
//   * Thursday 8:00 to 8:59 in the member's zone, once a week by local date
//   * the Edit is the page's This Week Near You, card for card, with One
//     Business to Know in its own section, plus new from places they saved
//     in the last 7 days; skipped with fewer than 2 sections
//   * one run reads each city once, however many members live there
//   * the saved-places read has a fixed window: it never reads or moves the
//     page's visit window
//   * the owner note: numbers only on a plan that has them, what is waiting,
//     and One Thing Today
//   * nothing runs without the flag, the unsubscribe secret or the address
//   * the copy: none of the banned words; the cron runs both jobs
// =============================================================================

import { render } from '@react-email/components'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))
vi.mock('@/lib/analytics/pageCounts', () => ({ pagePeriodCounts: vi.fn() }))
vi.mock('@/lib/dashboard/homeData', () => ({ countReviewsToAnswer: vi.fn(async () => 0) }))
vi.mock('@/lib/listings/happeningNowFeed', () => ({ loadHappeningNowFeed: async () => [] }))

import { HABIT_PREVIEWS } from '@/components/admin/HabitEmailPreviews'
import type { SinceItem } from '@/lib/account/sinceLastCame'
import { loadSinceLastCame } from '@/lib/account/sinceLastCameData'
import { weekWindow, type WeekCard, type YourWeek } from '@/lib/account/yourWeek'
import { loadYourWeek, newWeekShare } from '@/lib/account/yourWeekData'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import type { OwnerWeeklyData, WeeklyEditData } from '@/lib/email/templates/habit-weekly'
import { localClock } from '@/lib/notify/clock'
import { claimSend } from '@/lib/notify/send'
import { buildEdit, isEditHour, runWeeklyJob, SAVED_LOOKBACK_MS, type WeeklyDeps } from '@/lib/notify/weeklyJob'

const USER = 'user-1'
const CITY = { id: 'atl', name: 'Atlanta', slug: 'atlanta' }

// Thursday 17 Dec 2026, 8:30 in New York.
const THU_830_NY = new Date('2026-12-17T13:30:00Z')

const pref = (over: Record<string, unknown> = {}) => ({
  user_id: USER,
  timezone: 'America/New_York',
  weekly_edit: true,
  owner_weekly: false,
  ...over,
})

const card = (kind: WeekCard['kind'], id: string, over: Partial<WeekCard> = {}): WeekCard => ({
  key: `${kind}:${id}`,
  kind,
  title: `Title ${id}`,
  byline: `Byline ${id}`,
  href: `/atlanta/business/${id}`,
  imageSrc: null,
  listingId: id,
  listingName: `Biz ${id}`,
  categoryId: 'food',
  categoryName: 'Food',
  sortAt: 0,
  ...over,
})

const week = (over: Partial<YourWeek> = {}): YourWeek => ({
  city: CITY,
  hasPlace: true,
  window: weekWindow(THU_830_NY, 'America/New_York'),
  hero: card('event', 'ev1', { title: 'Holiday Market', byline: 'Sat, Dec 19, 6:00 PM', href: '/atlanta/event/ev1' }),
  more: [card('post', 'p1', { title: 'Pies Are Back', byline: 'Sweet Auburn Bakery' }), card('pick', 'gold')],
  rung: 'city',
  ...over,
})

const savedItem = (over: Partial<SinceItem> = {}): SinceItem => ({
  key: 'deal:d1',
  kind: 'deal',
  title: '20% Off Gift Sets',
  byline: 'Shea Studio',
  href: '/atlanta/business/shea-studio',
  listingId: 'shea',
  at: 0,
  ...over,
})

interface World {
  prefs?: unknown[]
  page?: unknown
}

function world(w: World = {}, over: (q: FakeQuery) => Answer | undefined = () => undefined) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      const o = over(q)
      if (o) return o
      if (q.table === 'notification_prefs') return { data: w.prefs ?? [pref()] }
      if (q.table === 'listings') return { data: w.page ? [w.page] : [] }
      if (q.table === 'listing_posts') return { data: [] }
      return { data: [] }
    },
  })
}

const send = vi.fn(async () => {})
const loadWeek = vi.fn<NonNullable<WeeklyDeps['loadWeek']>>()
const loadSaved = vi.fn<NonNullable<WeeklyDeps['loadSaved']>>()
const deps: WeeklyDeps = {
  send,
  memberOf: async () => ({ email: 'member@resend.dev', interests: ['food'] }),
  loadWeek,
  loadSaved,
}
type Sent = { subject: string; react: { props: { data: WeeklyEditData & OwnerWeeklyData; buttonUrl: string } } }
const sent = () => (send.mock.calls as unknown as [Sent][]).map((c) => c[0])
const refs = () => vi.mocked(claimSend).mock.calls.map((c) => c[1])
const target = (href: string) => decodeURIComponent(href.split('to=')[1]!.split('&k=')[0]!)

beforeEach(() => {
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.stubEnv('EMAIL_PREFS_SECRET', 'x'.repeat(40))
  vi.stubEnv('SENDER_POSTAL_ADDRESS', '123 Sample St, Atlanta, GA 30303')
  vi.stubEnv('FEATURE_HAPPENING_NOW', 'true')
  vi.mocked(claimSend).mockReset().mockResolvedValue('claimed')
  vi.mocked(pagePeriodCounts).mockReset().mockResolvedValue({ views: 128, taps: 4, shares: 1, saves: 9 })
  loadWeek.mockReset().mockResolvedValue(week())
  loadSaved.mockReset().mockResolvedValue([savedItem()])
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
})

describe('runWeeklyJob gates', () => {
  it.each([
    ['FEATURE_HABITS', 'flag_off'],
    ['EMAIL_PREFS_SECRET', 'no_link'],
    ['SENDER_POSTAL_ADDRESS', 'no_postal'],
  ])('reads and sends nothing without %s', async (name, why) => {
    vi.stubEnv(name, '')
    const f = world()
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.skipped).toBe(why)
    expect(f.queries).toHaveLength(0)
    expect(loadWeek).not.toHaveBeenCalled()
  })

  it('reads nothing more when nobody is at 8:00 Thursday', async () => {
    const f = world({ prefs: [pref({ timezone: 'America/Los_Angeles' })] })
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.due).toBe(0)
    expect(f.queries.map((q) => q.table)).toEqual(['notification_prefs'])
    expect(loadWeek).not.toHaveBeenCalled()
  })
})

describe('buildEdit: the page’s week, in the email', () => {
  it('keeps the page’s cards in the page’s order, the pick in its own section', () => {
    const w = week()
    const edit = buildEdit(w, [savedItem()])
    const pageCards = [w.hero, ...w.more].filter((c) => c && c.kind !== 'pick')
    expect(edit.week.map((c) => c.title)).toEqual(pageCards.map((c) => c!.title))
    expect(edit.week.map((c) => target(c.href).split('?')[0])).toEqual(pageCards.map((c) => c!.href))
    expect(edit.week[0]!.note).toBe('This Week · Sat, Dec 19, 6:00 PM')
    expect(edit.week[1]!.note).toBe('Happening Now · Sweet Auburn Bakery')
    expect(edit.business).toMatchObject({ title: 'Title gold', note: 'Food' })
    expect(target(edit.business!.href)).toContain('/atlanta/business/gold?utm_source=email')
    expect(edit.saved).toEqual([
      { title: '20% Off Gift Sets', note: 'New Deal · Shea Studio', href: expect.stringContaining('/api/email/go?to=') },
    ])
    expect(edit.cityName).toBe('Atlanta')
    expect(edit.weekLabel).toBe('Thu, Dec 17 to Sun, Dec 20')
  })

  it('does not call Featured from anywhere "near" the member', () => {
    expect(buildEdit(week({ rung: 'featured' }), []).cityName).toBeNull()
    expect(buildEdit(week({ city: null, rung: 'featured' }), []).cityName).toBeNull()
  })

  it('has no pick section when the week has no pick', () => {
    const edit = buildEdit(week({ more: [card('post', 'p1')] }), [])
    expect(edit.business).toBeNull()
    expect(edit.week).toHaveLength(2)
  })
})

describe('the Weekly Edit', () => {
  it('sends with two sections or more, once by local Thursday, to My Account', async () => {
    const f = world()
    const out = await runWeeklyJob(f.client as never, THU_830_NY, deps)
    expect(out.sent.weekly_edit).toBe(1)
    expect(refs()[0]).toMatchObject({ userId: USER, kind: 'weekly_edit', ref: 'weekly_edit:2026-12-17' })
    const mail = sent()[0]!
    expect(mail.subject).toBe('Your Weekly Edit From The BLACQList')
    expect(target(mail.react.props.buttonUrl)).toMatch(/^\/account\?/)
    expect(loadWeek.mock.calls[0]![2]).toMatchObject({ interests: ['food'], now: THU_830_NY })
    expect(loadSaved.mock.calls[0]![2]).toEqual({
      now: THU_830_NY,
      from: new Date(THU_830_NY.getTime() - SAVED_LOOKBACK_MS),
    })
  })

  it('is skipped with one section', async () => {
    loadWeek.mockResolvedValue(week({ more: [] }))
    loadSaved.mockResolvedValue([])
    const out = await runWeeklyJob(world().client as never, THU_830_NY, deps)
    expect(out.thin).toBe(1)
    expect(send).not.toHaveBeenCalled()
    expect(claimSend).not.toHaveBeenCalled()
  })

  it('a held claim sends nothing', async () => {
    vi.mocked(claimSend).mockResolvedValue('already_sent')
    const out = await runWeeklyJob(world().client as never, THU_830_NY, deps)
    expect(out.held.already_sent).toBe(1)
    expect(send).not.toHaveBeenCalled()
  })

  it('no address: nothing claimed, nothing sent', async () => {
    const out = await runWeeklyJob(world().client as never, THU_830_NY, {
      ...deps,
      memberOf: async () => ({ email: null, interests: [] }),
    })
    expect(out.noEmail).toBe(1)
    expect(claimSend).not.toHaveBeenCalled()
  })

  it('one member failing does not stop the next', async () => {
    loadWeek.mockRejectedValueOnce(new Error('boom'))
    const two = world({ prefs: [pref(), pref({ user_id: 'user-2' })] })
    const out = await runWeeklyJob(two.client as never, THU_830_NY, deps)
    expect(out.failed).toBe(1)
    expect(out.sent.weekly_edit).toBe(1)
  })
})

describe('one run reads each city once', () => {
  const listing = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    name: `Biz ${id}`,
    slug: id,
    entity_type: 'business',
    tier: 'free',
    cover_image_path: null,
    category_id: 'food',
    city_id: 'atl',
    categories: { name: 'Food' },
    cities: { slug: 'atlanta' },
    ...extra,
  })
  const answer = (q: FakeQuery): Answer | undefined => {
    if (q.table === 'profiles') return { data: { city_id: 'atl', home_place_geoid: '1304000', cities: CITY } }
    if (q.table === 'notification_prefs' && q.single) return { data: { timezone: 'America/New_York' } }
    if (q.table === 'listing_details_event')
      return { data: [{ starts_at: '2026-12-19T00:00:00Z', listings: listing('ev1', { entity_type: 'event' }) }] }
    if (q.table === 'featured_awards') return { data: [{ score: 9, listings: listing('feat1') }] }
    return undefined
  }

  it('shares the city and Featured reads across members, and the page reads its own', async () => {
    const svc = world({}, answer)
    const share = newWeekShare()
    const a = await loadYourWeek(svc.client as never, 'u1', { interests: [], now: THU_830_NY, share })
    const b = await loadYourWeek(svc.client as never, 'u2', { interests: [], now: THU_830_NY, share })
    expect(a.hero?.key).toBe(b.hero?.key)
    expect(svc.queries.filter((q) => q.table === 'listing_details_event')).toHaveLength(1)
    expect(svc.queries.filter((q) => q.table === 'featured_awards')).toHaveLength(1)
    // Each member's own reads still happen once each.
    expect(svc.queries.filter((q) => q.table === 'saves')).toHaveLength(2)

    const page = world({}, answer)
    await loadYourWeek(page.client as never, 'u1', { interests: [], now: THU_830_NY })
    await loadYourWeek(page.client as never, 'u2', { interests: [], now: THU_830_NY })
    expect(page.queries.filter((q) => q.table === 'listing_details_event')).toHaveLength(2)
  })

  it('the job passes one share for the run', async () => {
    const two = world({ prefs: [pref(), pref({ user_id: 'user-2' })] })
    await runWeeklyJob(two.client as never, THU_830_NY, deps)
    expect(loadWeek.mock.calls[0]![2].share).toBe(loadWeek.mock.calls[1]![2].share)
  })
})

describe('new from places they saved: a fixed window', () => {
  it('neither reads the visit row nor looks past the window', async () => {
    vi.stubEnv('FEATURE_COUPONS', 'true')
    const from = new Date(THU_830_NY.getTime() - SAVED_LOOKBACK_MS)
    const svc = world({}, (q) => (q.table === 'saves' ? { data: [{ listing_id: 'shea' }] } : undefined))
    const out = await loadSinceLastCame(svc.client as never, USER, { interests: [], now: THU_830_NY, from })
    expect(out.from).toBe(from.toISOString())
    expect(svc.queries.some((q) => q.table === 'account_visits')).toBe(false)
    const deals = svc.queries.find((q) => q.table === 'listing_deals')
    expect(deals?.filters).toContainEqual(['gte', 'starts_at', from.toISOString()])
    const events = svc.queries.find((q) => q.table === 'listing_details_event')
    expect(events?.filters).toContainEqual(['gte', 'listings.published_at', from.toISOString()])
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
    cover_image_path: 'c.jpg',
    cities: { slug: 'atlanta' },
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
    // The member Edit was off: the week was not read.
    expect(loadWeek).not.toHaveBeenCalled()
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

  it('reads the owner page scoped to the owner', async () => {
    const f = world({ prefs: [owner], page: page() })
    await runWeeklyJob(f.client as never, THU_830_NY, deps)
    const read = f.queries.find((q) => q.table === 'listings')!
    expect(read.filters).toContainEqual(['eq', 'owner_user_id', USER])
    expect(read.filters).toContainEqual(['is', 'deleted_at', null])
  })
})

describe('the copy', () => {
  const BANNED = [/verified/i, /confirmed/i, /\ball\b/i, /\bevery\b/i, /\bonly\b/i, /100%/, /—/, /[()]/]

  it.each(['weekly-edit', 'owner-weekly'])('%s has none of the banned words', async (key) => {
    const p = HABIT_PREVIEWS.find((x) => x.key === key)!
    expect(p).toBeTruthy()
    const text = await render(p.email, { plainText: true })
    // The footer's postal sample and links are not copy.
    const copy = text.split('You’re getting this')[0]!.split("You're getting this")[0]!.replace(/\[https?:[^\]]*\]/g, '')
    for (const re of BANNED) expect(copy).not.toMatch(re)
    expect(p.subject).not.toMatch(/verified|—/i)
  })
})

// ─── The cron ────────────────────────────────────────────────────────────────

describe('GET /api/cron/notify runs the weekly pass too', () => {
  it('with one service client, and a weekly failure is a 500 after the alerts ran', async () => {
    vi.resetModules()
    const notify = vi.fn(async () => ({ due: 1, sent: 1, failed: 0 }))
    const weekly = vi.fn(async () => ({ due: 2, sent: {}, held: {}, thin: 0, noPage: 0, noEmail: 0, failed: 0 }))
    const service = { tag: 'service' }
    vi.doMock('@/lib/notify/notifyJob', () => ({ runNotifyJob: notify }))
    vi.doMock('@/lib/notify/weeklyJob', () => ({ runWeeklyJob: weekly }))
    vi.doMock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: () => service }))
    vi.stubEnv('CRON_SECRET', 'cron-test')
    const { GET } = await import('@/app/api/cron/notify/route')
    const call = () =>
      GET(new NextRequest('http://localhost/api/cron/notify', { headers: { authorization: 'Bearer cron-test' } }))

    const ok = await call()
    expect(ok.status).toBe(200)
    expect((notify.mock.calls[0] as unknown[])[0]).toBe(service)
    expect((weekly.mock.calls[0] as unknown[])[0]).toBe(service)
    expect(await ok.json()).toMatchObject({ sent: 1, weekly: { due: 2 } })

    weekly.mockRejectedValueOnce(new Error('boom'))
    const bad = await call()
    expect(bad.status).toBe(500)
    expect((await bad.json()).weekly).toEqual({ failed: 1, error: 'boom' })

    vi.stubEnv('FEATURE_HABITS', '')
    notify.mockClear()
    weekly.mockClear()
    expect((await call()).status).toBe(200)
    expect(notify).not.toHaveBeenCalled()
    expect(weekly).not.toHaveBeenCalled()
  })
})
