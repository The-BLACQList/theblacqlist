// =============================================================================
// Ticket 326: Creators means people who make work
// =============================================================================
// [Decision — founder, 2026-12-06] "I want creators to include people who
// create, like photographers, designers, dancers, singers, artists, etc."
// Picks: "People who make work", "Add 2 new ones", "Creators only + a pointer".
// Then: "make sure the avenue cards on the home page also resolve to the
// proper place".
//
// These tests pin:
//   - a page filed under a craft is a Creator, whatever its entity_type
//   - the Businesses and Creators tab searches split by category
//   - old links (?category=<craft>, ?type=creative) land on Creators
//   - the Quick Bar rows and the All Filters tree on each tab
//   - every home door and category tile counts what its click shows
//   - the "N Matches in Creators" pointer
//   - the two new subcategories exist in seed.sql with the migration's ids
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { CreatorsPointer } from '@/components/discovery/CreatorsPointer'
import { BRICK_DOOR_VALUES, PRODUCTS_DOOR_VALUES } from '@/components/home/TheAvenues'
import { canonicalTabQuery } from '@/lib/listings/discover-params'
import { resolveFacetParams } from '@/lib/listings/facets'
import { homeCategoryTiles, homeDoorCounts, type DoorRow } from '@/lib/listings/homeDoors'
import { creatorsPointerLabel } from '@/lib/listings/creatorsPointer'
import { legacyTypeTab, listingKind } from '@/lib/listings/kind'
import { categoryRows, treeCategories } from '@/lib/listings/quickBar'
import {
  BUSINESSES_TAB_TYPE,
  CREATOR_CRAFT_SLUGS,
  CREATOR_TAB_GROUP_SLUGS,
  CREATOR_TAB_LINK_SLUGS,
  businessesCategoryIds,
  creatorTabCategoryIds,
  isCreatorTabCategory,
  isCreatorTabLink,
} from '@/lib/listings/type-shortcuts'
import { categoryFilterHref } from '@/lib/listings/url'
import { NO_FILTERS, filterListings, mapListingKind } from '@/lib/map/filterListings'
import type { MapListing } from '@/lib/map/types'

const root = process.cwd()
const read = (p: string) => readFileSync(resolve(root, p), 'utf8')

// A small tree with the same shape as the seed: two Creator groups, one
// group whose crafts move (Creative & Media), one that stays (Food).
const CATS = [
  { id: 'food', name: 'Food & Dining', slug: 'food-dining', parent_id: null, is_active: true },
  { id: 'bakery', name: 'Bakeries', slug: 'bakeries', parent_id: 'food', is_active: true },
  { id: 'cm', name: 'Creative & Media', slug: 'creative-media', parent_id: null, is_active: true },
  { id: 'gd', name: 'Graphic Design', slug: 'graphic-design', parent_id: 'cm', is_active: true },
  { id: 'ms', name: 'Musicians & Singers', slug: 'musicians-singers', parent_id: 'cm', is_active: true },
  { id: 'print', name: 'Printing & Signage', slug: 'printing-signage', parent_id: 'cm', is_active: true },
  { id: 'pv', name: 'Photography & Videography', slug: 'photography-videography', parent_id: null, is_active: true },
  { id: 'wed', name: 'Wedding Photography', slug: 'wedding-photography', parent_id: 'pv', is_active: true },
  { id: 'ci', name: 'Creators & Influencers', slug: 'creators-influencers', parent_id: null, is_active: true },
  { id: 'pod', name: 'Podcasters', slug: 'podcasters', parent_id: 'ci', is_active: true },
  { id: 'pro', name: 'Professional Services', slug: 'professional-services', parent_id: null, is_active: true },
  { id: 'law', name: 'Legal', slug: 'legal-services', parent_id: 'pro', is_active: true },
  { id: 'old', name: 'Retired Group', slug: 'retired-group', parent_id: null, is_active: false },
]

const row = (category_id: string | null, entity_type = 'business', location_type: string | null = 'physical'): DoorRow => ({
  category_id,
  entity_type,
  location_type,
})

