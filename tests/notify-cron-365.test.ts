// =============================================================================
// Ticket 365: the hourly notify cron.
//   * the local clock: weekday, hour and date in the member's zone
//   * nothing runs without the flag, the unsubscribe secret or the postal address
//   * reorder: Remind Me lists on their day, 7:00 to 9:59 local, not capped
//   * capped alerts in waking hours only, one a run, back in stock first
//   * new on your lists: once per new item, then alert_snapshot moves on
//   * new posts: live, started in the last day, as the page's plan shows them
//   * every send is claimed first; a held claim sends nothing
// The gates themselves (switch, cap, claim once) are in tests/notify-361.test.ts.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/ai/cue/shopData', () => ({ loadShopCatalog: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))

import { wordSet, type CatalogItem } from '@/lib/ai/cue/shopList'
import { localClock } from '@/lib/notify/clock'
import { freshPosts, newMatchKeys, nextAlertSnapshot, runNotifyJob } from '@/lib/notify/notifyJob'
import { claimSend } from '@/lib/notify/send'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const USER = id(1)
const SAUCE = id(2)
const SAUCE_TWO = id(3)
const LIST = id(10)
const EVENT = id(20)
const BAKERY = id(30)
const POST = id(31)

function item(pid: string, name: string, available = 5): CatalogItem {
  return {
    product: {
      kind: 'seller',
      id: pid,
      slug: name.toLowerCase().replace(/ /g, '-'),
      name,
      brand: 'Some Brand',
      department: 'pantry',
      imageUrl: null,
      how: 'ships',
      priceCents: 1200,
      lowCents: null,
      highCents: null,
      variants: [{ id: `${pid}-v1`, label: null, priceCents: 1200, available }],
      shop: { id: 'shop-1', name: 'Golden Hour Goods', href: '/x', hours: null },
    },
    nameWords: wordSet(name, 'Some Brand'),
    otherWords: wordSet(null),
    stockists: new Map(),
    pickupPoint: null,
    pickup: false,
  }
}

const CATALOG = [item(SAUCE, 'Hot Sauce'), item(SAUCE_TWO, 'Hot Sauce Smoked')]
const snap = (...ids: string[]) => ({ v: 1 as const, items: ids.map((i) => `seller:${i}`).sort(), stores: [] as string[] })

// Thursday 17 Dec 2026: 13:30 UTC is 8:30 in New York.
const THU_830_NY = new Date('2026-12-17T13:30:00Z')
// Saturday 19 Dec 2026: 12:20 UTC is 7:20 in New York.
const SAT_720_NY = new Date('2026-12-19T12:20:00Z')

function list(over: Record<string, unknown> = {}) {
  return {
    id: LIST,
    profile_id: USER,
    name: 'Pantry',
    items: [{ text: 'Hot Sauce', chosen_kind: 'seller', chosen_id: SAUCE }],
    repeat_day: null,
    remind: false,
    last_snapshot: snap(SAUCE, SAUCE_TWO),
    seen_snapshot: null,
    alert_snapshot: null,
    ...over,
  }
}

const prefs = (over: Record<string, unknown> = {}) => ({
  user_id: USER,
  timezone: 'America/New_York',
  list_alerts: true,
  back_in_stock: true,
  reorder: true,
  ...over,
})

function world(opts: { prefs?: unknown[]; lists?: unknown[]; events?: unknown[]; posts?: unknown[]; saves?: unknown[] }) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs') return { data: opts.prefs ?? [prefs()] }
      if (q.table === 'shopping_lists' && q.op === 'select') return { data: opts.lists ?? [list()] }
      if (q.table === 'stock_events' && q.op === 'select') return { data: opts.events ?? [] }
      if (q.table === 'stock_events' && q.op === 'update') return { data: [] }
      if (q.table === 'listing_posts' && q.cols === 'listing_id')
        return { data: (opts.posts ?? []).map((p) => ({ listing_id: (p as { listing_id: string }).listing_id })) }
      if (q.table === 'listing_posts') return { data: opts.posts ?? [] }
      if (q.table === 'saves') return { data: opts.saves ?? [] }
      return undefined
    },
  })
}

const send = vi.fn(async () => {})
const deps = { send, loadCatalog: async () => CATALOG, emailOf: async () => 'member@resend.dev' }
const sentKinds = () => (send.mock.calls as unknown as [{ subject: string }][]).map((c) => c[0].subject)
const refs = () => vi.mocked(claimSend).mock.calls.map((c) => c[1].ref)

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

