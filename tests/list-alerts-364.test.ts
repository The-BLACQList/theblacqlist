// =============================================================================
// Ticket 364: New Since You Last Looked and Remind Me on Saved Lists.
//   * the count: new options since the last visit, or since last shopped
//     before a first visit; none with the habits flag off
//   * a visit becomes the new mark, written only for lists that changed
//   * Remind Me needs a repeat day; clearing the day clears it
//   * the route: Remind Me needs the habits flag, and turning it on also
//     turns on Reorder Reminders with the browser's time zone
// The CHECKs and the stock trigger are in tests/migrations/list-alerts.test.ts.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: vi.fn(async () => true) }))
vi.mock('@/lib/ai/cue/shopData', () => ({ loadShopCatalog: vi.fn() }))
vi.mock('@/lib/marketplace/savedLists/server', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/marketplace/savedLists/server')>()
  return { ...real, updateSavedList: vi.fn() }
})

import { wordSet, type CatalogItem } from '@/lib/ai/cue/shopList'
import { loadShopCatalog } from '@/lib/ai/cue/shopData'
import * as server from '@/lib/marketplace/savedLists/server'
import { LISTS_COPY, updateListSchema, type SavedListItem } from '@/lib/marketplace/savedLists/shared'
import { createClient } from '@/lib/supabase/server'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const SAUCE = id(1)
const SAUCE_TWO = id(2)
const LIST_A = id(70)
const LIST_B = id(71)

function item(pid: string, name: string): CatalogItem {
  return {
    product: {
      kind: 'seller',
      id: pid,
      slug: pid,
      name,
      brand: 'Some Brand',
      department: 'pantry',
      imageUrl: null,
      how: 'ships',
      priceCents: 1200,
      lowCents: null,
      highCents: null,
      variants: [{ id: `${pid}-v1`, label: null, priceCents: 1200, available: 5 }],
      shop: null,
    },
    nameWords: wordSet(name, 'Some Brand'),
    otherWords: wordSet(null),
    stockists: new Map(),
    pickupPoint: null,
    pickup: false,
  }
}

const CATALOG = [item(SAUCE, 'Hot Sauce'), item(SAUCE_TWO, 'Hot Sauce Smoked')]
const ITEMS: SavedListItem[] = [{ text: 'Hot Sauce', chosen_kind: null, chosen_id: null }]
const snap = (...ids: string[]) => ({ v: 1, items: ids.map((i) => `seller:${i}`).sort(), stores: [] })

function row(over: Record<string, unknown> = {}) {
  return {
    id: LIST_A,
    name: 'Pantry',
    items: ITEMS,
    repeat_day: null,
    last_shopped_at: '2026-12-01T12:00:00Z',
    last_snapshot: snap(SAUCE),
    remind: false,
    seen_snapshot: null,
    ...over,
  }
}

const real = () =>
  vi.importActual<typeof import('@/lib/marketplace/savedLists/server')>('@/lib/marketplace/savedLists/server')

describe('New Since You Last Looked', () => {
  it('counts from the last visit, else from the last shop, else not at all', async () => {
    const { newSinceSeen } = await real()
    expect(newSinceSeen(row() as never, ITEMS, CATALOG)).toBe(1)
    expect(newSinceSeen(row({ seen_snapshot: snap(SAUCE, SAUCE_TWO) }) as never, ITEMS, CATALOG)).toBe(0)
    expect(newSinceSeen(row({ last_snapshot: null }) as never, ITEMS, CATALOG)).toBeNull()
  })

  it('is left out with the habits flag off', async () => {
    const { summarize } = await real()
    expect(summarize(row() as never, CATALOG).newSinceSeen).toBeNull()
    expect(summarize(row() as never, CATALOG, { habits: true }).newSinceSeen).toBe(1)
    expect(summarize(row({ remind: true, repeat_day: 2 }) as never, CATALOG).remind).toBe(true)
  })

  it('marks the visit only on lists whose matches changed, and only with the flag on', async () => {
    vi.mocked(loadShopCatalog).mockResolvedValue(CATALOG)
    const { getSavedLists } = await real()
    const rows = [row(), row({ id: LIST_B, name: 'Seen', seen_snapshot: snap(SAUCE, SAUCE_TWO) })]
    const f = fakeService({ answer: (q: FakeQuery): Answer => (q.op === 'select' ? { data: rows } : { data: null }) })

    const lists = await getSavedLists(f.client as never, 'user-1', { habits: true })
    expect(lists.map((l) => [l.name, l.newSinceSeen])).toEqual([
      ['Pantry', 1],
      ['Seen', 0],
    ])
    const writes = f.queries.filter((q) => q.op === 'update')
    expect(writes).toHaveLength(1)
    expect(writes[0]!.filters).toEqual([
      ['eq', 'id', LIST_A],
      ['eq', 'profile_id', 'user-1'],
    ])
    expect((writes[0]!.values as { seen_snapshot: unknown }).seen_snapshot).toEqual(snap(SAUCE, SAUCE_TWO))

    const off = fakeService({ answer: (q: FakeQuery): Answer => (q.op === 'select' ? { data: rows } : { data: null }) })
    await getSavedLists(off.client as never, 'user-1')
    expect(off.queries.some((q) => q.op === 'update')).toBe(false)
  })
})

