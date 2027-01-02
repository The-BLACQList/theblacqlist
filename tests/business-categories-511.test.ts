// =============================================================================
// Architects & Engineers, Business Supplies & Wholesale (ticket 511)
// =============================================================================
// The migration and supabase/seed.sql must agree on ids, slugs and parent, and
// the words people type must reach the right one without pulling in searches
// that belong elsewhere.
// =============================================================================

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

import { GUIDE_ANSWERS, GUIDE_SEARCH_WORDS, searchGuide } from '@/lib/categories/sorting-guide'
import { familyFor } from '@/lib/entity-page/category-sections'
import { schemaTypeFor } from '@/lib/listings/jsonLd'
import { expandTypeCategoryIds } from '@/lib/listings/type-shortcuts'
import { matchCategories, type AssistCategory } from '@/lib/search/assist'

const PARENT = 'c0000001-0000-0000-0000-000000000005'
const ROWS = [
  ['c0000002-0005-0000-0000-000000000010', 'Architects & Engineers', 'architects-engineers', 10],
  ['c0000002-0005-0000-0000-000000000011', 'Business Supplies & Wholesale', 'business-supplies-wholesale', 11],
] as const
const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

const CATS: AssistCategory[] = [
  { id: PARENT, name: 'Professional Services', slug: 'professional-services', parentId: null },
  ...[
    ['Architects & Engineers', 'architects-engineers'],
    ['Business Supplies & Wholesale', 'business-supplies-wholesale'],
    ['Business Consulting', 'business-consulting'],
    ['Beauty Supply', 'beauty-supply'],
    ['Party Supplies & Rentals', 'party-supplies-rentals'],
    ['Pet Supplies & Accessories', 'pet-supplies-accessories'],
    ['General Contractors', 'general-contractors'],
    ['Interior Design', 'interior-design'],
    ['Music & Recording', 'music-recording'],
    ['Software & App Development', 'software-development'],
  ].map(([name, slug]) => ({ id: slug!, name: name!, slug: slug!, parentId: 'x' })),
]
const top = (q: string) => matchCategories(q, CATS)[0]?.category.slug

describe('the two business categories', () => {
  it.each(ROWS)('%s is the same row in the migration and seed.sql', (id, name, slug, order) => {
    expect(read('supabase/migrations/20270125000000_two_business_categories.sql')).toMatch(
      new RegExp(`'${id}',\\s*'${name}',\\s*'${slug}',\\s*${order},`)
    )
    expect(read('supabase/seed.sql')).toMatch(
      new RegExp(`'${id}',\\s*'${name}',\\s*'${slug}',\\s*'${PARENT}',\\s*${order},\\s*true`)
    )
  })

  it('are offered on the add-business guide', () => {
    const slugs = GUIDE_ANSWERS.find((a) => a.id === 'money_law')!.candidates.map((c) => c.slug)
    expect(slugs).toContain('architects-engineers')
    expect(slugs).toContain('business-supplies-wholesale')
    expect(GUIDE_SEARCH_WORDS['architect']).toEqual(['architects-engineers'])
  })

  it.each([
    ['architect', 'architects-engineers'],
    ['civil engineer', 'architects-engineers'],
    ['land surveyor', 'architects-engineers'],
    ['wholesale', 'business-supplies-wholesale'],
    ['office supplies', 'business-supplies-wholesale'],
    ['medical supplies', 'business-supplies-wholesale'],
    ['beauty supply', 'beauty-supply'],
    ['party supplies', 'party-supplies-rentals'],
    ['pet supplies', 'pet-supplies-accessories'],
    ['contractor', 'general-contractors'],
    ['business plan', 'business-consulting'],
    ['sound engineer', 'music-recording'],
    ['software engineer', 'software-development'],
  ])('"%s" points at %s first', (q, slug) => {
    expect(top(q)).toBe(slug)
  })

  it('"the whole family" is not wholesale, in the guide or in search', () => {
    const guideCats = CATS.map((c) => ({ id: c.id, name: c.name, slug: c.slug, parent_id: c.parentId }))
    const found = (q: string) => searchGuide(q, guideCats as never).map((c) => c.slug)
    expect(found('beard trims for the whole family')).not.toContain('business-supplies-wholesale')
    expect(found('wholesale')[0]).toBe('business-supplies-wholesale')
    expect(found('wholes')[0]).toBe('business-supplies-wholesale')
    expect(matchCategories('whole family', CATS).map((m) => m.category.slug)).not.toContain(
      'business-supplies-wholesale'
    )
  })

  it('a wholesaler gets shop sections and stays out of Professionals; an architect stays in', () => {
    const tree = [
      { id: PARENT, slug: 'professional-services', parent_id: null },
      ...ROWS.map(([id, , slug]) => ({ id, slug, parent_id: PARENT })),
    ]
    const ids = expandTypeCategoryIds('professional', tree)
    expect(ids).toContain(ROWS[0][0])
    expect(ids).not.toContain(ROWS[1][0])
    expect(schemaTypeFor('business-supplies-wholesale')).toBe('WholesaleStore')
    const familyOf = (categorySlug: string) =>
      familyFor({ categorySlug, groupSlug: 'professional-services' }).key
    expect(familyOf('business-supplies-wholesale')).toBe('shops')
    expect(familyOf('architects-engineers')).toBe('professionals')
  })
})