describe('the local clock', () => {
  it('reads weekday, hour and date in the member zone, with a fallback', () => {
    expect(localClock(THU_830_NY, 'America/New_York')).toEqual({ weekday: 4, hour: 8, date: '2026-12-17' })
    expect(localClock(THU_830_NY, 'America/Los_Angeles').hour).toBe(5)
    expect(localClock(THU_830_NY, 'Pacific/Auckland').date).toBe('2026-12-18')
    expect(localClock(THU_830_NY, 'Not/AZone')).toEqual(localClock(THU_830_NY, 'America/New_York'))
    expect(localClock(new Date('2026-12-18T04:59:00Z'), 'America/New_York').hour).toBe(23)
  })
})

describe('runNotifyJob gates', () => {
  it.each([
    ['FEATURE_HABITS', 'flag_off'],
    ['EMAIL_PREFS_SECRET', 'no_link'],
    ['SENDER_POSTAL_ADDRESS', 'no_postal'],
  ])('reads and sends nothing without %s', async (name, why) => {
    vi.stubEnv(name, '')
    const f = world({})
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(out.skipped).toBe(why)
    expect(f.queries).toHaveLength(0)
    expect(send).not.toHaveBeenCalled()
  })

  it('only reads members with a switch on', async () => {
    const f = world({ prefs: [] })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    const read = f.queries.find((q) => q.table === 'notification_prefs' && !!q.cols?.includes('list_alerts'))
    expect(read?.filters).toContainEqual(['or', '', 'list_alerts.eq.true,back_in_stock.eq.true,reorder.eq.true'])
    expect(out.recipients).toBe(0)
    expect(f.queries.some((q) => q.table === 'listing_posts')).toBe(false)
  })
})

