// =============================================================================
// Ticket 385 (My Account round 2): Picked for You This Week, the pure part.
//   * fixed for a member within a week, different next week
//   * reasons strongest first, at most 3 personal, generic ones still show
//   * never a saved place, never one place twice
//   * a new member with nothing saved still gets 5
// =============================================================================

import { describe, expect, it } from 'vitest'

import { composePicks, PICKS, reasonText, weekOrder, type PickPlace, type PicksInput } from '@/lib/account/picks'

const placeOf = (id: string, categoryId: string | null = null): PickPlace => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/b/${id}`,
  imageSrc: null,
  categoryId,
  categoryName: categoryId,
  cityName: 'Atlanta',
})
const many = (prefix: string, n: number, categoryId: string | null = null) =>
  Array.from({ length: n }, (_, i) => placeOf(`${prefix}${i}`, categoryId))

const base = (over: Partial<PicksInput> = {}): PicksInput => ({
  userId: 'u1',
  isoWeek: '2026-W51',
  city: { id: 'atl', name: 'Atlanta' },
  savedIds: new Set(),
  saved: [],
  viewed: [],
  interests: [],
  byCategory: [],
  fresh: many('new', 6),
  popular: many('pop', 12),
  featured: many('feat', 6),
  ...over,
})

const all = (r: ReturnType<typeof composePicks>) => [r.cover, ...r.more].filter((p) => p !== null)

describe('reason words', () => {
  it('reads in Title Case, and falls back to The BLACQList without a city', () => {
    expect(reasonText('saved', 'Shea Studio')).toBe('Because You Saved Shea Studio')
    expect(reasonText('viewed', 'The Hive Beauty Supply')).toBe('Because You Looked at The Hive Beauty Supply')
    expect(reasonText('interest', 'Beauty & Grooming')).toBe('You Like Beauty & Grooming')
    expect(reasonText('new', 'Atlanta')).toBe('New in Atlanta')
    expect(reasonText('popular', 'Atlanta')).toBe('Popular in Atlanta')
    expect(reasonText('new', null)).toBe('New on The BLACQList')
    expect(reasonText('popular', null)).toBe('Popular on The BLACQList')
    expect(reasonText('featured', null)).toBe('Featured This Week')
  })
})

describe('a new member', () => {
  it('gets five picks from the generic reasons, a few of each', () => {
    const picks = all(composePicks(base()))
    expect(picks).toHaveLength(PICKS)
    const kinds = picks.map((p) => p.reasonKind)
    expect(kinds).toEqual(['new', 'new', 'popular', 'popular', 'featured'])
    expect(picks[0]!.reason).toBe('New in Atlanta')
  })

  it('still gets five when only one generic source has places', () => {
    const picks = all(composePicks(base({ fresh: [], featured: [] })))
    expect(picks).toHaveLength(PICKS)
    expect(new Set(picks.map((p) => p.reasonKind))).toEqual(new Set(['popular']))
  })

  it('without a home city, the picks say The BLACQList', () => {
    const picks = all(composePicks(base({ city: null, fresh: [] })))
    expect(picks[0]!.reason).toBe('Popular on The BLACQList')
  })

  it('gets nothing, not an error, when there is nothing to pick', () => {
    expect(composePicks(base({ fresh: [], popular: [], featured: [] }))).toEqual({ cover: null, more: [] })
  })
})

describe('an active member', () => {
  const active = base({
    savedIds: new Set(['shea']),
    saved: [{ listingId: 'shea', name: 'Shea Studio', categoryId: 'skin' }],
    viewed: [{ listingId: 'hive', name: 'The Hive Beauty Supply', categoryId: 'beauty' }],
    interests: [{ label: 'Food & Dining', categoryIds: new Set(['food']) }],
    byCategory: [placeOf('shea', 'skin'), ...many('skin', 4, 'skin'), ...many('beauty', 4, 'beauty'), ...many('food', 4, 'food')],
  })

  it('leads with personal reasons, strongest first, and keeps room for the generic ones', () => {
    const r = composePicks(active)
    expect(r.cover!.reason).toBe('Because You Saved Shea Studio')
    const kinds = all(r).map((p) => p.reasonKind)
    expect(kinds.slice(0, 3)).toEqual(['saved', 'saved', 'viewed'])
    expect(kinds.slice(3)).toEqual(['new', 'new'])
  })

  it('never picks a saved place or one place twice', () => {
    const r = composePicks({ ...active, fresh: [placeOf('shea'), placeOf('skin0'), ...many('new', 3)] })
    const ids = all(r).map((p) => p.listingId)
    expect(ids).not.toContain('shea')
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('tops up with personal picks when the generic ones run out', () => {
    const r = composePicks({ ...active, fresh: [], popular: [], featured: [] })
    expect(all(r)).toHaveLength(PICKS)
    expect(all(r).every((p) => ['saved', 'viewed', 'interest'].includes(p.reasonKind))).toBe(true)
  })

  it('names the interest when there are no saves or views', () => {
    const r = composePicks({ ...active, savedIds: new Set(), saved: [], viewed: [] })
    expect(r.cover!.reason).toBe('You Like Food & Dining')
  })
})

describe('the week', () => {
  it('gives the same picks all week and new ones the next', () => {
    const input = base({ fresh: many('new', 20), popular: many('pop', 12), featured: many('feat', 20) })
    const ids = (over: Partial<PicksInput>) => all(composePicks({ ...input, ...over })).map((p) => p.listingId)
    expect(ids({})).toEqual(ids({}))
    // Read order does not move them.
    expect(ids({ fresh: [...input.fresh].reverse() })).toEqual(ids({}))
    expect(ids({ isoWeek: '2026-W52' })).not.toEqual(ids({}))
    expect(ids({ userId: 'u2' })).not.toEqual(ids({}))
  })

  it('weekOrder is a stable shuffle that keeps every item', () => {
    const items = many('x', 9)
    const a = weekOrder(items, 's')
    expect(weekOrder([...items].reverse(), 's')).toEqual(a)
    expect([...a].sort((p, q) => p.listingId.localeCompare(q.listingId))).toEqual(items)
  })
})