describe('Remind Me', () => {
  it('needs a repeat day', () => {
    expect(updateListSchema.safeParse({ remind: true }).success).toBe(true)
    expect(updateListSchema.safeParse({ remind: true, repeatDay: 3 }).success).toBe(true)
    expect(updateListSchema.safeParse({ remind: true, repeatDay: null }).success).toBe(false)
    expect(updateListSchema.safeParse({ remind: 'yes' }).success).toBe(false)
  })

  it('is cleared with the day, and saved when asked', async () => {
    const { updateSavedList } = await real()
    const f = fakeService({ answer: () => ({ data: { id: LIST_A, name: 'Pantry', items: ITEMS } }) })
    await updateSavedList(f.client as never, 'user-1', LIST_A, { repeatDay: null })
    await updateSavedList(f.client as never, 'user-1', LIST_A, { repeatDay: 2, remind: true })
    const [cleared, set] = f.queries.map((q) => q.values as Record<string, unknown>)
    expect(cleared).toMatchObject({ repeat_day: null, repeat_label: null, remind: false })
    expect(set).toMatchObject({ repeat_day: 2, repeat_label: 'weekly', remind: true })
  })

  it('copy: the switch label is Title Case and the hint names the day', () => {
    expect(LISTS_COPY.remindLabel).toBe('Remind Me')
    expect(LISTS_COPY.newSinceTitle).toBe('New Since You Last Looked')
    expect(LISTS_COPY.remindHint(4)).toBe('An email on Thursday morning to shop this list again.')
    expect(LISTS_COPY.newSinceItem('Pantry', 1)).toBe('Pantry: 1 new option')
  })
})

describe('PATCH /api/marketplace/lists/[id] with Remind Me', () => {
  const params = { params: Promise.resolve({ id: LIST_A }) }
  const req = (body: unknown) =>
    new Request('http://localhost/api/x', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  function signedIn(prefs: Answer = { data: null }) {
    const f = fakeService({ answer: (q) => (q.table === 'notification_prefs' ? prefs : undefined) })
    const auth = { getUser: async () => ({ data: { user: { id: 'user-1' } } }) }
    vi.mocked(createClient).mockResolvedValue({ ...f.client, auth } as never)
    return f
  }

  beforeEach(() => {
    vi.stubEnv('FEATURE_MARKETPLACE_OPEN', 'true')
    vi.mocked(server.updateSavedList).mockReset()
    vi.mocked(server.updateSavedList).mockResolvedValue({ id: LIST_A, name: 'Pantry', itemCount: 1 })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  const route = () => import('@/app/api/marketplace/lists/[id]/route')

  it('400s with the habits flag off', async () => {
    vi.stubEnv('FEATURE_HABITS', '')
    signedIn()
    const res = await (await route()).PATCH(req({ repeatDay: 2, remind: true }), params)
    expect(res.status).toBe(400)
    expect(server.updateSavedList).not.toHaveBeenCalled()
  })

  it('turns on Reorder Reminders with the time zone, and leaves the zone out of the list', async () => {
    vi.stubEnv('FEATURE_HABITS', 'true')
    const f = signedIn()
    const res = await (await route()).PATCH(req({ repeatDay: 2, remind: true, timezone: 'America/Chicago' }), params)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ data: { list: { id: LIST_A, name: 'Pantry', itemCount: 1 } } })
    expect(vi.mocked(server.updateSavedList).mock.calls[0]![3]).toEqual({ repeatDay: 2, remind: true })
    const up = f.queries.find((q) => q.table === 'notification_prefs')
    expect(up?.op).toBe('upsert')
    expect(up?.rows).toMatchObject({ user_id: 'user-1', reorder: true, timezone: 'America/Chicago' })
  })

  it('says so when the email switch did not save, and writes nothing on Remind Me off', async () => {
    vi.stubEnv('FEATURE_HABITS', 'true')
    signedIn({ error: { code: 'XX' } })
    const res = await (await route()).PATCH(req({ repeatDay: 2, remind: true }), params)
    expect((await res.json()).data.remindEmail).toBe(false)

    const f = signedIn()
    await (await route()).PATCH(req({ repeatDay: 2, remind: false }), params)
    expect(f.queries.some((q) => q.table === 'notification_prefs')).toBe(false)
  })
})