describe('reorder reminders', () => {
  const remindList = list({ remind: true, repeat_day: 6, last_snapshot: snap(SAUCE) })

  it('go on the list day in the morning, with the unsubscribe headers', async () => {
    const f = world({ lists: [remindList] })
    const out = await runNotifyJob(f.client as never, SAT_720_NY, deps)
    expect(refs()).toContain(`reorder:${LIST}:2026-12-19`)
    expect(out.sent.reorder).toBe(1)
    const call = (send.mock.calls as unknown as [{ to: string; subject: string; headers: Record<string, string> }][])[0]![0]
    expect(call.to).toBe('member@resend.dev')
    expect(call.subject).toBe('Time to Shop Pantry')
    expect(call.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(call.headers['List-Unsubscribe']).toContain('k=reorder')
  })

  it('wait for the morning, the day, and the switch', async () => {
    await runNotifyJob(world({ lists: [remindList] }).client as never, new Date('2026-12-19T16:20:00Z'), deps)
    await runNotifyJob(world({ lists: [list({ remind: true, repeat_day: 5 })] }).client as never, SAT_720_NY, deps)
    await runNotifyJob(world({ lists: [list({ repeat_day: 6 })] }).client as never, SAT_720_NY, deps)
    await runNotifyJob(world({ lists: [remindList], prefs: [prefs({ reorder: false })] }).client as never, SAT_720_NY, deps)
    expect(refs().filter((r) => r.startsWith('reorder:'))).toEqual([])
  })
})

describe('capped alerts', () => {
  it('back in stock goes first, and only one alert a run', async () => {
    const f = world({
      events: [{ id: EVENT, product_id: SAUCE, created_at: '2026-12-17T12:00:00Z' }],
      lists: [list({ seen_snapshot: snap(SAUCE) })],
    })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(refs()).toEqual([`stock:${EVENT}`])
    expect(sentKinds()).toEqual(['Back in Stock: Hot Sauce'])
    expect(out.sent).toEqual({ back_in_stock: 1 })
  })

  it('skips a restock the member can no longer buy, or did not pick', async () => {
    const soldOut = { ...deps, loadCatalog: async () => [item(SAUCE, 'Hot Sauce', 0), CATALOG[1]!] }
    const ev = [{ id: EVENT, product_id: SAUCE, created_at: '2026-12-17T12:00:00Z' }]
    await runNotifyJob(world({ events: ev }).client as never, THU_830_NY, soldOut)
    await runNotifyJob(
      world({ events: ev, lists: [list({ items: [{ text: 'Hot Sauce', chosen_kind: null, chosen_id: null }] })] })
        .client as never,
      THU_830_NY,
      deps
    )
    expect(refs().filter((r) => r.startsWith('stock:'))).toEqual([])
  })

  it('wait for waking hours', async () => {
    const f = world({
      events: [{ id: EVENT, product_id: SAUCE, created_at: '2026-12-17T12:00:00Z' }],
      lists: [list({ seen_snapshot: snap(SAUCE) })],
    })
    await runNotifyJob(f.client as never, new Date('2026-12-18T03:30:00Z'), deps)
    expect(claimSend).not.toHaveBeenCalled()
  })

  it('a held claim sends nothing and tries the next one', async () => {
    vi.mocked(claimSend).mockResolvedValueOnce('already_sent').mockResolvedValueOnce('claimed')
    const f = world({
      events: [{ id: EVENT, product_id: SAUCE, created_at: '2026-12-17T12:00:00Z' }],
      lists: [list({ seen_snapshot: snap(SAUCE) })],
    })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(refs()).toEqual([`stock:${EVENT}`, `list:${LIST}:2026-12-17`])
    expect(out.held).toEqual({ already_sent: 1 })
    expect(out.sent).toEqual({ new_match: 1 })
  })

  it('a capped member gets nothing, and nothing moves on', async () => {
    vi.mocked(claimSend).mockResolvedValue('capped')
    const f = world({ lists: [list({ seen_snapshot: snap(SAUCE) })] })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(send).not.toHaveBeenCalled()
    expect(f.queries.some((q) => q.table === 'shopping_lists' && q.op === 'update')).toBe(false)
  })
})

describe('new on your lists', () => {
  it('names the new item, then marks it told', async () => {
    const f = world({ lists: [list({ seen_snapshot: snap(SAUCE) })] })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(sentKinds()).toEqual(['New on Your List: Pantry'])
    const up = f.queries.find((q) => q.table === 'shopping_lists' && q.op === 'update')
    expect(up?.values).toEqual({ alert_snapshot: snap(SAUCE, SAUCE_TWO) })
    expect(up?.filters).toEqual([['eq', 'id', LIST]])
  })

  it('counts from the visit or the shop, plus what an email told them', () => {
    const now = snap(SAUCE, SAUCE_TWO)
    expect(newMatchKeys(list({ last_snapshot: snap(SAUCE) }), now)).toEqual([`seller:${SAUCE_TWO}`])
    expect(newMatchKeys(list({ last_snapshot: snap(SAUCE), alert_snapshot: snap(SAUCE_TWO) }), now)).toEqual([])
    expect(newMatchKeys(list({ seen_snapshot: snap(), last_snapshot: now }), now)).toHaveLength(2)
    expect(newMatchKeys(list({ last_snapshot: null }), now)).toEqual([])
    expect(nextAlertSnapshot(list({ alert_snapshot: snap(SAUCE_TWO) }), snap(SAUCE)).items).toEqual(
      snap(SAUCE, SAUCE_TWO).items
    )
  })
})

describe('new posts from saved businesses', () => {
  const post = (over: Record<string, unknown> = {}) => ({
    id: POST,
    listing_id: BAKERY,
    headline: 'Pies Are Back',
    body: 'Saturday pickup.',
    image_path: null,
    button_label: null,
    button_url: null,
    starts_at: '2026-12-17T11:00:00Z',
    ends_at: '2026-12-20T11:00:00Z',
    status: 'active',
    created_at: '2026-12-17T10:00:00Z',
    listings: {
      name: 'Sweet Auburn Bakery',
      slug: 'sweet-auburn-bakery',
      entity_type: 'business',
      tier: 'starter',
      cities: { slug: 'atlanta' },
    },
    ...over,
  })

  it('keeps live posts from the last day that the plan shows', () => {
    expect(freshPosts([post() as never], THU_830_NY)).toMatchObject([
      { id: POST, businessName: 'Sweet Auburn Bakery', href: '/atlanta/business/sweet-auburn-bakery' },
    ])
    expect(freshPosts([post({ starts_at: '2026-12-16T01:00:00Z' }) as never], THU_830_NY)).toEqual([])
    expect(freshPosts([post({ listings: { ...post().listings, tier: null } }) as never], THU_830_NY)).toEqual([])
  })

  it('emails a member who saved the business', async () => {
    const f = world({ lists: [], posts: [post()], saves: [{ user_id: USER, listing_id: BAKERY }] })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(refs()).toEqual([`post:${POST}`])
    expect(sentKinds()).toEqual(['Sweet Auburn Bakery Posted Something New'])
  })

  it('reads no posts with Happening Now off', async () => {
    vi.stubEnv('FEATURE_HAPPENING_NOW', 'false')
    const f = world({ lists: [], posts: [post()], saves: [{ user_id: USER, listing_id: BAKERY }] })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(f.queries.some((q) => q.table === 'listing_posts')).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('housekeeping', () => {
  it('closes stock events a day old', async () => {
    const f = world({ prefs: [] })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    const close = f.queries.find((q) => q.table === 'stock_events' && q.op === 'update')
    expect(close?.filters).toEqual([
      ['is', 'processed_at', null],
      ['lt', 'created_at', '2026-12-16T13:30:00.000Z'],
    ])
  })

  it('skips a member with no email address', async () => {
    const f = world({ lists: [list({ seen_snapshot: snap(SAUCE) })] })
    const out = await runNotifyJob(f.client as never, THU_830_NY, { ...deps, emailOf: async () => null })
    expect(out.noEmail).toBeGreaterThan(0)
    expect(claimSend).not.toHaveBeenCalled()
  })
})