describe('a craft page is a Creator', () => {
  it('by category, whatever its entity_type', () => {
    expect(listingKind('business', 'graphic-design', 'creative-media')).toBe('creator')
    expect(listingKind('business', 'wedding-photography', 'photography-videography')).toBe('creator')
    expect(listingKind('business', 'photography-videography', null)).toBe('creator')
    expect(listingKind('business', 'musicians-singers')).toBe('creator')
    expect(listingKind('restaurant', 'bakeries', 'food-dining')).toBe('business')
    // Places in the same group stay Businesses.
    expect(listingKind('business', 'printing-signage', 'creative-media')).toBe('business')
    expect(listingKind('business', 'dance-studios', 'arts-culture')).toBe('business')
    // Events and jobs keep their own tabs.
    expect(listingKind('event', 'musicians-singers')).toBe('event')
  })

  it('a child of a Creator group needs its parent to be told apart', () => {
    expect(isCreatorTabCategory('wedding-photography', 'photography-videography')).toBe(true)
    expect(isCreatorTabCategory('wedding-photography')).toBe(false)
  })

  it('link slugs cover the groups, the crafts and both groups’ children', () => {
    for (const s of [...CREATOR_TAB_GROUP_SLUGS, ...CREATOR_CRAFT_SLUGS])
      expect(CREATOR_TAB_LINK_SLUGS).toContain(s)
    expect(isCreatorTabLink('wedding-photography')).toBe(true)
    expect(isCreatorTabLink('podcasters')).toBe(true)
    // A retired slug resolves first (313: content-creation → content-creation-reels).
    expect(isCreatorTabLink('content-creation')).toBe(true)
    expect(isCreatorTabLink('printing-signage')).toBe(false)
    expect(isCreatorTabLink(undefined)).toBe(false)
  })
})

describe('the tab searches split by category', () => {
  it('Creators: every Creator group, its children and the crafts', () => {
    expect(creatorTabCategoryIds(CATS).sort()).toEqual(['ci', 'gd', 'ms', 'pod', 'pv', 'wed'].sort())
  })

  it('Businesses: everything else', () => {
    expect(businessesCategoryIds(CATS).sort()).toEqual(
      ['bakery', 'cm', 'food', 'law', 'old', 'print', 'pro'].sort()
    )
  })

  const stub = {
    from: () => ({ select: async () => ({ data: CATS }) }),
  } as unknown as Parameters<typeof resolveFacetParams>[0]

  it('Businesses sends the sentinel so a business-typed photographer cannot match on type', async () => {
    const { params } = await resolveFacetParams(stub, { businessesOnly: true })
    expect(params.p_entity_type).toBe(BUSINESSES_TAB_TYPE)
    expect(params.p_type_category_ids).not.toContain('gd')
    expect(params.p_type_category_ids).not.toContain('wed')
  })

  it('Creators sends creator plus every Creator category', async () => {
    const { params } = await resolveFacetParams(stub, { type: 'creator' })
    expect(params.p_entity_type).toBe('creator')
    expect([...(params.p_type_category_ids as string[])].sort()).toEqual(
      ['ci', 'gd', 'ms', 'pod', 'pv', 'wed'].sort()
    )
  })

  it('with no category tree, Businesses falls back to entity_type business', async () => {
    const empty = {
      from: () => ({ select: async () => ({ data: [] }) }),
    } as unknown as Parameters<typeof resolveFacetParams>[0]
    const { params } = await resolveFacetParams(empty, { businessesOnly: true })
    expect(params.p_entity_type).toBe('business')
  })
})

describe('old links land on Creators', () => {
  it('?category=<craft> with no tab', () => {
    expect(canonicalTabQuery({ category: 'graphic-design' })).toBe('?category=graphic-design&tab=creators')
    expect(canonicalTabQuery({ category: 'wedding-photography', city: 'atlanta' })).toContain(
      'tab=creators'
    )
  })

  it('leaves a place, a picked tab and a Creators link alone', () => {
    expect(canonicalTabQuery({ category: 'printing-signage' })).toBeNull()
    expect(canonicalTabQuery({ tab: 'creators', category: 'graphic-design' })).toBeNull()
  })

  it('?type=creative opens Creators', () => {
    expect(legacyTypeTab('creative')).toBe('creators')
    expect(canonicalTabQuery({ type: 'creative' })).toBe('?tab=creators')
  })

  it('a card chip for a craft opens Creators straight away', () => {
    expect(categoryFilterHref({ slug: 'graphic-design' })).toBe(
      '/discover?tab=creators&category=graphic-design'
    )
    expect(categoryFilterHref({ slug: 'bakeries' })).toBe('/discover?category=bakeries')
  })
})

