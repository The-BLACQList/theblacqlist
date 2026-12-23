// =============================================================================
// Ticket 385: the reads behind Picked for You This Week.
//   * saved and viewed places become the reasons; a saved place is never picked
//   * the home city has its own read, so it wins over more-saved places elsewhere (473)
//   * every read failing gives no picks, never an error on the account page
// The picking itself is tests/account-picks-385.test.ts.
// =============================================================================

import { describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/listings/happeningNowFeed', () => ({ loadHappeningNowFeed: async () => [] }))
vi.mock('@/lib/account/memberReads', () => ({
  memberHome: async () => ({ hasPlace: true, city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' } }),
  memberTimezone: async () => 'America/New_York',
  memberSavedIds: async () => ['shea'],
}))

import { loadPicks } from '@/lib/account/picksData'

const NOW = new Date('2026-12-16T15:00:00Z')

const row = (id: string, categoryId: string) => ({
  id,
  name: `Place ${id}`,
  slug: id,
  entity_type: 'business',
  cover_image_path: null,
  category_id: categoryId,
  city_id: 'atl',
  categories: { name: categoryId },
  cities: { name: 'Atlanta', slug: 'atlanta', states: { code: 'GA' } },
})

const has = (q: FakeQuery, kind: string, col: string) => q.filters.some((f) => f[0] === kind && f[1] === col)

function world(fail = false) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (fail) return { error: { code: 'XX' } }
      if (q.table === 'saves') return { data: [{ listings: { id: 'shea', name: 'Shea Studio', category_id: 'skin' } }] }
      if (q.table === 'analytics_events') return { data: [{ entity_id: 'hive' }, { entity_id: 'shea' }] }
      if (q.table === 'listings' && q.cols?.includes('owner_user_id'))
        return { data: [{ id: 'hive', name: 'The Hive Beauty Supply', category_id: 'beauty', owner_user_id: null }] }
      if (q.table === 'listings' && q.cols?.includes('published_at')) return { data: [] }
      if (q.table === 'listings' && has(q, 'in', 'category_id'))
        return { data: [row('shea', 'skin'), row('glow', 'skin'), row('nails', 'beauty')] }
      if (q.table === 'listings') return { data: [row('pop1', 'food'), row('pop2', 'food'), row('shea', 'skin')] }
      return { data: [] }
    },
  })
}

describe('loadPicks', () => {
  it('turns saves and views into reasons and never picks a saved place', async () => {
    const r = await loadPicks(world().client as never, 'u1', { interests: [], now: NOW })
    const picks = [r.cover, ...r.more]
    expect(r.cover?.reason).toBe('Because You Saved Shea Studio')
    expect(r.cover?.listingId).toBe('glow')
    expect(picks.map((p) => p?.reason)).toContain('Because You Looked at The Hive Beauty Supply')
    expect(picks.map((p) => p?.listingId)).not.toContain('shea')
    expect(picks.some((p) => p?.reason === 'Popular in Atlanta')).toBe(true)
  })

  it('picks at home when the most saved places nationwide are all elsewhere', async () => {
    const dc = (id: string) => ({ ...row(id, 'skin'), city_id: 'dc', cities: { name: 'Washington', slug: 'dc', states: { code: 'DC' } } })
    const service = fakeService({
      answer: (q: FakeQuery): Answer | undefined => {
        if (q.table === 'saves') return { data: [{ listings: { id: 'shea', name: 'Shea Studio', category_id: 'skin' } }] }
        if (q.table !== 'listings' || q.cols?.includes('published_at')) return { data: [] }
        const home = has(q, 'eq', 'city_id')
        if (has(q, 'in', 'category_id')) {
          return { data: (home ? ['a1', 'a2'] : ['d1', 'd2', 'd3', 'd4']).map(home ? (id) => row(id, 'skin') : dc) }
        }
        return { data: home ? [row('a3', 'food'), row('a4', 'food')] : [dc('d5')] }
      },
    })
    const r = await loadPicks(service.client as never, 'u1', { interests: [], now: NOW })
    const picks = [r.cover, ...r.more]
    expect(picks.slice(0, 4).map((p) => p?.listingId).sort()).toEqual(['a1', 'a2', 'a3', 'a4'])
    expect(picks[4]).toMatchObject({ cityId: 'dc', cityName: 'Washington', stateCode: 'DC', away: true })
  })

  it('gives no picks, not an error, when every read fails', async () => {
    await expect(loadPicks(world(true).client as never, 'u1', { interests: ['food-dining'], now: NOW })).resolves.toEqual({
      cover: null,
      more: [],
    })
  })
})
