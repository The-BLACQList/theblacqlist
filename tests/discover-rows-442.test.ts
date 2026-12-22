import { describe, expect, it } from 'vitest'

import { composeRows, isNewPlace, ROW_MAX, type RowCandidate, type RowsInput } from '@/lib/discover/rows'

// Ticket 442: which rows a person gets, and why each place is in them.

const NOW = new Date('2026-12-22T15:00:00Z')
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

const categories = [
  { id: 'food', slug: 'food-dining', parent_id: null },
  { id: 'cafes', slug: 'cafes-coffee', parent_id: 'food' },
  { id: 'bakeries', slug: 'bakeries', parent_id: 'food' },
  { id: 'beauty', slug: 'beauty-grooming', parent_id: null },
  { id: 'salons', slug: 'hair-salons', parent_id: 'beauty' },
  { id: 'books', slug: 'books-publishing', parent_id: null },
  { id: 'stores', slug: 'bookstores', parent_id: 'books' },
  { id: 'presses', slug: 'presses', parent_id: 'books' },
  { id: 'law', slug: 'legal-financial', parent_id: null },
]
const FOOD = { label: 'Food & Dining', categoryIds: new Set(['food', 'cafes', 'bakeries']) }
const BEAUTY = { label: 'Beauty & Grooming', categoryIds: new Set(['beauty', 'salons']) }
const BOOKS = { label: 'Books & Publishing', categoryIds: new Set(['books', 'stores', 'presses']) }

/** n places in one category: "cafes-1", "cafes-2"… published a year ago unless told. */
const some = (categoryId: string, n: number, at: string = daysAgo(365), prefix = categoryId): RowCandidate[] =>
  Array.from({ length: n }, (_, i) => ({ listingId: `${prefix}-${i + 1}`, categoryId, publishedAt: at }))

const keeps = { listingId: 'saved-keeps', name: 'For Keeps Books', categoryId: 'stores' }

function input(over: Partial<RowsInput> = {}): RowsInput {
  return {
    seed: 'member-1:2026-12-22',
    now: NOW,
    city: { name: 'Atlanta', slug: 'atlanta' },
    savedIds: new Set((over.saves ?? []).map((s) => s.listingId)),
    saves: [],
    interests: [],
    categories,
    inCity: [],
    online: [],
    ...over,
  }
}

/** A city with plenty of everything. */
const FULL = [
  ...some('cafes', 8),
  ...some('salons', 8),
  ...some('stores', 6),
  ...some('law', 8),
  ...some('law', 9, daysAgo(5), 'fresh'),
]
const kinds = (i: RowsInput) => composeRows(i).map((r) => r.kind)
const idsOf = (i: RowsInput) => composeRows(i).flatMap((r) => r.places.map((p) => p.listingId))
const row = (i: RowsInput, kind: string) => composeRows(i).find((r) => r.kind === kind)

describe('rule 1 and 2: which rows, in what order', () => {
  it('leads an active member with For You, then the place they saved, and New on desktop', () => {
    const rows = composeRows(input({ interests: [FOOD, BEAUTY], saves: [keeps], inCity: FULL }))
    expect(rows.map((r) => [r.kind, r.desktopOnly])).toEqual([
      ['forYou', false],
      ['moreLike', false],
      ['new', true],
    ])
    expect(rows.map((r) => r.heading)).toEqual(['For You', 'More Like For Keeps Books', 'New in Atlanta'])
  })

  it('gives someone with one interest and no saves For You, then what is new', () => {
    const rows = composeRows(input({ interests: [FOOD], inCity: FULL }))
    expect(rows.map((r) => [r.kind, r.desktopOnly])).toEqual([
      ['forYou', false],
      ['new', false],
    ])
  })

  it('falls back to their city when nothing much is new', () => {
    expect(kinds(input({ interests: [FOOD], inCity: [...some('cafes', 8), ...some('law', 8)] }))).toEqual(['forYou', 'city'])
  })

  it('gives someone with only a city two rows, both about the city, at every size', () => {
    const rows = composeRows(input({ inCity: FULL }))
    expect(rows.map((r) => [r.kind, r.heading, r.desktopOnly])).toEqual([
      ['city', 'In Atlanta', false],
      ['new', 'New in Atlanta', false],
    ])
  })

  it('never shows For You with no interests and no saves', () => {
    expect(kinds(input({ inCity: FULL }))).not.toContain('forYou')
  })

  it('shows For You from a save alone', () => {
    expect(kinds(input({ saves: [keeps], inCity: FULL }))[0]).toBe('forYou')
  })

  it('shows nothing to someone we know nothing about', () => {
    expect(composeRows(input({ city: null, online: some('cafes', 9) }))).toEqual([])
  })

  it('skips to an older save when the newest has too few like it', () => {
    const lonely = { listingId: 'saved-law', name: 'One Law', categoryId: 'law' }
    const rows = composeRows(input({ saves: [lonely, keeps], inCity: [...some('law', 1), ...some('stores', 9)] }))
    expect(rows.map((r) => r.heading)).toContain('More Like For Keeps Books')
  })
})

