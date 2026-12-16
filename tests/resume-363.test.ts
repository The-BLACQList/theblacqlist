// Ticket 363, ported to main by 379: Pick Up Where You Left Off.
//   * last viewed: newest published business not saved and not their own
//   * a failed read drops its row
//   * no Shop reads on main
//   * the browser's Add Your Business draft counts only with a name in it

import { describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))

import { loadResume } from '@/lib/account/resume'
import { hasBusinessDraft } from '@/components/account/ResumeCard'

const USER = 'u1'
const NOW = new Date('2026-12-17T13:00:00Z')

function client(over: Partial<Record<string, Answer>> = {}) {
  const tables: Record<string, Answer> = {
    analytics_events: { data: [{ entity_id: 'l-saved' }, { entity_id: 'l-mine' }, { entity_id: 'l-new' }] },
    listings: {
      data: [
        { id: 'l-saved', name: 'Saved Spot', slug: 'saved-spot', entity_type: 'business', owner_user_id: null, cities: { slug: 'atlanta' } },
        { id: 'l-mine', name: 'My Shop', slug: 'my-shop', entity_type: 'business', owner_user_id: USER, cities: { slug: 'atlanta' } },
        { id: 'l-new', name: 'Sweet Bakery', slug: 'sweet-bakery', entity_type: 'business', owner_user_id: null, cities: { slug: 'atlanta' } },
      ],
    },
    saves: { data: [{ listing_id: 'l-saved' }] },
    ...over,
  }
  return fakeService({ answer: (q: FakeQuery) => tables[q.table] })
}

describe('loadResume', () => {
  it('gives the last viewed business not saved and not their own', async () => {
    const f = client()
    const items = await loadResume(f.client as never, USER, { now: NOW })
    expect(items).toEqual([expect.objectContaining({ key: 'viewed', label: 'Back to Sweet Bakery' })])
    expect(items[0]?.href).toContain('sweet-bakery')
  })

  it('reads no Shop tables on main', async () => {
    const f = client()
    await loadResume(f.client as never, USER, { now: NOW })
    expect(f.queries.some((q) => q.table === 'marketplace_products' || q.table === 'shopping_lists')).toBe(false)
  })

  it('drops the row when the read fails', async () => {
    const items = await loadResume(client({ analytics_events: { error: { code: 'XX' } } }).client as never, USER, { now: NOW })
    expect(items).toEqual([])
  })

  it('shows nothing when there is nothing to pick up', async () => {
    expect(await loadResume(client({ analytics_events: { data: [] } }).client as never, USER, { now: NOW })).toEqual([])
  })

  it('skips saved and owned views and returns nothing when only those remain', async () => {
    const only = client({ analytics_events: { data: [{ entity_id: 'l-saved' }, { entity_id: 'l-mine' }] } })
    expect(await loadResume(only.client as never, USER, { now: NOW })).toEqual([])
  })
})

describe('hasBusinessDraft', () => {
  it('counts a draft only with a name in it', () => {
    expect(hasBusinessDraft(JSON.stringify({ answers: { name: 'Sweet Bakery' } }))).toBe(true)
    expect(hasBusinessDraft(JSON.stringify({ answers: { name: '  ' } }))).toBe(false)
    expect(hasBusinessDraft('{not json')).toBe(false)
    expect(hasBusinessDraft(null)).toBe(false)
  })
})
