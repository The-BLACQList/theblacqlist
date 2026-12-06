// =============================================================================
// Ticket 324: page sections follow the category (founder pick 3A, 2026-12-06)
// =============================================================================
// lib/entity-page/category-sections.ts maps the 26 category groups to 11
// families. These tests pin the table to supabase/seed.sql, so a new or renamed
// group cannot fall through to "Anything Else" unnoticed, and pin what a live
// listing's chapters are called and the order they come in.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import type { EntityPageData } from '@/types'
import { storefrontEntity } from '@/lib/example/fixtures/storefront'
import {
  FAMILIES,
  LOOK_NAMES,
  SUBCATEGORY_FAMILY,
  family,
  familyFor,
  sectionWords,
  visitNames,
} from '@/lib/entity-page/category-sections'
import { chaptersEligible, chaptersMissing } from '@/lib/entity-page/chapters-eligibility'
import { buildChapterData, visitJump } from '@/components/entity-page/chapters/model'
import { liveStorefrontPreset } from '@/components/entity-page/chapters/live'

const NOW = new Date('2026-12-06T15:00:00Z')

/** Every categories row in the seed: slug and parent id (null for a group). */
function seedCategories(): { id: string; slug: string; parent: string | null }[] {
  const sql = readFileSync(resolve(__dirname, '../supabase/seed.sql'), 'utf8')
  const row =
    /\(\s*'([0-9a-f-]{36})',\s*'(?:[^']|'')*',\s*'([a-z0-9-]+)',\s*(NULL|'[0-9a-f-]{36}')/g
  const out: { id: string; slug: string; parent: string | null }[] = []
  for (const m of sql.matchAll(row)) {
    if (!m[1]!.startsWith('c00000')) continue
    out.push({ id: m[1]!, slug: m[2]!, parent: m[3] === 'NULL' ? null : m[3]!.slice(1, -1) })
  }
  return out
}

const CATS = seedCategories()
const GROUPS = CATS.filter((c) => c.parent === null)
const groupOf = (slug: string) => {
  const c = CATS.find((x) => x.slug === slug)
  return CATS.find((x) => x.id === c?.parent)?.slug ?? null
}

describe('the 3A table against the seed', () => {
  it('reads all 26 groups from the seed', () => {
    expect(GROUPS).toHaveLength(26)
  })

  it('puts every group in exactly one family, and nothing else', () => {
    const mapped = FAMILIES.flatMap((f) => f.groups)
    expect(new Set(mapped).size).toBe(mapped.length)
    expect([...mapped].sort()).toEqual(GROUPS.map((g) => g.slug).sort())
  })

  it('has the 11 families of the table', () => {
    expect(FAMILIES.map((f) => f.name)).toEqual([
      'Food',
      'Shops',
      'Beauty',
      'Appointments',
      'Professionals',
      'Trades & Home',
      'Creative Work',
      'Event Services',
      'Community',
      'Creators',
      'Anything Else',
    ])
  })

  it('names only real subcategories as exceptions, each moving to another family', () => {
    for (const [slug, key] of Object.entries(SUBCATEGORY_FAMILY)) {
      const group = groupOf(slug)
      expect(group, slug).not.toBeNull()
      expect(familyFor({ groupSlug: group }).key, slug).not.toBe(key)
    }
  })

  it('sends a furniture store in Home & Living to Shops', () => {
    expect(groupOf('furniture-decor')).toBe('home-living')
    expect(familyFor({ categorySlug: 'furniture-decor', groupSlug: 'home-living' }).key).toBe(
      'shops'
    )
    expect(familyFor({ categorySlug: 'interior-design', groupSlug: 'home-living' }).key).toBe(
      'trades'
    )
  })

  it('suggests the table’s look for each family, Beauty included', () => {
    const looks = Object.fromEntries(FAMILIES.map((f) => [f.key, LOOK_NAMES[f.look]]))
    expect(looks).toEqual({
      food: 'Big Cover',
      shops: 'Big Cover',
      beauty: 'Photo First',
      appointments: 'Side by Side',
      professionals: 'Side by Side',
      trades: 'Side by Side',
      creative: 'Photo First',
      events: 'Photo First',
      community: 'Big Cover',
      creators: 'Photo First',
      other: 'Big Cover',
    })
  })
})