describe('rule 3: enough places', () => {
  it('leaves out a row of two and keeps a row of three', () => {
    expect(kinds(input({ inCity: some('cafes', 2) }))).toEqual([])
    expect(kinds(input({ inCity: some('cafes', 3) }))).toEqual(['city'])
    expect(kinds(input({ inCity: [...some('cafes', 6), ...some('law', 2, daysAgo(1))] }))).toEqual(['city'])
  })

  it('widens For You to online places, which say so', () => {
    const you = row(input({ interests: [BOOKS], inCity: [...some('stores', 1), ...some('law', 9)], online: some('stores', 9, daysAgo(365), 'net') }), 'forYou')
    expect(you?.places).toHaveLength(ROW_MAX)
    expect(you?.places.map((p) => p.reason?.text)).toEqual([
      'You Like Books & Publishing',
      'Available Online',
      'Available Online',
      'Available Online',
    ])
  })

  it('does not widen a row that already has three', () => {
    const you = row(input({ interests: [BOOKS], inCity: some('stores', 3), online: some('stores', 9, daysAgo(365), 'net') }), 'forYou')
    expect(you?.places.map((p) => p.reason?.kind)).toEqual(['interest', 'interest', 'interest'])
  })

  it('leaves For You out when even online is short, and only fits what they like', () => {
    expect(kinds(input({ interests: [BOOKS], inCity: some('law', 9), online: [...some('stores', 2), ...some('cafes', 9)] }))).toEqual(['city'])
  })

  it('never makes a For You of new places alone', () => {
    expect(kinds(input({ interests: [BOOKS], inCity: some('law', 9, daysAgo(2)) }))).toEqual(['new', 'city'])
  })

  it('gives the lead row its places back when the row under it took them all', () => {
    // Four bookstores: More Like alone would leave For You with none.
    expect(kinds(input({ interests: [BOOKS], saves: [keeps], inCity: [...some('stores', 4), ...some('law', 9)] }))).toEqual(['forYou', 'city'])
  })
})

