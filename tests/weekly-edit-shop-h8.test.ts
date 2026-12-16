// =============================================================================
// H8 (staging/shop): the Weekly Edit's Shop section on top of main's Edit (384).
//   * New Since You Last Looked: saved lists with new options, up to 3
//   * it counts as a section toward the 2-section minimum
//   * the Shop catalog is read once per run, and only when a member has a list
//   * a failed list read leaves the section out, not the whole Edit
// The rest of the Edit and the owner note are tests/weekly-edit-384.test.ts;
// the owner note's Your Shop part is tests/owner-shop-week.test.ts.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))
vi.mock('@/lib/ai/cue/shopData', () => ({ loadShopCatalog: vi.fn() }))
// Each list's name says how many new options it has: "Pantry:3".
vi.mock('@/lib/marketplace/savedLists/server', () => ({
  newSinceSeen: (row: { name: string }) => Number(row.name.split(':')[1] ?? 0),
}))

import { weekWindow, type YourWeek } from '@/lib/account/yourWeek'
import { editSectionCount, type WeeklyEditData } from '@/lib/email/templates/habit-weekly'
import { claimSend } from '@/lib/notify/send'
import { buildEdit, runWeeklyJob, type WeeklyDeps } from '@/lib/notify/weeklyJob'

// Thursday 17 Dec 2026, 8:30 in New York.
const THU_830_NY = new Date('2026-12-17T13:30:00Z')

const emptyWeek: YourWeek = {
  city: null,
  hasPlace: false,
  window: weekWindow(THU_830_NY, 'America/New_York'),
  hero: null,
  more: [],
  rung: 'featured',
}

const pref = (userId: string) => ({ user_id: userId, timezone: 'America/New_York', weekly_edit: true, owner_weekly: false })
const target = (href: string) => decodeURIComponent(href.split('to=')[1]!.split('&k=')[0]!)

function world(lists: Record<string, string[]>, users = Object.keys(lists), failLists = false) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs') return { data: users.map(pref) }
      if (q.table === 'shopping_lists') {
        if (failLists) return { error: { code: 'XX' } }
        const user = q.filters.find((f) => f[1] === 'profile_id')?.[2] as string
        return { data: (lists[user] ?? []).map((name) => ({ profile_id: user, name, items: [] })) }
      }
      return { data: [] }
    },
  })
}

const send = vi.fn(async () => {})
const loadCatalog = vi.fn(async () => [])
const deps: WeeklyDeps = {
  send,
  loadCatalog,
  memberOf: async () => ({ email: 'member@resend.dev', interests: [] }),
  loadWeek: async () => emptyWeek,
  // One other section, so the lists decide whether the Edit sends.
  loadSaved: async () => [
    { key: 'deal:d1', kind: 'deal', title: 'Holiday Gift Sets', byline: 'Shea Studio', href: '/b/shea', listingId: 'shea', at: 0 },
  ],
}
type Sent = { react: { props: { data: WeeklyEditData } } }
const sent = () => (send.mock.calls as unknown as [Sent][]).map((c) => c[0].react.props.data)

beforeEach(() => {
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.stubEnv('EMAIL_PREFS_SECRET', 'x'.repeat(40))
  vi.stubEnv('SENDER_POSTAL_ADDRESS', '123 Sample St, Atlanta, GA 30303')
  vi.mocked(claimSend).mockReset().mockResolvedValue('claimed')
  send.mockClear()
  loadCatalog.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

describe('New Since You Last Looked', () => {
  it('shows up to 3 lists, links to the lists page, and counts as a section', () => {
    const lists = ['A', 'B', 'C', 'D'].map((listName) => ({ listName, count: 1 }))
    const edit = buildEdit(emptyWeek, [], lists)
    expect(edit.newSince?.map((l) => l.listName)).toEqual(['A', 'B', 'C'])
    expect(target(edit.newSinceUrl!)).toMatch(/^\/account\/lists(\?|$)/)
    expect(editSectionCount(edit)).toBe(1)
    expect(editSectionCount(buildEdit(emptyWeek, []))).toBe(0)
  })

  it('sends the lists with new options and reads the catalog once per run', async () => {
    const summary = await runWeeklyJob(
      world({ u1: ['Pantry:3', 'Quiet:0'], u2: ['Self Care:1'] }).client as never,
      THU_830_NY,
      deps
    )
    expect(summary.sent.weekly_edit).toBe(2)
    expect(sent().map((d) => d.newSince)).toEqual([[{ listName: 'Pantry:3', count: 3 }], [{ listName: 'Self Care:1', count: 1 }]])
    expect(loadCatalog).toHaveBeenCalledTimes(1)
  })

  it('reads no catalog when nobody has a list', async () => {
    await runWeeklyJob(world({ u1: [] }).client as never, THU_830_NY, deps)
    expect(loadCatalog).not.toHaveBeenCalled()
  })

  it('a failed list read leaves the section out, not the Edit', async () => {
    const summary = await runWeeklyJob(
      world({ u1: ['Pantry:3'] }, ['u1'], true).client as never,
      THU_830_NY,
      deps
    )
    expect(summary.failed).toBe(0)
    // Saved places alone is one section: the Edit is skipped as thin, not failed.
    expect(summary.thin).toBe(1)
    expect(send).not.toHaveBeenCalled()
  })
})