describe('familyFor', () => {
  it('reads a listing still on a group as that group', () => {
    expect(familyFor({ categorySlug: 'beauty-grooming' }).key).toBe('beauty')
  })

  it('falls back to the listing type, then Anything Else', () => {
    expect(familyFor({ categorySlug: 'nope', entityType: 'restaurant' }).key).toBe('food')
    expect(familyFor({ entityType: 'creator' }).key).toBe('creators')
    expect(familyFor({ entityType: 'business' }).key).toBe('other')
    expect(familyFor({}).key).toBe('other')
  })

  it('lets the group win over the listing type', () => {
    expect(familyFor({ groupSlug: 'technology', entityType: 'restaurant' }).key).toBe(
      'professionals'
    )
  })
})

describe('visitNames', () => {
  it('names Visit for how people get there', () => {
    expect(visitNames('physical').label).toBe('Visit')
    expect(visitNames('hybrid').label).toBe('Visit')
    expect(visitNames('service_area').label).toBe('Service Area')
    expect(visitNames('virtual').label).toBe('Shop Online')
    expect(visitNames('national').label).toBe('Shop Online')
    expect(visitNames('traveling').label).toBe('Where to Find Us')
    expect(visitNames(null).jump).toBe('Hours and Directions')
  })

  it('reads the editor sentence in page order', () => {
    expect(sectionWords(family('food'), 'physical')).toEqual(['The Menu', 'Visit', 'Gallery'])
    expect(sectionWords(family('beauty'), 'service_area')).toEqual([
      'Services and Prices',
      'The Work',
      'Service Area',
    ])
    expect(sectionWords(family('creative'), 'virtual')).toEqual([
      'The Work',
      'Prices & Booking',
      'Shop Online',
    ])
  })
})

describe('a live page’s chapters follow its family', () => {
  const e = storefrontEntity(NOW)
  const ids = (x: EntityPageData, groupSlug?: string) =>
    liveStorefrontPreset(x, { groupSlug }).chapters.map((c) => `${c.id}:${c.nav}`)

  it('Food: the menu before Visit', () => {
    expect(ids(e, 'food-dining')).toEqual([
      'welcome:Welcome',
      'menu:Menu',
      'visit:Visit',
      'gallery:Gallery',
      'reviews:Reviews',
      'more:More',
    ])
  })

  it('Beauty: services, then the work, then Visit', () => {
    expect(ids({ ...e, entity_type: 'business' }, 'beauty-grooming')).toEqual([
      'welcome:Welcome',
      'menu:Services',
      'gallery:Work',
      'visit:Visit',
      'reviews:Reviews',
      'more:More',
    ])
  })

  it('Creative Work: the work first', () => {
    const p = liveStorefrontPreset({ ...e, entity_type: 'creative' }, { groupSlug: 'arts-culture' })
    expect(p.chapters.slice(1, 4).map((c) => c.title)).toEqual([
      'The Work',
      'Prices & Booking',
      'Hours and Location',
    ])
  })

  it('Community: About, then Gatherings', () => {
    expect(ids(e, 'spiritual-community').slice(0, 2)).toEqual(['welcome:About', 'menu:Gatherings'])
  })

  it('names Visit and its buttons for a business that comes to you', () => {
    const x = { ...e, location_type: 'service_area' } as EntityPageData
    const p = liveStorefrontPreset(x, { groupSlug: 'construction-trades' })
    const visit = p.chapters.find((c) => c.id === 'visit')
    expect(visit).toMatchObject({ nav: 'Service Area', title: 'Service Area' })
    const data = buildChapterData(x, p, NOW, {
      initialSaved: false,
      userId: null,
      isOwner: false,
      hasReviewed: false,
      path: '/atlanta/business/x',
    })
    expect(visitJump(data.chapters)).toBe('See the Service Area')
  })
})

describe('chapters for every business-shaped type (324)', () => {
  const e = storefrontEntity(NOW)

  it('takes professionals, creatives, creators and service providers', () => {
    for (const t of ['professional', 'creative', 'creator', 'service_provider'] as const)
      expect(chaptersEligible({ ...e, entity_type: t }), t).toBe(true)
  })

  it('keeps events and jobs on their own pages', () => {
    for (const t of ['event', 'job'] as const) {
      expect(chaptersEligible({ ...e, entity_type: t }), t).toBe(false)
      expect(
        chaptersMissing({ entityType: t, hasCover: true, photoCount: 9, hasStory: true }),
        t
      ).toBeNull()
    }
  })
})
