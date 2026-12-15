// =============================================================================
// Ticket 369: the habit measures (habit plan B6).
//   * /api/email/go only lands on a path on this site, and counts the open
//     for a real send kind
//   * the three events are server-only, so a browser can't send them
//   * list use and Shop My List are recorded after a success
//   * Weekly Meaningfully Active Users: distinct members with a kept save, a
//     receipt, a message or list use that week, testers left out
// =============================================================================

import { readFileSync } from 'fs'
import { join } from 'path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: vi.fn() }))

import { SERVER_ONLY_EVENTS, VALID_EVENT_NAMES } from '@/lib/analytics/constants'
import { trackServerEvent } from '@/lib/analytics/server'
import { safePath } from '@/lib/notify/emailLink'
import { habitLink } from '@/lib/notify/footer'
import { buildWeeklyKpis, summaryLines, withFailedSources, type KpiInput } from '@/lib/ops/weeklyKpis'
import { createClient } from '@/lib/supabase/server'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('safePath', () => {
  it('keeps a path on this site', () => {
    expect(safePath('/account/lists?utm_source=email')).toBe('/account/lists?utm_source=email')
    expect(safePath('/')).toBe('/')
  })

  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/a b', 'account', `/${'a'.repeat(600)}`])(
    'refuses %s',
    (raw) => {
      expect(safePath(raw as string | null)).toBeNull()
    }
  )
})

describe('GET /api/email/go', () => {
  const route = () => import('@/app/api/email/go/route')
  const get = (qs: string) => new Request(`http://localhost/api/email/go?${qs}`)

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://theblacqlist.com')
    vi.mocked(trackServerEvent).mockReset()
    vi.mocked(createClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    } as never)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('lands on the page and counts the open with the member', async () => {
    const res = await (await route()).GET(get(`to=${encodeURIComponent('/account/lists?a=1')}&k=back_in_stock`))
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://theblacqlist.com/account/lists?a=1')
    expect(trackServerEvent).toHaveBeenCalledWith({
      event_name: SERVER_ONLY_EVENTS.EMAIL_LINK_OPENED,
      user_id: 'user-1',
      properties: { kind: 'back_in_stock' },
    })
  })

  it('goes home for a link off the site, and counts nothing for an unknown kind', async () => {
    const res = await (await route()).GET(get(`to=${encodeURIComponent('//evil.example')}&k=nope`))
    expect(res.headers.get('location')).toBe('https://theblacqlist.com/')
    expect(trackServerEvent).not.toHaveBeenCalled()
  })

  it('still counts the open without a session', async () => {
    vi.mocked(createClient).mockRejectedValue(new Error('no cookies'))
    await (await route()).GET(get('to=/&k=reorder'))
    expect(vi.mocked(trackServerEvent).mock.calls[0]![0]).toMatchObject({ user_id: null })
  })

  it('is what habitLink points at, round trip', () => {
    const link = new URL(habitLink('/account/lists', 'new_match'))
    expect(link.pathname).toBe('/api/email/go')
    expect(link.searchParams.get('k')).toBe('new_match')
    expect(safePath(link.searchParams.get('to'))).toBe(
      '/account/lists?utm_source=email&utm_medium=habit&utm_campaign=new_match'
    )
  })
})

describe('the events', () => {
  it('are server-only', () => {
    for (const name of ['saved_list_used', 'shop_my_list_used', 'email_link_opened']) {
      expect(Object.values(SERVER_ONLY_EVENTS)).toContain(name)
      expect(VALID_EVENT_NAMES.has(name)).toBe(false)
    }
  })

  it('list use and Shop My List are recorded after a success', () => {
    const shop = src('app/api/marketplace/lists/[id]/shop/route.ts')
    expect(shop.indexOf("trackListUse(ctx.userId, id.data, 'shop')")).toBeGreaterThan(shop.indexOf('await shopSavedList('))
    const cart = src('app/api/marketplace/lists/[id]/cart/route.ts')
    expect(cart.indexOf("trackListUse(ctx.userId, id.data, 'cart')")).toBeGreaterThan(cart.indexOf('await savedListCart('))
    const cue = src('app/api/cue/list/route.ts')
    expect(cue.indexOf('SERVER_ONLY_EVENTS.SHOP_MY_LIST_USED')).toBeGreaterThan(cue.indexOf('requestId = row.id'))
  })
})

describe('Weekly Meaningfully Active Users', () => {
  const input = (over: Partial<KpiInput>): KpiInput => ({
    subscriptions: [],
    claims: [],
    signups: [],
    saves: [],
    saveEvents: [],
    excludedUserIds: new Set(['tester']),
    ...over,
  })
  const weeks = [new Date('2026-11-23T00:00:00Z'), new Date('2026-11-30T00:00:00Z')]
  const now = new Date('2026-12-08T00:00:00Z')

  it('counts each member once a week, across every kind of action', () => {
    const rows = buildWeeklyKpis(
      input({
        saveEvents: [
          { user_id: 'a', created_at: '2026-11-24T10:00:00Z', action: 'save' },
          { user_id: 'b', created_at: '2026-11-24T10:00:00Z', action: 'unsave' },
          { user_id: null, created_at: '2026-11-24T10:00:00Z', action: 'save' },
        ],
        activity: [
          { user_id: 'a', created_at: '2026-11-25T10:00:00Z' },
          { user_id: 'c', created_at: '2026-11-26T10:00:00Z' },
          { user_id: 'tester', created_at: '2026-11-26T10:00:00Z' },
          { user_id: null, created_at: '2026-11-26T10:00:00Z' },
          { user_id: 'c', created_at: '2026-12-01T10:00:00Z' },
        ],
      }),
      { weeks, now }
    )
    expect(rows.map((r) => r.wmau)).toEqual([2, 1])
  })

  it('is spoiled by a failed read of any of its sources, and named in the summary', () => {
    const rows = buildWeeklyKpis(input({}), { weeks, now })
    for (const source of ['receipts', 'messages', 'list use events', 'save_toggled events'] as const) {
      const spoiled = withFailedSources(rows, new Set([source]))
      expect(spoiled.every((r) => r.wmau !== 0)).toBe(true)
    }
    const text = summaryLines(rows, { excludedCount: 1, topUtmSources: [], sourceErrors: [] }).join('\n')
    expect(text).toContain('meaningfully active members')
    expect(text).toContain('wmau: Weekly Meaningfully Active Users')
  })
})
