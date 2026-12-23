import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { loadDiscoverRows } from '@/lib/discover/rowsData'
import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

// Ticket 442: the reads behind the rows. Each fails quiet to nothing.

const NOW = new Date('2026-12-22T15:00:00Z')
const city = { id: 'atl', name: 'Atlanta', slug: 'atlanta' }
const categories = [
  { id: 'food', slug: 'food-dining', parent_id: null },
  { id: 'cafes', slug: 'cafes-coffee', parent_id: 'food' },
  { id: 'photo', slug: 'photography-videography', parent_id: null },
  { id: 'weddings', slug: 'wedding-photography', parent_id: 'photo' },
]
const cafes = Array.from({ length: 9 }, (_, i) => ({ id: `cafe-${i}`, category_id: 'cafes', published_at: '2026-01-01T00:00:00Z' }))
const shooters = Array.from({ length: 9 }, (_, i) => ({ id: `photo-${i}`, category_id: 'weddings', published_at: '2026-12-20T00:00:00Z' }))

function client(over: (q: FakeQuery) => Answer | undefined = () => undefined) {
  return fakeService({
    answer: (q) => {
      const o = over(q)
      if (o) return o
      if (q.table === 'categories') return { data: categories }
      if (q.table === 'listings') return { data: q.filters.some((f) => f[1] === 'city_id') ? [...cafes, ...shooters] : [] }
      if (q.table === 'saves')
        return q.cols === 'listing_id'
          ? { data: [{ listing_id: 'cafe-0' }] }
          : { data: [{ listings: { id: 'cafe-0', name: 'Cafe Zero', category_id: 'cafes' } }] }
      return { data: [] }
    },
  })
}
const load = (c: ReturnType<typeof client>, person: Parameters<typeof loadDiscoverRows>[1]) =>
  loadDiscoverRows(c.client as never, person, NOW)
const member = { userId: 'u1', interests: ['food-dining', 'not-a-thing'], city }

describe('loadDiscoverRows', () => {
  it('reads only published places that are not on hold, and no jobs, events or creators', async () => {
    const c = client()
    await load(c, member)
    const reads = c.queries.filter((q) => q.table === 'listings')
    expect(reads).toHaveLength(2)
    for (const q of reads) {
      expect(q.filters).toContainEqual(['eq', 'status', 'published'])
      expect(q.filters).toContainEqual(['eq', 'discover_hold', false])
      expect(q.filters).toContainEqual(['is', 'deleted_at', null])
      expect(q.filters).toContainEqual(['not', 'entity_type', '(job,event,creator)'])
    }
  })

  it('never reads a plan, Featured or Sponsored column', async () => {
    const c = client()
    await load(c, member)
    expect(c.queries.map((q) => `${q.table} ${q.cols}`).join('\n')).not.toMatch(/plan|featured|sponsor|save_count|rating/i)
  })

  it('leaves out businesses filed under a Creators category, as the tab does', async () => {
    const rows = await load(client(), { userId: null, city })
    expect(rows.map((r) => r.kind)).toEqual(['city'])
    expect(rows[0]?.places.every((p) => p.listingId.startsWith('cafe'))).toBe(true)
  })

  it('reads online places apart from the city, in the categories they like', async () => {
    const c = client()
    await load(c, member)
    const online = c.queries.find((q) => q.table === 'listings' && !q.filters.some((f) => f[1] === 'city_id'))
    expect(online?.filters).toContainEqual(['in', 'location_type', ['virtual', 'national', 'hybrid']])
    expect(online?.filters).toContainEqual(['in', 'category_id', ['food', 'cafes']])
  })

  it('reads nothing about a person for a visitor', async () => {
    const c = client()
    await load(c, { userId: null, city })
    expect(c.queries.map((q) => q.table).sort()).toEqual(['categories', 'listings'])
  })

  it('reads nothing at all for a visitor with no city', async () => {
    const c = client()
    expect(await load(c, { userId: null, city: null })).toEqual([])
    expect(c.queries).toEqual([])
  })

  it('gives a member For You, never the place they saved', async () => {
    const rows = await load(client(), member)
    expect(rows[0]?.kind).toBe('forYou')
    expect(rows.flatMap((r) => r.places.map((p) => p.listingId))).not.toContain('cafe-0')
  })

  it.each(['listings', 'saves', 'categories'])('never throws when %s fails, by error or by crash', async (table) => {
    const failed = client((q) => (q.table === table ? { error: { message: 'down' } } : undefined))
    await expect(load(failed, member)).resolves.toBeInstanceOf(Array)
    const crashed = client((q) => {
      if (q.table === table) throw new Error('down')
      return undefined
    })
    await expect(load(crashed, member)).resolves.toBeInstanceOf(Array)
  })

  it('still gives the city row when the saves read fails', async () => {
    const c = client((q) => (q.table === 'saves' ? { error: { message: 'down' } } : undefined))
    expect((await load(c, { userId: 'u1', city })).map((r) => r.kind)).toEqual(['city'])
  })
})
