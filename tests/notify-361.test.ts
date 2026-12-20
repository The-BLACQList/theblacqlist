// Ticket 361: the notifications foundation. The SQL side is
// tests/migrations/notification-prefs.test.ts.
//   * Unsubscribe links carry an HMAC of member and switch; a tampered, short,
//     odd or other-member token is a no, never a throw. No secret, no link.
//   * canSend checks the flag, the link, the switch, then the 2-in-7-days cap
//     for alerts only. A failed read says no.
//   * A send is claimed once: a second claim for the same ref is already_sent.
//   * The unsubscribe route: GET changes nothing; POST turns one switch off,
//     with the flag off too.
//   * Time zones: only real IANA zones are kept.
//   * Notifications shows under Account only with the flag on.

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({ service: null as unknown }))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => h.service }))

import { ALERT_CAP, CAPPED_KINDS, PREF_FOR_KIND, SEND_KINDS } from '@/lib/notify/kinds'
import { canSend, claimSend, recordSend, turnOffPref } from '@/lib/notify/send'
import { listUnsubscribeHeaders, unsubscribePageUrl, unsubscribeToken, unsubscribeTokenValid } from '@/lib/notify/token'
import { cleanTimezone } from '@/lib/notify/timezone'
import { buildShellGroups, type ShellFlags } from '@/lib/account/shellNav'
import { GET, POST } from '@/app/api/email/unsubscribe/route'

const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const NOW = new Date('2026-12-17T13:00:00Z')
const SECRET = 's'.repeat(40)

