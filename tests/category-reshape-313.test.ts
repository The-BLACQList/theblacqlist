// =============================================================================
// Ticket 313: the category tree reshape, outside the database
// =============================================================================
// tests/migrations/category-reshape.test.ts runs the migration itself. These
// tests pin everything the app and the corpus read from the new tree:
//   - the seed is two levels, with the seventeen retired rows kept inactive
//   - every retired slug resolves to an active subcategory, and no code path
//     still names one
//   - every active subcategory has one home in the "Help me choose" guide and
//     search words of its own, with no word pointing at two categories
//   - searchGuide offers subcategories only
//   - the launch corpus never names a retired slug
// =============================================================================

import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  RETIRED_CATEGORY_SLUGS,
  isRetiredCategorySlug,
  resolveCategorySlug,
} from '@/lib/categories/retired'
import { GUIDE_ANSWERS, GUIDE_SEARCH_WORDS, searchGuide } from '@/lib/categories/sorting-guide'
import { isCreatorCategory } from '@/lib/listings/creatorCategories'
import { CATEGORY_KEYWORDS } from '@/lib/search/categoryKeywords'
import { normalizeQuery, stem } from '@/lib/search/assist'
import { SEED_CITIES } from '../scripts/data/cities'

const root = process.cwd()
const seed = readFileSync(resolve(root, 'supabase/seed.sql'), 'utf8')
const ROW =
  /\('([0-9a-f-]{36})',\s*'((?:[^']|'')*)',\s*'([a-z0-9-]+)',\s*(NULL|'[0-9a-f-]{36}'),\s*(\d+),\s*(true|false)/g
const ALL = [...seed.matchAll(ROW)].map((m) => ({
  id: m[1]!,
  name: m[2]!.replace(/''/g, "'"),
  slug: m[3]!,
  parent_id: m[4] === 'NULL' ? null : m[4]!.slice(1, -1),
  active: m[6] === 'true',
}))
const ACTIVE = ALL.filter((c) => c.active)
const bySlug = new Map(ALL.map((c) => [c.slug, c]))
const GROUPS = new Set(ALL.filter((c) => c.parent_id === null).map((c) => c.slug))
const SUBS = ACTIVE.filter((c) => c.parent_id !== null)
const RETIRED = Object.keys(RETIRED_CATEGORY_SLUGS)

describe('the seed tree', () => {
  // 197 after ticket 313; ticket 326 adds Musicians & Singers and Dancers &
  // Choreographers.
  it('is 26 groups and 202 subcategories, two levels deep', () => {
    expect(GROUPS.size).toBe(26)
    expect(ALL.length - GROUPS.size).toBe(202) // 200, plus two from ticket 511
    const ids = new Map(ALL.map((c) => [c.id, c]))
    for (const c of ALL) {
      if (c.parent_id) expect(ids.get(c.parent_id)?.parent_id, c.slug).toBeNull()
    }
  })

  it('keeps the seventeen retired rows, inactive, and only those', () => {
    expect(RETIRED).toHaveLength(17)
    expect(ALL.filter((c) => !c.active).map((c) => c.slug).sort()).toEqual([...RETIRED].sort())
  })

  it('has the new subcategories under the agreed groups', () => {
    const parentOf = (slug: string) =>
      ALL.find((c) => c.id === bySlug.get(slug)?.parent_id)?.slug
    expect(parentOf('photography')).toBe('photography-videography')
    expect(parentOf('videography-film')).toBe('photography-videography')
    expect(parentOf('law-legal-services')).toBe('legal-financial')
    expect(parentOf('hr-staffing')).toBe('staffing-workforce')
    expect(parentOf('pediatric-healthcare')).toBe('healthcare')
    expect(parentOf('cultural-organizations')).toBe('arts-culture')
    expect(parentOf('wine-beer-spirits')).toBe('food-dining')
    expect(parentOf('lash-brow')).toBe('beauty-grooming')
    expect(parentOf('roofing')).toBe('construction-trades')
    expect(parentOf('funeral-homes-memorial')).toBe('spiritual-community')
    expect(parentOf('printing-signage')).toBe('creative-media')
  })
})

describe('retired slugs', () => {
  it.each(RETIRED)('%s resolves to an active subcategory', (slug) => {
    expect(isRetiredCategorySlug(slug)).toBe(true)
    const kept = bySlug.get(resolveCategorySlug(slug))
    expect(kept?.active).toBe(true)
    expect(kept?.parent_id).not.toBeNull()
  })

  it('passes every other slug through', () => {
    expect(resolveCategorySlug('barber-shops')).toBe('barber-shops')
    expect(resolveCategorySlug('photography')).toBe('photography')
    expect(isRetiredCategorySlug('barber-shops')).toBe(false)
    expect(isRetiredCategorySlug('constructor')).toBe(false)
  })

  it('is named by no app code', () => {
    const files = [
      'lib/categories/sorting-guide.ts',
      'lib/search/categoryKeywords.ts',
      'lib/search/understand.ts',
      'lib/listings/jsonLd.ts',
      'lib/listings/type-shortcuts.ts',
      'lib/listings/subcategorySuggest.ts',
      'lib/listings/creatorCategories.ts',
      'components/dashboard/FindACreative.tsx',
    ]
    for (const file of files) {
      const text = readFileSync(resolve(root, file), 'utf8')
      for (const slug of RETIRED) expect(text.includes(`'${slug}'`), `${file}: ${slug}`).toBe(false)
    }
  })
})