describe('the Quick Bar and All Filters', () => {
  it('Creators row lists the crafts, with Photography as one pill', () => {
    const slugs = categoryRows(CATS, { tab: 'creators', activeSlug: null }).row.map((c) => c.slug)
    expect(slugs).toEqual(
      expect.arrayContaining(['photography-videography', 'graphic-design', 'musicians-singers', 'podcasters'])
    )
    expect(slugs).not.toContain('wedding-photography')
    expect(slugs).not.toContain('creators-influencers')
    expect(slugs).not.toContain('printing-signage')
  })

  it('Businesses row has no Creator group, and Creative & Media keeps only its places', () => {
    const { row: groups } = categoryRows(CATS, { tab: 'businesses', activeSlug: null })
    expect(groups.map((c) => c.slug)).not.toContain('photography-videography')
    expect(groups.map((c) => c.slug)).not.toContain('creators-influencers')
    const { subs } = categoryRows(CATS, { tab: 'businesses', activeSlug: 'creative-media' })
    expect(subs.map((c) => c.slug)).toEqual(['printing-signage'])
  })

  it('the tree on each tab', () => {
    const biz = treeCategories(CATS, 'businesses').map((c) => c.slug)
    expect(biz).not.toContain('graphic-design')
    expect(biz).not.toContain('wedding-photography')
    expect(biz).toContain('printing-signage')
    const creators = treeCategories(CATS, 'creators')
    // A craft whose group stays on Businesses is lifted to the top.
    expect(creators.find((c) => c.slug === 'graphic-design')?.parent_id).toBeNull()
    expect(creators.find((c) => c.slug === 'wedding-photography')?.parent_id).toBe('pv')
  })
})

describe('the map chips count crafts as Creators', () => {
  const pin = (id: string, entityType: string, categorySlug: string | null) =>
    ({ id, entityType, categorySlug }) as unknown as MapListing

  it('a photographer pin is a Creator, a printer stays a Business', () => {
    expect(mapListingKind(pin('a', 'business', 'wedding-photography'))).toBe('creator')
    expect(mapListingKind(pin('b', 'business', 'printing-signage'))).toBe('business')
    expect(mapListingKind(pin('c', 'event', 'musicians-singers'))).toBe('event')
    const all = [pin('a', 'business', 'graphic-design'), pin('b', 'restaurant', 'bakeries'), pin('c', 'creator', null)]
    expect(filterListings(all, { ...NO_FILTERS, entityType: 'creator' }).map((l) => l.id)).toEqual(['a', 'c'])
    expect(filterListings(all, { ...NO_FILTERS, entityType: 'business' }).map((l) => l.id)).toEqual(['b'])
  })

  it('the map has Discover’s own tabs (ticket 348)', () => {
    const bar = read('components/map/MapTopBar.tsx')
    expect(bar).toContain('<DiscoverTabs')
    expect(bar).toContain('basePath="/map"')
  })
})

describe('the home doors count what their click shows', () => {
  const ROWS: DoorRow[] = [
    row('bakery', 'restaurant', 'physical'), // Brick
    row('bakery', 'business', 'virtual'), // Products
    row('print', 'business', 'hybrid'), // Brick + Products
    row('gd', 'business', 'virtual'), // a designer: Creatives only
    row('wed', 'business', 'physical'), // a photographer: Creatives only
    row('pod', 'creator', 'virtual'), // Creatives
    row(null, 'creator', 'virtual'), // a creator page with no category
    row('law', 'professional', 'physical'), // Brick + Professionals
    row('food', 'event', 'physical'), // Events only
    row('food', 'job', 'physical'), // nowhere on the doors
  ]
  const doors = { brick: BRICK_DOOR_VALUES, products: PRODUCTS_DOOR_VALUES }

  it('each door', () => {
    expect(homeDoorCounts(ROWS, CATS, doors)).toEqual({
      brick: 3,
      products: 2,
      professionals: 1,
      creatives: 4,
      events: 1,
    })
  })

  it('a photographer never counts on a Businesses door', () => {
    const photographer = [row('wed', 'business', 'hybrid')]
    const counts = homeDoorCounts(photographer, CATS, doors)
    expect(counts.brick).toBe(0)
    expect(counts.products).toBe(0)
    expect(counts.creatives).toBe(1)
  })

  it('an event or job under a craft is not a Creative (the Creators cards drop them)', () => {
    const counts = homeDoorCounts([row('wed', 'event'), row('gd', 'job'), row('gd')], CATS, doors)
    expect(counts.creatives).toBe(1)
    expect(counts.events).toBe(1)
    const src = read('lib/listings/query.ts')
    expect(src).toMatch(/params\.type === 'creator' && \(kind === 'event' \|\| kind === 'job'\)/)
  })

  it('with no category tree the Businesses doors fall back to entity_type business', () => {
    const counts = homeDoorCounts([row(null, 'business', 'physical'), row(null, 'restaurant')], [], doors)
    expect(counts.brick).toBe(1)
  })

  it('the doors link where they count', () => {
    const src = read('components/home/TheAvenues.tsx')
    expect(src).toContain("href: '/discover?tab=creators'")
    expect(src).toContain("href: '/discover?tab=events'")
    expect(src).toContain("href: '/discover?type=professional'")
    expect(src).not.toContain('/discover?type=creative')
  })
})

