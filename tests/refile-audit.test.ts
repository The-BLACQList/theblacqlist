// =============================================================================
// Ticket 315: the re-file audit and the cuisine suggester
// =============================================================================
// lib/listings/refileAudit.ts reads a listing's own words and says where it
// belongs in the tree after ticket 313. These tests pin the cases the ticket
// named (a winery off the farm group, law firms off legal-financial), the words
// that no longer count on their own ("black", "family", "studio"), and the
// cuisine rules ("African American-owned" says who owns a place, not what it
// cooks).
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  AUDIT_WEAK_TERMS,
  CUISINE_KEYWORDS,
  CUISINE_SLUGS,
  CUISINE_VALUES,
  auditListing,
  buildTree,
  isFoodDining,
  parseSeedCategories,
  readExportRows,
  suggestCuisines,
  type RefileExportRow,
} from '@/lib/listings/refileAudit'
import { stemmed } from '@/lib/listings/subcategorySuggest'

const tree = buildTree(parseSeedCategories(readFileSync(resolve(process.cwd(), 'supabase/seed.sql'), 'utf8')), [])

function row(name: string, tagline: string, category_slug: string, description = ''): RefileExportRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    name,
    tagline,
    description,
    category_slug,
    parent_slug: null,
    entity_type: 'business',
    status: 'published',
    cuisine_slugs: [],
  }
}

describe('the target tree', () => {
  it('is seed.sql after ticket 313: groups have no parent, retired rows are inactive', () => {
    expect(tree.get('food-dining')?.parentSlug).toBeNull()
    expect(tree.get('wine-beer-spirits')?.parentSlug).toBe('food-dining')
    expect(tree.get('law-legal-services')?.parentSlug).toBe('legal-financial')
    expect(tree.get('mens-grooming')?.active).toBe(false)
  })
})

describe('auditListing', () => {
  it('moves a listing on a group to the subcategory its words name', () => {
    const a = auditListing(row('Fade Kings', 'Barbershop for fades, beard trims and shaves', 'beauty-grooming'), tree)
    expect(a?.suggested?.slug).toBe('barber-shops')
    expect(a?.kind).toBe('group-to-sub')
    expect(a?.confidence).toBe('high')
  })

  it('takes a law firm off the legal-financial group', () => {
    const a = auditListing(
      row('Merritt Law', 'Personal injury law firm and attorneys', 'legal-financial', 'Our attorneys handle injury cases.'),
      tree
    )
    expect(a?.suggested?.slug).toBe('law-legal-services')
    expect(a?.onGroup).toBe(true)
  })

  it('moves a winery across groups to Wine, Beer & Spirits', () => {
    const a = auditListing(
      row('Boyd Cru', 'Black-owned winery and tasting room', 'farms-farm-stands', 'A family winery pouring its own wine.'),
      tree
    )
    expect(a?.suggested?.slug).toBe('wine-beer-spirits')
    expect(a?.kind).toBe('cross-group')
  })

  it('moves a listing whose words all point at another group', () => {
    const a = auditListing(
      row('Crown Studio', 'Hair salon for silk press', 'restaurants', 'Silk press and hair color by our stylists in a salon.'),
      tree
    )
    expect(a?.suggested?.slug).toBe('hair-salons')
    expect(a?.kind).toBe('cross-group')
  })

  it('leaves a listing that already sits where its words point', () => {
    expect(auditListing(row('Fade Kings', 'Barbershop for fades, beard trims and shaves', 'barber-shops'), tree)).toBeNull()
  })

  it('still lists a listing on a group that no words place, low and blank', () => {
    const a = auditListing(row('Mystery Co', 'Doing great things', 'food-dining'), tree)
    expect(a).not.toBeNull()
    expect(a?.suggested).toBeNull()
    expect(a?.confidence).toBe('low')
    expect(a?.note).toMatch(/by hand/)
  })

  it('does not read "black", "family" or "studio" as a category on their own', () => {
    const a = auditListing(row('Black Family Studio', 'Black-owned family business', 'beauty-grooming'), tree)
    expect(a?.suggested).toBeNull()
    for (const w of ['black', 'family', 'studio', 'it', 'afro']) expect(AUDIT_WEAK_TERMS.has(stemmed(w)), w).toBe(true)
  })
})

describe('suggestCuisines', () => {
  it('has the fifteen Cuisine values of the contract, each with words', () => {
    expect(CUISINE_VALUES).toHaveLength(15)
    for (const v of CUISINE_VALUES) expect(CUISINE_KEYWORDS[v.slug]?.length, v.slug).toBeGreaterThan(0)
    expect(CUISINE_SLUGS.has('soul-food-southern')).toBe(true)
  })

  it('reads "African American-owned" as ownership, not a cuisine', () => {
    const s = suggestCuisines({ name: 'Kitchen', tagline: 'African American-owned soul food kitchen', description: '', cuisine_slugs: [] })
    expect(s.map((x) => x.slug)).toEqual(['soul-food-southern'])
    expect(s[0]?.confidence).toBe('high')
  })

  it('leaves out values the listing already carries', () => {
    const s = suggestCuisines({
      name: 'Bunna',
      tagline: 'Plant-based Ethiopian cafe',
      description: 'Vegan injera platters.',
      cuisine_slugs: ['vegan-plant-based'],
    })
    expect(s.map((x) => x.slug)).toEqual(['east-african'])
  })

  it('marks a single description-only word low', () => {
    const s = suggestCuisines({ name: 'Spot', tagline: 'Neighborhood place', description: 'Jerk on Fridays.', cuisine_slugs: [] })
    expect(s).toEqual([{ slug: 'caribbean', matched: ['jerk'], confidence: 'low' }])
  })

  it('applies only to Food & Dining and its subcategories', () => {
    expect(isFoodDining('food-dining', tree)).toBe(true)
    expect(isFoodDining('restaurants', tree)).toBe(true)
    expect(isFoodDining('catering-bar-service', tree)).toBe(true) // retired, merged into catering-events-food
    expect(isFoodDining('hair-salons', tree)).toBe(false)
  })
})

describe('readExportRows', () => {
  it('reads the object `supabase db query` prints, and a bare array', () => {
    const r = { id: 'x', name: 'A', category_slug: 'restaurants', cuisine_slugs: ['pizza'] }
    expect(readExportRows(JSON.stringify({ rows: [r] }))[0]?.cuisine_slugs).toEqual(['pizza'])
    expect(readExportRows(JSON.stringify([r]))).toHaveLength(1)
  })

  it('refuses a row without an id, name or category slug', () => {
    expect(() => readExportRows(JSON.stringify([{ id: 'x', name: 'A' }]))).toThrow(/row 1/)
  })
})