beforeEach(() => {
  vi.stubEnv('EMAIL_PREFS_SECRET', SECRET)
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://example.test')
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('unsubscribe tokens', () => {
  it('accepts its own token and nothing else', () => {
    const t = unsubscribeToken(USER, 'weekly_edit')
    expect(t).toHaveLength(32)
    expect(unsubscribeTokenValid(USER, 'weekly_edit', t)).toBe(true)
    expect(unsubscribeTokenValid(USER.toUpperCase(), 'weekly_edit', t)).toBe(true)
    expect(unsubscribeTokenValid(OTHER, 'weekly_edit', t)).toBe(false)
    expect(unsubscribeTokenValid(USER, 'reorder', t)).toBe(false)
    const flipped = (t[0] === 'A' ? 'B' : 'A') + t.slice(1)
    expect(unsubscribeTokenValid(USER, 'weekly_edit', flipped)).toBe(false)
  })

  it('says no to odd input without throwing', () => {
    const t = unsubscribeToken(USER, 'weekly_edit')
    expect(unsubscribeTokenValid(null, 'weekly_edit', t)).toBe(false)
    expect(unsubscribeTokenValid('not-a-uuid', 'weekly_edit', t)).toBe(false)
    expect(unsubscribeTokenValid(USER, 'everything', t)).toBe(false)
    expect(unsubscribeTokenValid(USER, 'weekly_edit', t.slice(0, 31))).toBe(false)
    expect(unsubscribeTokenValid(USER, 'weekly_edit', 'é'.repeat(32))).toBe(false)
    expect(unsubscribeTokenValid(USER, 'weekly_edit', undefined)).toBe(false)
  })

  it('makes no link with a missing or short secret', () => {
    vi.stubEnv('EMAIL_PREFS_SECRET', 'short')
    expect(unsubscribeToken(USER, 'weekly_edit')).toBe('')
    expect(unsubscribeTokenValid(USER, 'weekly_edit', 'A'.repeat(32))).toBe(false)
  })

  it('builds the page link and the RFC 8058 headers', () => {
    const t = unsubscribeToken(USER, 'back_in_stock')
    expect(unsubscribePageUrl(USER, 'back_in_stock')).toBe(
      `https://example.test/email/unsubscribe?u=${USER}&k=back_in_stock&t=${t}`
    )
    expect(listUnsubscribeHeaders(USER, 'back_in_stock')).toEqual({
      'List-Unsubscribe': `<https://example.test/api/email/unsubscribe?u=${USER}&k=back_in_stock&t=${t}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    })
  })
})

function gateService({
  prefs,
  prefsError = false,
  sentLast7 = 0,
  countError = false,
}: {
  prefs?: Record<string, boolean> | null
  prefsError?: boolean
  sentLast7?: number
  countError?: boolean
}) {
  // fakeService has no count; head counts come back as `count` on the result.
  const f = fakeService({
    answer: (q: FakeQuery) => {
      if (q.table === 'notification_prefs') return prefsError ? { error: { code: 'XX' } } : { data: prefs ?? null }
      return undefined
    },
  })
  const from = f.client.from.bind(f.client)
  const client = {
    ...f.client,
    from(table: string) {
      if (table !== 'notification_sends') return from(table)
      const b = from(table)
      const wrapped = Object.assign(Object.create(null), b, {
        then(resolve: (v: unknown) => unknown) {
          f.queries.push({ table, op: 'select', filters: [] })
          return Promise.resolve(countError ? { count: null, error: { code: 'XX' } } : { count: sentLast7, error: null }).then(resolve)
        },
      })
      for (const k of ['select', 'eq', 'in', 'gte']) wrapped[k] = () => wrapped
      return wrapped
    },
  }
  return { client: client as never, queries: f.queries }
}

describe('canSend', () => {
  it('checks the flag, then the link, then the switch', async () => {
    const on = gateService({ prefs: { weekly_edit: true } })
    vi.stubEnv('FEATURE_HABITS', 'false')
    expect(await canSend(on.client, USER, 'weekly_edit', NOW)).toBe('flag_off')
    vi.stubEnv('FEATURE_HABITS', 'true')
    vi.stubEnv('EMAIL_PREFS_SECRET', '')
    expect(await canSend(on.client, USER, 'weekly_edit', NOW)).toBe('no_link')
    vi.stubEnv('EMAIL_PREFS_SECRET', SECRET)
    expect(await canSend(on.client, USER, 'weekly_edit', NOW)).toBe('ok')
    expect(await canSend(gateService({ prefs: null }).client, USER, 'weekly_edit', NOW)).toBe('off')
    expect(await canSend(gateService({ prefs: { weekly_edit: false } }).client, USER, 'weekly_edit', NOW)).toBe('off')
    expect(await canSend(gateService({ prefsError: true }).client, USER, 'weekly_edit', NOW)).toBe('error')
  })

  it('caps alerts at 2 in 7 days and leaves the Edit, owner note and reorder uncapped', async () => {
    const all = { weekly_edit: true, owner_weekly: true, list_alerts: true, back_in_stock: true, business_replied: true, reorder: true, saturday_plan: true }
    expect(ALERT_CAP).toBe(2)
    for (const kind of SEND_KINDS) {
      const full = gateService({ prefs: all, sentLast7: 2 })
      const want = CAPPED_KINDS.has(kind) ? 'capped' : 'ok'
      expect([kind, await canSend(full.client, USER, kind, NOW)]).toEqual([kind, want])
    }
    expect(await canSend(gateService({ prefs: all, sentLast7: 1 }).client, USER, 'back_in_stock', NOW)).toBe('ok')
    expect(await canSend(gateService({ prefs: all, countError: true }).client, USER, 'back_in_stock', NOW)).toBe('error')
    expect([...CAPPED_KINDS].sort()).toEqual(['back_in_stock', 'business_replied', 'new_match', 'new_post', 'saturday_plan'])
  })

  it('maps each send kind to its switch', () => {
    expect(PREF_FOR_KIND.new_match).toBe('list_alerts')
    expect(PREF_FOR_KIND.new_post).toBe('list_alerts')
    expect(PREF_FOR_KIND.weekly_edit).toBe('weekly_edit')
  })
})

describe('recordSend and claimSend', () => {
  const svc = (code?: string) =>
    fakeService({ answer: (q) => (q.table === 'notification_sends' && code ? { error: { code } } : undefined) })

  it('claims once; a repeat is already_sent', async () => {
    const ok = svc()
    expect(await recordSend(ok.client as never, USER, 'weekly_edit', '2026-W51', NOW)).toBe('claimed')
    expect(ok.queries[0]).toMatchObject({
      table: 'notification_sends',
      op: 'insert',
      rows: { user_id: USER, kind: 'weekly_edit', ref: '2026-W51', sent_at: NOW.toISOString() },
    })
    expect(await recordSend(svc('23505').client as never, USER, 'weekly_edit', '2026-W51', NOW)).toBe('already_sent')
    expect(await recordSend(svc('XX000').client as never, USER, 'weekly_edit', '2026-W51', NOW)).toBe('error')
  })

  it('claims nothing when the gate says no', async () => {
    const off = gateService({ prefs: { weekly_edit: false } })
    expect(await claimSend(off.client, { userId: USER, kind: 'weekly_edit', ref: '2026-W51', now: NOW })).toBe('off')
  })
})

describe('turnOffPref', () => {
  it('upserts the one switch off; a deleted account counts as off', async () => {
    const ok = fakeService({})
    expect(await turnOffPref(ok.client as never, USER, 'reorder')).toBe(true)
    expect(ok.queries[0]).toMatchObject({ table: 'notification_prefs', op: 'upsert', rows: { user_id: USER, reorder: false } })
    expect(await turnOffPref(fakeService({ answer: () => ({ error: { code: '23503' } }) }).client as never, USER, 'reorder')).toBe(true)
    expect(await turnOffPref(fakeService({ answer: () => ({ error: { code: 'XX000' } }) }).client as never, USER, 'reorder')).toBe(false)
  })
})

describe('/api/email/unsubscribe', () => {
  const link = (pref = 'weekly_edit', user = USER) =>
    `https://example.test/api/email/unsubscribe?u=${user}&k=${pref}&t=${unsubscribeToken(user, pref as 'weekly_edit')}`

  it('GET only forwards to the confirm page', async () => {
    const f = fakeService({})
    h.service = f.client
    const res = GET(new NextRequest(link()))
    expect(res.status).toBe(303)
    const to = new URL(res.headers.get('location')!)
    expect(to.pathname).toBe('/email/unsubscribe')
    expect(to.searchParams.get('k')).toBe('weekly_edit')
    expect(f.queries).toHaveLength(0)
  })

  it('a one-click POST turns the switch off, flag off too', async () => {
    vi.stubEnv('FEATURE_HABITS', 'false')
    const f = fakeService({})
    h.service = f.client
    const res = await POST(
      new NextRequest(link(), {
        method: 'POST',
        body: 'List-Unsubscribe=One-Click',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
      })
    )
    expect(res.status).toBe(200)
    expect(f.queries[0]).toMatchObject({ table: 'notification_prefs', op: 'upsert', rows: { user_id: USER, weekly_edit: false } })
  })

  it('a bad token changes nothing', async () => {
    const f = fakeService({})
    h.service = f.client
    const bad = link().replace(/t=[^&]+/, 't=' + 'A'.repeat(32))
    const res = await POST(new NextRequest(bad, { method: 'POST', body: 'List-Unsubscribe=One-Click' }))
    expect(res.status).toBe(404)
    expect(f.queries).toHaveLength(0)
  })

  it('the confirm page form is sent back with a status', async () => {
    h.service = fakeService({}).client
    const form = new FormData()
    form.set('u', USER)
    form.set('k', 'reorder')
    form.set('t', unsubscribeToken(USER, 'reorder'))
    form.set('from', 'page')
    const res = await POST(new NextRequest('https://example.test/api/email/unsubscribe', { method: 'POST', body: form }))
    expect(res.status).toBe(303)
    const to = new URL(res.headers.get('location')!)
    expect(to.searchParams.get('status')).toBe('done')
    expect(to.searchParams.get('k')).toBe('reorder')

    h.service = fakeService({ answer: () => ({ error: { code: 'XX000' } }) }).client
    const failed = await POST(new NextRequest('https://example.test/api/email/unsubscribe', { method: 'POST', body: form }))
    expect(new URL(failed.headers.get('location')!).searchParams.get('status')).toBe('error')
  })
})

describe('cleanTimezone', () => {
  it('keeps real zones only', () => {
    expect(cleanTimezone('America/Chicago')).toBe('America/Chicago')
    expect(cleanTimezone('America/Argentina/Buenos_Aires')).toBe('America/Argentina/Buenos_Aires')
    expect(cleanTimezone('UTC')).toBe('UTC')
    expect(cleanTimezone('Mars/Olympus')).toBeNull()
    expect(cleanTimezone("America/Chicago'; drop")).toBeNull()
    expect(cleanTimezone('')).toBeNull()
    expect(cleanTimezone(42)).toBeNull()
  })
})

describe('Notifications in the account menu', () => {
  const counts = { saved: 0, reviews: 0, claims: 0, claimsPending: 0, receipts: 0, receiptsToVerify: 0 }
  const flags: ShellFlags = { ownerReceipts: false, posts: false, bookings: false, shop: false, collectiveSoon: true }
  const account = (habits: boolean) =>
    buildShellGroups({ isOwner: false, isAdmin: false, pageId: null, counts, flags: { ...flags, habits } })
      .find((g) => g.slug === 'account')
      ?.items.map((i) => i.label)

  it('shows only with the habits flag on', () => {
    expect(account(false)).toEqual(['Settings'])
    expect(account(true)).toEqual(['Settings', 'Notifications'])
  })
})
