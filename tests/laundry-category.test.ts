// =============================================================================
// Laundry & Dry Cleaning subcategory and home-services search words (ticket 294)
// =============================================================================
// The migration and supabase/seed.sql must agree on the id, slug and parent,
// so every environment files the same listings under the same row. The search
// words must send laundry, closet and TV-mounting searches to the right group.
// =============================================================================

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

import { GUIDE_ANSWERS, GUIDE_SEARCH_WORDS } from '@/lib/categories/sorting-guide'
import { INTO_RULES, suggestInto } from '@/lib/listings/subcategorySuggest'
import { matchCategories, type AssistCategory } from '@/lib/search/assist'
import { CATEGORY_KEYWORDS } from '@/lib/search/categoryKeywords'

const ID = 'c0000002-0007-0000-0000-000000000009'
const HOME = 'c0000001-0000-0000-0000-000000000007'
const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

// The Home & Living children plus the neighbours a home search could drift to.
const CATS: AssistCategory[] = [
  { id: HOME, name: 'Home & Living', slug: 'home-living', parentId: null },
  ...[
    ['Cleaning Services', 'cleaning-services'],
    ['Landscaping & Outdoor', 'landscaping-outdoor'],
    ['Home Repair & Renovation', 'home-repair-renovation'],
    ['Organizing & Staging', 'organizing-staging'],
    ['Smart Home Installation', 'smart-home-installation'],
    ['Laundry & Dry Cleaning', 'laundry-dry-cleaning'],
  ].map(([name, slug]) => ({ id: slug!, name: name!, slug: slug!, parentId: HOME })),
  {
    id: 'tailoring-alterations',
    name: 'Tailoring & Alterations',
    slug: 'tailoring-alterations',
    parentId: 'f',
  },
  { id: 'event-planning', name: 'Event Planning', slug: 'event-planning', parentId: 'e' },
]
const top = (q: string) => matchCategories(q, CATS)[0]?.category.slug

describe('Laundry & Dry Cleaning', () => {
  it('is added under Home & Living by slug, and a re-run does nothing', () => {
    const sql = read('supabase/migrations/20261208000000_laundry_dry_cleaning_subcategory.sql')
    expect(sql).toMatch(
      new RegExp(
        `'${ID}',\\s*'Laundry & Dry Cleaning',\\s*'laundry-dry-cleaning',\\s*'home-living',\\s*9`
      )
    )
    expect(sql).toContain('JOIN categories p ON p.slug = v.parent_slug AND p.parent_id IS NULL')
    expect(sql).toContain('ON CONFLICT (slug) DO NOTHING')
    expect(sql.replace(/^--.*$/gm, '')).not.toMatch(/\b(DELETE|UPDATE|DROP|ALTER)\b/i)
  })

  it('has the same row in seed.sql', () => {
    expect(read('supabase/seed.sql')).toMatch(
      new RegExp(
        `'${ID}',\\s*'Laundry & Dry Cleaning',\\s*'laundry-dry-cleaning',\\s*'${HOME}',\\s*9,\\s*true`
      )
    )
  })

  it('is offered on the add-business guide', () => {
    const home = GUIDE_ANSWERS.find((a) => a.id === 'home')!
    expect(home.candidates.map((c) => c.slug)).toContain('laundry-dry-cleaning')
    expect(GUIDE_SEARCH_WORDS['laundromat']).toEqual(['laundry-dry-cleaning'])
  })

  it.each([
    ['laundromat near me', 'laundry-dry-cleaning'],
    ['dry cleaner', 'laundry-dry-cleaning'],
    ['wash and fold service', 'laundry-dry-cleaning'],
    ['house cleaning', 'cleaning-services'],
    ['maid service', 'cleaning-services'],
    ['closet organizer', 'organizing-staging'],
    ['professional organizer', 'organizing-staging'],
    ['tv mounting', 'smart-home-installation'],
    ['furniture assembly', 'home-repair-renovation'],
    ['lawn care', 'landscaping-outdoor'],
  ])('"%s" points at %s first', (q, slug) => {
    expect(top(q)).toBe(slug)
  })

  it('leaves event organizers to Event Planning', () => {
    expect(top('event organizer')).not.toBe('organizing-staging')
    expect(CATEGORY_KEYWORDS['organizing-staging']).not.toContain('organizer')
  })

  it('moves a laundromat in, and leaves a detergent maker out', () => {
    const rule = INTO_RULES['laundry-dry-cleaning']!
    expect(
      suggestInto({ name: 'Suds City Laundromat', tagline: null, description: null }, rule)
        .confidence
    ).toBe('name')
    expect(
      suggestInto(
        {
          name: 'Fresh Fold Laundry Detergent',
          tagline: 'Plant-based laundry soap',
          description: null,
        },
        rule
      ).confidence
    ).toBe('excluded')
  })
})
