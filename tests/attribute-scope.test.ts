// =============================================================================
// lib/listings/attributeScope.ts: the Cuisine filter (ticket 316)
// =============================================================================
// [Decision - founder, 2026-12-03] Restaurants stays one category; a Cuisine
// filter narrows it, shown for Food & Dining (food-dining and its children)
// only. A restaurant can have several cuisines. The group itself is created by
// ticket 313's migration, so every rule here must also hold when it is absent.
// =============================================================================

import { describe, it, expect } from 'vitest'

import {
  GROUP_CATEGORY_SCOPE,
  attrsForCategory,
  discoverGroups,
  groupFitsCategory,
  isCategoryScopedGroup,
  leadCuisineGroup,
  listingGroups,
  topCategorySlug,
  type CategoryRef,
} from '@/lib/listings/attributeScope'
import {
  countsTowardPlan,
  splitAttributePicks,
  type AttributePick,
} from '@/lib/listings/creatorAttributes'
import { loadAttributeGroups } from '@/lib/listings/facets'
import { hiddenContent } from '@/lib/listings/hiddenContent'
import { checkAttributeCount } from '@/lib/stripe/planChecks'

const CATEGORIES: CategoryRef[] = [
  { id: 'food', slug: 'food-dining', parent_id: null },
  { id: 'rest', slug: 'restaurants', parent_id: 'food' },
  { id: 'groc', slug: 'grocery-stores', parent_id: 'food' },
  { id: 'beauty', slug: 'beauty-grooming', parent_id: null },
  { id: 'barber', slug: 'barber-shops', parent_id: 'beauty' },
]

const group = (slug: string, values: string[]) => ({
  id: `g-${slug}`,
  name: slug,
  slug,
  values: values.map((v) => ({ id: `v-${v}`, name: v, slug: v })),
})

const AMENITIES = group('amenities', ['wifi', 'parking'])
const PAYMENT = group('payment', ['snap-ebt'])
const CUISINE = group('cuisine', ['caribbean', 'west-african', 'bbq-smokehouse'])
const ALL = [AMENITIES, CUISINE, PAYMENT]

const pick = (id: string, groupSlug: string): AttributePick => ({ id, groupSlug })

describe('the scope map', () => {
  it('ties Cuisine to Food & Dining and nothing else', () => {
    expect(GROUP_CATEGORY_SCOPE).toEqual({ cuisine: ['food-dining'] })
    expect(isCategoryScopedGroup('cuisine')).toBe(true)
    expect(isCategoryScopedGroup('amenities')).toBe(false)
    expect(isCategoryScopedGroup('constructor')).toBe(false)
  })
})

describe('topCategorySlug', () => {
  it('returns a parent as itself and a child as its parent', () => {
    expect(topCategorySlug(CATEGORIES, { slug: 'food-dining' })).toBe('food-dining')
    expect(topCategorySlug(CATEGORIES, { slug: 'restaurants' })).toBe('food-dining')
    expect(topCategorySlug(CATEGORIES, { id: 'barber' })).toBe('beauty-grooming')
  })

  it('returns null for nothing, or for a category it cannot find', () => {
    expect(topCategorySlug(CATEGORIES, {})).toBeNull()
    expect(topCategorySlug(CATEGORIES, { id: null })).toBeNull()
    expect(topCategorySlug(CATEGORIES, { slug: 'nope' })).toBeNull()
    expect(topCategorySlug([], { id: 'rest' })).toBeNull()
  })
})

describe('groupFitsCategory', () => {
  it('lets unscoped groups fit everywhere, even with no category', () => {
    expect(groupFitsCategory('amenities', { topCategorySlug: null })).toBe(true)
    expect(groupFitsCategory('amenities', { topCategorySlug: 'beauty-grooming' })).toBe(true)
  })

  it('fits Cuisine to Food & Dining, or to the Restaurants type', () => {
    expect(groupFitsCategory('cuisine', { topCategorySlug: 'food-dining' })).toBe(true)
    expect(groupFitsCategory('cuisine', { topCategorySlug: null, type: 'restaurant' })).toBe(true)
    expect(groupFitsCategory('cuisine', { topCategorySlug: 'beauty-grooming' })).toBe(false)
    expect(groupFitsCategory('cuisine', { topCategorySlug: null })).toBe(false)
    expect(groupFitsCategory('cuisine', { topCategorySlug: null, type: 'business' })).toBe(false)
    expect(groupFitsCategory('cuisine', { topCategorySlug: null, type: 'creator' })).toBe(false)
  })
})

