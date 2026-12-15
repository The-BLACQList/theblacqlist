// Ticket 363: Pick Up Where You Left Off.
//   * last viewed: newest published business not saved and not their own
//   * a Shop list with lines, not shopped in 7 days
//   * a seller's draft product, first
//   * a failed read drops its row; three rows at most
//   * the browser's Add Your Business draft counts only with a name in it

import { describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))

import { loadResume } from '@/lib/account/resume'
import { hasBusinessDraft } from '@/components/account/ResumeCard'

const USER = 'u1'
const NOW = new Date('2026-12-17T13:00:00Z')
const days = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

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
    shopping_lists: {
      data: [
        { name: 'Fresh', items: [{}, {}], last_shopped_at: days(2) },
        { name: 'Empty', items: [], last_shopped_at: null },
        { name: 'Pantry', items: [{}, {}, {}], last_shopped_at: days(9) },
      ],
    },
    marketplace_products: { data: [{ id: 'p1', name: 'Shea Butter' }] },
    ...over,
  }
  return fakeService({ answer: (q: FakeQuery) => tables[q.table] })
}

const opts = { shop: true, sell: true, ownedListingIds: ['l-mine'], now: NOW }

describe('loadResume', () => {
  it('gives the draft product, the stale list and the last viewed business, in that order', async () => {
    const items = await loadResume(client().client as never, USER, opts)
    expect(items).toEqual([
      expect.objectContaining({ key: 'draft_product', label: 'Finish Shea Butter', href: '/dashboard/products/p1/edit' }),
      expect.objectContaining({ key: 'list', label: 'Shop Your List: Pantry', detail: '3 lines waiting.' }),
      expect.objectContaining({ key: 'viewed', label: 'Back to Sweet Bakery' }),
    ])
  })

  it('reads products only for sellers with pages, and lists only with the Shop open', async () => {
    const f = client()
    const items = await loadResume(f.client as never, USER, { ...opts, shop: false, sell: false })
    expect(items.map((i) => i.key)).toEqual(['viewed'])
    expect(f.queries.some((q) => q.table === 'marketplace_products' || q.table === 'shopping_lists')).toBe(false)
  })

  it('drops a row whose read fails', async () => {
    const items = await loadResume(client({ shopping_lists: { error: { code: 'XX' } } }).client as never, USER, opts)
    expect(items.map((i) => i.key)).toEqual(['draft_product', 'viewed'])
  })

  it('shows nothing when there is nothing to pick up', async () => {
    const empty = client({
      analytics_events: { data: [] },
      shopping_lists: { data: [] },
      marketplace_products: { data: [] },
    })
    expect(await loadResume(empty.client as never, USER, opts)).toEqual([])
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
