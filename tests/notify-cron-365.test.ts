// =============================================================================
// Ticket 365 (ported to main by 378): the hourly notify cron.
//   * the local clock: weekday, hour and date in the member's zone
//   * nothing runs without the flag, the unsubscribe secret or the postal address
//   * new posts: live, started in the last day, as the page's plan shows them
//   * capped alerts in waking hours only, one a run
//   * every send is claimed first; a held claim sends nothing
// The Shop senders (reorder, back in stock, new on your lists) and their tests
// stay on staging/shop. The gates themselves (switch, cap, claim once) are in
// tests/notify-361.test.ts.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))

import { localClock } from '@/lib/notify/clock'
import { freshPosts, runNotifyJob } from '@/lib/notify/notifyJob'
import { claimSend } from '@/lib/notify/send'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const USER = id(1)
const BAKERY = id(30)
const POST = id(31)
const POST_TWO = id(32)
const GROCER = id(40)

// Thursday 17 Dec 2026: 13:30 UTC is 8:30 in New York.
const THU_830_NY = new Date('2026-12-17T13:30:00Z')

const prefs = (over: Record<string, unknown> = {}) => ({
  user_id: USER,
  timezone: 'America/New_York',
  list_alerts: true,
  ...over,
})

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

const SAVED = [{ user_id: USER, listing_id: BAKERY }]

function world(opts: { prefs?: unknown[]; posts?: unknown[]; saves?: unknown[] }) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs') return { data: opts.prefs ?? [prefs()] }
      if (q.table === 'listing_posts' && q.cols === 'listing_id')
        return { data: (opts.posts ?? []).map((p) => ({ listing_id: (p as { listing_id: string }).listing_id })) }
      if (q.table === 'listing_posts') return { data: opts.posts ?? [] }
      if (q.table === 'saves') return { data: opts.saves ?? [] }
      return undefined
    },
  })
}

const send = vi.fn(async () => {})
const deps = { send, emailOf: async () => 'member@resend.dev' }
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

  it('only reads members with the switch on', async () => {
    const f = world({ prefs: [] })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    const read = f.queries.find((q) => q.table === 'notification_prefs' && !!q.cols?.includes('list_alerts'))
    expect(read?.filters).toContainEqual(['eq', 'list_alerts', true])
    expect(out.recipients).toBe(0)
    expect(f.queries.some((q) => q.table === 'listing_posts')).toBe(false)
  })
})

describe('new posts from saved businesses', () => {
  it('keeps live posts from the last day that the plan shows', () => {
    expect(freshPosts([post() as never], THU_830_NY)).toMatchObject([
      { id: POST, businessName: 'Sweet Auburn Bakery', href: '/atlanta/business/sweet-auburn-bakery' },
    ])
    expect(freshPosts([post({ starts_at: '2026-12-16T01:00:00Z' }) as never], THU_830_NY)).toEqual([])
    expect(freshPosts([post({ listings: { ...post().listings, tier: null } }) as never], THU_830_NY)).toEqual([])
  })

  it('emails a member who saved the business, with the unsubscribe headers', async () => {
    const f = world({ posts: [post()], saves: SAVED })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(refs()).toEqual([`post:${POST}`])
    expect(sentKinds()).toEqual(['Sweet Auburn Bakery Posted Something New'])
    expect(out.sent).toEqual({ new_post: 1 })
    const call = (send.mock.calls as unknown as [{ to: string; headers: Record<string, string> }][])[0]![0]
    expect(call.to).toBe('member@resend.dev')
    expect(call.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(call.headers['List-Unsubscribe']).toContain('k=list_alerts')
  })

  it('sends nothing to a member who did not save it', async () => {
    const f = world({ posts: [post()], saves: [] })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(claimSend).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('reads no posts with Happening Now off', async () => {
    vi.stubEnv('FEATURE_HAPPENING_NOW', 'false')
    const f = world({ posts: [post()], saves: SAVED })
    await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(f.queries.some((q) => q.table === 'listing_posts')).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('capped alerts', () => {
  // Two saved businesses, one live post each (a starter page shows one).
  const twoPosts = [
    post(),
    post({
      id: POST_TWO,
      listing_id: GROCER,
      headline: 'Greens Are In',
      listings: { ...post().listings, name: 'Westside Grocer', slug: 'westside-grocer' },
    }),
  ]
  const twoSaved = [...SAVED, { user_id: USER, listing_id: GROCER }]

  it('only one alert a run', async () => {
    const f = world({ posts: twoPosts, saves: twoSaved })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(send).toHaveBeenCalledTimes(1)
    expect(out.sent).toEqual({ new_post: 1 })
  })

  it('wait for waking hours', async () => {
    const f = world({ posts: [post()], saves: SAVED })
    // Thursday 22:30 in New York.
    await runNotifyJob(f.client as never, new Date('2026-12-18T03:30:00Z'), deps)
    expect(claimSend).not.toHaveBeenCalled()
  })

  it('a held claim sends nothing and tries the next one', async () => {
    vi.mocked(claimSend).mockResolvedValueOnce('already_sent').mockResolvedValueOnce('claimed')
    const f = world({ posts: twoPosts, saves: twoSaved })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(refs()).toHaveLength(2)
    expect(out.held).toEqual({ already_sent: 1 })
    expect(out.sent).toEqual({ new_post: 1 })
  })

  it('a capped member gets nothing', async () => {
    vi.mocked(claimSend).mockResolvedValue('capped')
    const f = world({ posts: [post()], saves: SAVED })
    const out = await runNotifyJob(f.client as never, THU_830_NY, deps)
    expect(send).not.toHaveBeenCalled()
    expect(out.held).toEqual({ capped: 1 })
  })

  it('skips a member with no email address', async () => {
    const f = world({ posts: [post()], saves: SAVED })
    const out = await runNotifyJob(f.client as never, THU_830_NY, { ...deps, emailOf: async () => null })
    expect(out.noEmail).toBeGreaterThan(0)
    expect(claimSend).not.toHaveBeenCalled()
  })
})