describe('discoverGroups (Discover sidebar)', () => {
  const where = (over: Partial<Parameters<typeof discoverGroups>[1]> = {}) => ({
    categorySlug: null,
    type: null,
    categories: CATEGORIES,
    selectedAttrSlugs: [],
    ...over,
  })
  const slugs = (gs: { slug: string }[]) => gs.map((g) => g.slug)

  it('hides Cuisine when no category is picked', () => {
    expect(slugs(discoverGroups(ALL, where()))).toEqual(['amenities', 'payment'])
  })

  it('shows Cuisine under Food & Dining and under any of its children', () => {
    expect(slugs(discoverGroups(ALL, where({ categorySlug: 'food-dining' })))).toEqual([
      'amenities',
      'cuisine',
      'payment',
    ])
    expect(slugs(discoverGroups(ALL, where({ categorySlug: 'restaurants' })))).toContain('cuisine')
    expect(slugs(discoverGroups(ALL, where({ categorySlug: 'grocery-stores' })))).toContain('cuisine')
  })

  it('hides Cuisine under another category', () => {
    expect(slugs(discoverGroups(ALL, where({ categorySlug: 'barber-shops' })))).toEqual([
      'amenities',
      'payment',
    ])
  })

  it('shows Cuisine for the Restaurants type shortcut', () => {
    expect(slugs(discoverGroups(ALL, where({ type: 'restaurant' })))).toContain('cuisine')
    expect(slugs(discoverGroups(ALL, where({ type: 'creative' })))).not.toContain('cuisine')
  })

  it('keeps Cuisine while one of its values is picked, so it can be cleared', () => {
    const out = discoverGroups(ALL, where({ selectedAttrSlugs: ['caribbean'] }))
    expect(slugs(out)).toContain('cuisine')
    // Picking an amenity does not bring Cuisine along.
    expect(slugs(discoverGroups(ALL, where({ selectedAttrSlugs: ['wifi'] })))).not.toContain(
      'cuisine'
    )
  })

  it('treats an unknown category slug as no category', () => {
    expect(slugs(discoverGroups(ALL, where({ categorySlug: 'nope' })))).not.toContain('cuisine')
  })

  it('leaves the list alone when the Cuisine group does not exist yet (313 not applied)', () => {
    const before = [AMENITIES, PAYMENT]
    expect(discoverGroups(before, where({ categorySlug: 'food-dining' }))).toEqual(before)
    expect(discoverGroups([], where({ categorySlug: 'food-dining' }))).toEqual([])
  })
})

describe('listingGroups (owner editor)', () => {
  const editor = (topCategorySlug: string | null, entityType = 'business') =>
    listingGroups(ALL, { topCategorySlug, entityType }).map((g) => g.slug)

  it('shows Cuisine to a restaurant, whatever Food & Dining child it sits in', () => {
    expect(editor(topCategorySlug(CATEGORIES, { id: 'rest' }))).toContain('cuisine')
    expect(editor('food-dining')).toContain('cuisine')
  })

  it('hides Cuisine from every other page, and from a page with no category', () => {
    expect(editor('beauty-grooming')).toEqual(['amenities', 'payment'])
    expect(editor(null)).toEqual(['amenities', 'payment'])
  })

  it('shows Cuisine on a restaurant-type page even before it has a category', () => {
    expect(editor(null, 'restaurant')).toContain('cuisine')
  })

  it('shows no Cuisine header when the group does not exist yet', () => {
    expect(listingGroups([AMENITIES], { topCategorySlug: 'food-dining', entityType: 'business' })).toEqual([
      AMENITIES,
    ])
  })
})

