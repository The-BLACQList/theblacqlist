// Ticket 362: Recommended for You uses onboarding interests and the home city.
// Ticket 473: the home city is read on its own, so it leads whatever is most saved.

import { describe, expect, it } from 'vitest'

import { homeCityFirst, joinHomeCity, recommendCategoryIds, type CategoryRow } from '@/lib/account/recommend'

const cats: CategoryRow[] = [
  { id: 'food', slug: 'food-dining', parent_id: null },
  { id: 'bakery', slug: 'bakeries', parent_id: 'food' },
  { id: 'cafe', slug: 'cafes', parent_id: 'food' },
  { id: 'beauty', slug: 'beauty-grooming', parent_id: null },
  { id: 'barber', slug: 'barbers', parent_id: 'beauty' },
]

describe('recommendCategoryIds', () => {
  it('adds each picked interest and the categories under it to the saved ones', () => {
    expect(recommendCategoryIds(['barber'], ['food-dining'], cats).sort()).toEqual(['bakery', 'barber', 'cafe', 'food'])
  })

  it('is the saved categories alone with no interests, and ignores unknown slugs', () => {
    expect(recommendCategoryIds(['barber'], [], cats)).toEqual(['barber'])
    expect(recommendCategoryIds([], ['not-a-category'], cats)).toEqual([])
  })
})

describe('homeCityFirst', () => {
  const rows = [
    { id: 'a', city_id: 'atl' },
    { id: 'b', city_id: 'chi' },
    { id: 'c', city_id: 'atl' },
    { id: 'd', city_id: null },
  ]

  it('puts the home city first and keeps each group in order', () => {
    expect(homeCityFirst(rows, 'chi', 12).map((r) => r.id)).toEqual(['b', 'a', 'c', 'd'])
    expect(homeCityFirst(rows, 'atl', 3).map((r) => r.id)).toEqual(['a', 'c', 'b'])
  })

  it('keeps the order with no home city', () => {
    expect(homeCityFirst(rows, null, 2).map((r) => r.id)).toEqual(['a', 'b'])
  })
})

describe('joinHomeCity', () => {
  const home = [
    { id: 'a1', city_id: 'atl' },
    { id: 'a2', city_id: 'atl' },
  ]
  const everywhere = [
    { id: 'd1', city_id: 'dc' },
    { id: 'a1', city_id: 'atl' },
    { id: 'd2', city_id: 'dc' },
  ]

  it('leads with the home city, lists each place once, and stops at the limit', () => {
    expect(joinHomeCity(home, everywhere, 'atl', 12).map((r) => r.id)).toEqual(['a1', 'a2', 'd1', 'd2'])
    expect(joinHomeCity(home, everywhere, 'atl', 3).map((r) => r.id)).toEqual(['a1', 'a2', 'd1'])
  })

  it('is the nationwide order with no home city', () => {
    expect(joinHomeCity([], everywhere, null, 12).map((r) => r.id)).toEqual(['d1', 'a1', 'd2'])
  })
})