describe('the home category tiles count what their tab shows', () => {
  it('a Creator group counts everything in it; any other group only its places', () => {
    const rows: DoorRow[] = [
      row('wed'),
      row('pv'),
      row('gd'),
      row('ms'),
      row('print'),
      row('bakery'),
      row('bakery'),
      row('food', 'event'),
      row('pod', 'creator'),
    ]
    const tiles = homeCategoryTiles(rows, CATS)
    // Ties keep the tree's order.
    expect(tiles).toEqual([
      { name: 'Food & Dining', slug: 'food-dining', count: 2 },
      { name: 'Photography & Videography', slug: 'photography-videography', count: 2 },
      // Graphic Design and Musicians & Singers are on Creators; this tile opens Businesses.
      { name: 'Creative & Media', slug: 'creative-media', count: 1 },
      { name: 'Creators & Influencers', slug: 'creators-influencers', count: 1 },
    ])
  })

  it('leaves out inactive groups and empty tiles', () => {
    const tiles = homeCategoryTiles([row('old')], CATS)
    expect(tiles).toEqual([])
  })

  it('a tile link opens the tab it was counted for', () => {
    expect(canonicalTabQuery({ category: 'photography-videography' })).toContain('tab=creators')
    expect(canonicalTabQuery({ category: 'creators-influencers' })).toContain('tab=creators')
    expect(canonicalTabQuery({ category: 'creative-media' })).toBeNull()
  })
})

describe('the pointer on Businesses', () => {
  it('singular and plural, Title Case', () => {
    expect(creatorsPointerLabel(1)).toBe('1 Match in Creators')
    expect(creatorsPointerLabel(9)).toBe('9 Matches in Creators')
  })

  it('links to the same search on Creators', () => {
    const html = renderToStaticMarkup(
      createElement(CreatorsPointer, {
        count: 3,
        basePath: '/discover',
        params: { q: 'photographer', city: 'atlanta', category: 'food-dining' },
      })
    )
    expect(html).toContain('3 Matches in Creators')
    expect(html).toContain('href="/discover?tab=creators&amp;q=photographer&amp;city=atlanta"')
  })

  it('shows nothing at 0 or with no search words', () => {
    const none = (count: number, params: Record<string, string>) =>
      renderToStaticMarkup(createElement(CreatorsPointer, { count, basePath: '/discover', params }))
    expect(none(0, { q: 'photographer' })).toBe('')
    expect(none(4, {})).toBe('')
  })

  it('both Discover pages ask for it on Businesses only', () => {
    for (const p of [
      'app/(public)/discover/(index)/page.tsx',
      'app/(public)/discover/[citySlug]/page.tsx',
    ]) {
      const src = read(p)
      expect(src).toContain("tab === 'businesses' ? countCreatorMatches(listingParams) : Promise.resolve(0)")
      expect(src).toMatch(/tab === 'businesses' && \(\s*<CreatorsPointer count=\{creatorMatches\}/)
    }
  })
})

describe('the two new subcategories', () => {
  const seed = read('supabase/seed.sql')
  const migration = read('supabase/migrations/20261219000000_creator_crafts.sql')

  it('are in seed.sql under Creative & Media with the migration’s ids', () => {
    for (const [id, name, slug] of [
      ['c0000002-0006-0000-0000-000000000011', 'Musicians & Singers', 'musicians-singers'],
      ['c0000002-0006-0000-0000-000000000012', 'Dancers & Choreographers', 'dancers-choreographers'],
    ]) {
      expect(seed).toMatch(
        new RegExp(`\\('${id}',\\s*'${name}',\\s*'${slug}',\\s*'c0000001-0000-0000-0000-000000000006'`)
      )
      expect(migration).toContain(`'${id}', '${name}'`)
      expect(migration).toContain(`'${slug}'`)
    }
  })

  it('every Creators link slug exists in seed.sql', () => {
    for (const slug of CREATOR_TAB_LINK_SLUGS) expect(seed, slug).toContain(`'${slug}'`)
  })
})