describe('saving cuisines', () => {
  const picks = [
    pick('a1', 'amenities'),
    pick('a2', 'amenities'),
    pick('a3', 'amenities'),
    pick('c1', 'cuisine'),
    pick('c2', 'cuisine'),
    pick('c3', 'cuisine'),
    pick('c4', 'cuisine'),
  ]

  it('keeps several cuisines on a Food & Dining page, outside the plan count', () => {
    const r = splitAttributePicks(picks, 'business', 'food-dining')
    expect(r.kept).toHaveLength(7)
    expect(r.planCount).toBe(3)
    expect(r.problem).toBeNull()
    // Free is 3 details: three amenities plus four cuisines still saves.
    expect(checkAttributeCount('free', r.planCount, 0)).toBeNull()
  })

  it('drops cuisines from a page outside Food & Dining', () => {
    const r = splitAttributePicks(picks, 'business', 'beauty-grooming')
    expect(r.kept.map((p) => p.id)).toEqual(['a1', 'a2', 'a3'])
    expect(splitAttributePicks(picks, 'business').kept).toHaveLength(3)
  })

  it('counts every other group toward the plan as before', () => {
    expect(countsTowardPlan('cuisine')).toBe(false)
    expect(countsTowardPlan('creator-niche')).toBe(false)
    expect(countsTowardPlan('amenities')).toBe(true)
    expect(countsTowardPlan('payment')).toBe(true)
  })

  it('never marks cuisines as hidden after a move to a lower plan', () => {
    const ids = (prefix: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}` }))
    const out = hiddenContent({
      tier: 'free',
      peakTier: 'starter',
      description: null,
      media: [],
      videos: [],
      faqs: [],
      attributeGroups: [
        { slug: 'amenities', values: ids('a', 3) },
        { slug: 'cuisine', values: ids('c', 5) },
      ],
      selectedValueIds: ['a1', 'a2', 'a3', 'c1', 'c2', 'c3'],
    })
    expect(out.counts.find((c) => c.kind === 'attributes')).toBeUndefined()
  })
})

describe('loadAttributeGroups with an empty Cuisine group', () => {
  // The chain loadAttributeGroups calls: from().select().eq().eq().order().
  function fakeClient(rows: unknown[]) {
    const chain = {
      select: () => chain,
      eq: () => chain,
      order: async () => ({ data: rows, error: null }),
    }
    return { from: () => chain } as unknown as Parameters<typeof loadAttributeGroups>[0]
  }
  const row = (slug: string, values: { slug: string; is_active: boolean }[]) => ({
    id: `g-${slug}`,
    name: slug === 'cuisine' ? 'Cuisine' : slug,
    slug,
    input_type: 'checkbox',
    applies_to: [],
    display_order: 1,
    is_filterable: true,
    attribute_values: values.map((v, i) => ({
      id: `v-${v.slug}`,
      name: v.slug,
      slug: v.slug,
      icon: null,
      display_order: i,
      is_active: v.is_active,
    })),
  })

  it('drops a Cuisine group with no active values, so no empty header shows', async () => {
    const groups = await loadAttributeGroups(
      fakeClient([
        row('amenities', [{ slug: 'wifi', is_active: true }]),
        row('cuisine', [{ slug: 'caribbean', is_active: false }]),
      ])
    )
    expect(groups.map((g) => g.slug)).toEqual(['amenities'])
  })

  it('returns the other groups when Cuisine is not there at all', async () => {
    const groups = await loadAttributeGroups(
      fakeClient([row('amenities', [{ slug: 'wifi', is_active: true }])])
    )
    expect(groups.map((g) => g.slug)).toEqual(['amenities'])
  })
})

describe('leadCuisineGroup (ticket 460)', () => {
  const lead = (categorySlug: string | null, type: string | null = null, groups = ALL) =>
    leadCuisineGroup(groups, { categorySlug, type, categories: CATEGORIES })?.slug ?? null

  it('leads under Food & Dining, its kinds, and the Restaurants collection', () => {
    expect(lead('food-dining')).toBe('cuisine')
    expect(lead('restaurants')).toBe('cuisine')
    expect(lead(null, 'restaurant')).toBe('cuisine')
  })

  it('does not lead anywhere else, even inside an old Restaurants link', () => {
    expect(lead(null)).toBeNull()
    expect(lead('beauty-grooming')).toBeNull()
    expect(lead('barber-shops', 'restaurant')).toBeNull()
    expect(lead('no-such-category')).toBeNull()
  })

  it('is null when the group is missing or empty', () => {
    expect(lead('food-dining', null, [AMENITIES])).toBeNull()
    expect(lead('food-dining', null, [group('cuisine', [])])).toBeNull()
  })
})

describe('attrsForCategory (ticket 460)', () => {
  const next = (slug: string) =>
    attrsForCategory(['wifi', 'caribbean', 'west-african'], slug, { groups: ALL, categories: CATEGORIES })

  it('drops picked cuisines on a move to another group, and nothing else', () => {
    expect(next('beauty-grooming')).toEqual(['wifi'])
    expect(next('barber-shops')).toEqual(['wifi'])
  })

  it('keeps them within Food & Dining and when the category is cleared', () => {
    const all = ['wifi', 'caribbean', 'west-african']
    expect(next('restaurants')).toEqual(all)
    expect(next('food-dining')).toEqual(all)
    expect(next('')).toEqual(all)
  })
})