describe('rule 4: no repeats', () => {
  const busy = input({
    interests: [FOOD, BEAUTY, BOOKS],
    saves: [keeps],
    inCity: [...FULL, ...some('stores', 5, daysAgo(3), 'new-store'), ...some('cafes', 5, daysAgo(3), 'new-cafe')],
    online: [...some('stores', 5), ...some('cafes', 5, daysAgo(365), 'net')],
  })

  it('shows a place once across the rows, on any day', () => {
    for (let d = 0; d < 40; d++) {
      const ids = idsOf({ ...busy, seed: `member-1:${d}` })
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('never shows a place they saved, in any row', () => {
    const savedIds = new Set([keeps.listingId, 'cafes-1', 'cafes-2', 'fresh-1', 'stores-1', 'law-1'])
    for (let d = 0; d < 40; d++) {
      expect(idsOf({ ...busy, savedIds, seed: `m:${d}` }).filter((id) => savedIds.has(id))).toEqual([])
      expect(idsOf(input({ savedIds, inCity: FULL, seed: `v:${d}` })).filter((id) => savedIds.has(id))).toEqual([])
    }
  })
})

describe('rule 5: new', () => {
  it('means published in the last 30 days', () => {
    expect(isNewPlace(daysAgo(30), NOW)).toBe(true)
    expect(isNewPlace(daysAgo(30.1), NOW)).toBe(false)
    expect(isNewPlace(null, NOW)).toBe(false)
    expect(isNewPlace(daysAgo(-1), NOW)).toBe(false)
  })

  it('puts the newest first', () => {
    const inCity = [...some('law', 6), ...['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ listingId: id, categoryId: 'law', publishedAt: daysAgo(9 - i) }))]
    expect(row(input({ inCity }), 'new')?.places.map((p) => p.listingId)).toEqual(['e', 'd', 'c', 'b'])
  })
})

describe('rule 6: reasons', () => {
  it('says why on every For You card, and only there', () => {
    const rows = composeRows(input({ interests: [FOOD, BEAUTY], saves: [keeps], inCity: FULL }))
    const [you, ...others] = rows
    expect(you?.places.map((p) => p.reason?.text).sort()).toEqual([
      'Just Added',
      'You Like Beauty & Grooming',
      'You Like Food & Dining',
      'You Like Food & Dining',
    ])
    expect(others.flatMap((r) => r.places).every((p) => p.reason === null)).toBe(true)
  })

  it('names the saved place when that is why', () => {
    const cafe = { listingId: 'saved-cafe', name: 'Black Coffee ATL', categoryId: 'cafes' }
    const you = row(input({ interests: [BEAUTY], saves: [keeps, cafe], inCity: FULL }), 'forYou')
    // The bookstores have their own row, so the older save speaks here.
    expect(you?.places.map((p) => p.reason?.text)).toContain('Because You Saved Black Coffee ATL')
  })

  it('takes turns, with no more than half from one reason while others have places', () => {
    for (let d = 0; d < 40; d++) {
      const you = row(input({ interests: [FOOD], inCity: FULL, seed: `m:${d}` }), 'forYou')
      expect(you?.places.map((p) => p.reason?.kind)).toEqual(['interest', 'new', 'interest', 'new'])
    }
  })

  it('lets one reason fill the row when it is all there is', () => {
    expect(row(input({ interests: [FOOD], inCity: some('cafes', 9) }), 'forYou')?.places).toHaveLength(ROW_MAX)
  })

  it('gives every interest a day when there are more than fit', () => {
    const many = ['cafes', 'bakeries', 'salons', 'stores', 'presses', 'law'].map((id) => ({ label: id, categoryIds: new Set([id]) }))
    const inCity = many.flatMap((m) => some(m.label, 4))
    const seen = new Set<string>()
    for (let d = 0; d < 60; d++)
      for (const p of row(input({ interests: many, inCity, seed: `m:${d}` }), 'forYou')?.places ?? []) seen.add(p.reason!.text)
    expect(seen.size).toBe(many.length)
  })
})

describe('rule 7: city words', () => {
  it('names the city, and never says near you', () => {
    const rows = composeRows(input({ city: { name: 'Washington, DC', slug: 'washington-dc' }, interests: [FOOD], inCity: FULL }))
    expect(rows[1]).toMatchObject({ heading: 'New in Washington, DC', seeAllHref: '/discover/washington-dc?sort=newest' })
    expect(JSON.stringify(rows)).not.toMatch(/near you|\bmi\b|miles/i)
  })
})

describe('rule 8: not for sale', () => {
  it('gives the same rows whatever a place pays for', () => {
    const paid = FULL.map((p, i) => ({ ...p, is_featured: i % 2 === 0, is_sponsored: i % 3 === 0, plan: i % 2 ? 'free' : 'premium' }))
    const who = { interests: [FOOD, BEAUTY], saves: [keeps] }
    expect(composeRows(input({ ...who, inCity: paid }))).toEqual(composeRows(input({ ...who, inCity: FULL })))
    expect(composeRows(input({ inCity: paid }))).toEqual(composeRows(input({ inCity: FULL })))
  })
})

describe('rule 9: nothing moves', () => {
  const who = { interests: [FOOD, BEAUTY], saves: [keeps] }
  it('gives the same person the same rows all day, whatever order the places arrive in', () => {
    expect(composeRows(input({ ...who, inCity: [...FULL].reverse(), now: new Date(NOW.getTime() + 3_600_000) }))).toEqual(
      composeRows(input({ ...who, inCity: FULL }))
    )
  })

  it('brings something else on another day', () => {
    const days = new Set(Array.from({ length: 10 }, (_, d) => JSON.stringify(composeRows(input({ ...who, inCity: FULL, seed: `m:${d}` })))))
    expect(days.size).toBeGreaterThan(1)
  })
})

describe('More Like', () => {
  const like = (inCity: RowCandidate[], online: RowCandidate[] = []) =>
    composeRows(input({ interests: [FOOD], saves: [keeps], inCity: [...some('cafes', 9), ...inCity], online })).find((r) => r.kind === 'moreLike')

  it('takes the same category first, their city first in it, then the group above', () => {
    const r = like([...some('stores', 1), ...some('presses', 9)], some('stores', 1, daysAgo(365), 'net'))
    expect(r?.places.slice(0, 2).map((p) => p.listingId)).toEqual(['stores-1', 'net-1'])
    expect(r?.places.slice(2).every((p) => p.listingId.startsWith('presses'))).toBe(true)
  })

  it('opens the category from See All, or its group when the row had to reach for it', () => {
    expect(like(some('stores', 5))?.seeAllHref).toBe('/discover?category=bookstores')
    expect(like([...some('stores', 1), ...some('presses', 5)])?.seeAllHref).toBe('/discover?category=books-publishing')
  })
})

describe('no city yet', () => {
  it('still gives a member online places they would like, and names no city', () => {
    const rows = composeRows(input({ city: null, interests: [FOOD], online: some('cafes', 9) }))
    expect(rows.map((r) => r.kind)).toEqual(['forYou'])
    expect(rows[0]?.places.every((p) => p.reason?.kind === 'online')).toBe(true)
  })
})