describe('the "Help me choose" guide', () => {
  it('reaches every active subcategory outside Creators & Influencers', () => {
    const inGuide = new Set(GUIDE_ANSWERS.flatMap((a) => a.candidates.map((c) => c.slug)))
    const missing = SUBS.filter((c) => !isCreatorCategory(c, ACTIVE)).filter(
      (c) => !inGuide.has(c.slug)
    )
    expect(missing.map((c) => c.slug)).toEqual([])
  })

  it('names only active subcategories in answers and search words', () => {
    const slugs = [
      ...GUIDE_ANSWERS.flatMap((a) => a.candidates.map((c) => c.slug)),
      ...Object.values(GUIDE_SEARCH_WORDS).flat(),
    ]
    const bad = slugs.filter((s) => !bySlug.get(s)?.active || GROUPS.has(s))
    expect(bad).toEqual([])
  })

  it.each([
    ['a photographer', 'photography'],
    ['photographer', 'photography'],
    ['videographer', 'videography-film'],
    ['video', 'videography-film'],
    ['doula', 'doulas-midwives'],
    ['app', 'software-development'],
    ['garden', 'landscaping-outdoor'],
    ['skincare', 'health-wellness-products'],
    ['counseling', 'mental-health-therapy'],
    ['taxes', 'accounting-tax-preparation'],
  ])('"%s" puts %s first', (query, slug) => {
    expect(searchGuide(query, ACTIVE)[0]?.slug).toBe(slug)
  })

  it('offers subcategories only, never a group', () => {
    for (const q of ['photo', 'food', 'legal', 'health', 'staffing', 'arts', 'beauty']) {
      for (const c of searchGuide(q, ACTIVE)) expect(c.parent_id, `${q}: ${c.slug}`).not.toBeNull()
    }
  })

  it('breaks ties the same way every time', () => {
    const a = searchGuide('photo', ACTIVE).map((c) => c.slug)
    const b = searchGuide('photo', [...ACTIVE].reverse()).map((c) => c.slug)
    expect(a).toEqual(b)
    expect(a[0]).toBe('photography')
  })
})

describe('search words (lib/search/categoryKeywords.ts)', () => {
  it('cover every active subcategory', () => {
    expect(SUBS.filter((c) => !CATEGORY_KEYWORDS[c.slug]?.length).map((c) => c.slug)).toEqual([])
  })

  it('name only active subcategories', () => {
    const bad = Object.keys(CATEGORY_KEYWORDS).filter(
      (s) => !bySlug.get(s)?.active || GROUPS.has(s)
    )
    expect(bad).toEqual([])
  })

  it('never point one word at two categories', () => {
    const seen = new Map<string, Set<string>>()
    for (const [slug, words] of Object.entries(CATEGORY_KEYWORDS)) {
      for (const w of words) {
        const key = normalizeQuery(w).split(' ').map(stem).join(' ')
        seen.set(key, (seen.get(key) ?? new Set()).add(slug))
      }
    }
    const dups = [...seen].filter(([, s]) => s.size > 1).map(([k, s]) => `${k}: ${[...s].join(', ')}`)
    expect(dups).toEqual([])
  })

  it('drop the words that matched half the directory', () => {
    const words = new Set(Object.values(CATEGORY_KEYWORDS).flat())
    for (const w of ['repair', 'studio', 'show', 'play', 'color', 'truck', 'food', 'chicken', 'act']) {
      expect(words.has(w), w).toBe(false)
    }
  })
})

describe('the launch corpus (scripts/data)', () => {
  const files = readdirSync(resolve(root, 'scripts/data')).filter((f) => /^listings-.*\.json$/.test(f))
  const rows = files.flatMap((f) =>
    (JSON.parse(readFileSync(resolve(root, 'scripts/data', f), 'utf8')) as { name: string; category_slug: string; status?: string }[]).map(
      (r) => ({ file: f, ...r })
    )
  )

  it('has all thirteen cities', () => {
    expect(files).toHaveLength(13)
  })

  it('names only active categories', () => {
    const bad = rows.filter((r) => !bySlug.get(r.category_slug)?.active)
    expect(bad.map((r) => `${r.file}: ${r.name} (${r.category_slug})`)).toEqual([])
  })

  it('leaves no row on a group (ticket 315 placed the last 230)', () => {
    const onGroup = rows.filter((r) => GROUPS.has(resolveCategorySlug(r.category_slug)))
    expect(onGroup.map((r) => `${r.file}: ${r.name} (${r.category_slug})`)).toEqual([])
  })

  it('keeps every city at or above its launch threshold (minPublished)', () => {
    // Ticket 315 moved rows between categories, never off the list: no city may
    // drop under its M9 gate (Atlanta 150).
    for (const city of SEED_CITIES) {
      const published = rows.filter((r) => r.file === city.file && r.status === 'published').length
      expect(published, `${city.file} has ${published}, needs ${city.minPublished}`).toBeGreaterThanOrEqual(
        city.minPublished
      )
    }
  })
})

describe('attribute values', () => {
  it('keep slugs unique across every group, as the staging index requires', () => {
    const VALUE = /\('a2[0-9a-f-]{34}',\s*'a1[0-9a-f-]{34}',\s*'(?:[^']|'')*',\s*'([a-z0-9-]+)'/g
    const slugs = [...seed.matchAll(VALUE)].map((m) => m[1]!)
    expect(slugs.length).toBe(87)
    expect(slugs.length).toBe(new Set(slugs).size)
  })
})
