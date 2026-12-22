// =============================================================================
// Ticket 323: Discover Quick Bar
// =============================================================================
// [Decision - founder, 2026-12-06] Discover layout A, the Quick Bar: All
// Filters pinned left, each tab's own quick filters, a sideways category row,
// chips only for picks, Sort with How Ranking Works inside it, no sidebar, a
// one-line title where the photo banner was. These tests pin the rules with
// no DOM (lib/listings/quickBar.ts) and the call sites that cannot run under
// node. The phone height budget is checked on Preview, not here.
// =============================================================================

import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, it, expect } from 'vitest'

import {
  ALL_FILTER_KEYS,
  CREATOR_MENU_GROUPS,
  allFiltersCount,
  barShown,
  categoryOnBar,
  categoryRows,
  creatorMenuSlugs,
  resultsLabel,
  sortLabel,
  tabGroups,
  treeCategories,
} from '@/lib/listings/quickBar'
import { FACET_KEYS } from '@/components/discovery/useFacetParams'
import { discoverTitle, bannerPhotoFor } from '@/components/discovery/DiscoverBanner'

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8')

const cat = (id: string, slug: string, parent_id: string | null = null, name = slug) => ({
  id,
  slug,
  name,
  parent_id,
})

// A small tree in the seed's shape: three Businesses groups (two of them
// Professionals), the Creators & Influencers group, and children.
const CATS = [
  cat('food', 'food-dining', null, 'Food & Dining'),
  cat('bbq', 'bbq', 'food', 'BBQ'),
  cat('bakery', 'bakeries', 'food', 'Bakeries'),
  cat('legal', 'legal-financial', null, 'Legal & Financial'),
  cat('lawyer', 'lawyers', 'legal', 'Lawyers'),
  cat('health', 'healthcare', null, 'Healthcare'),
  cat('creators', 'creators-influencers', null, 'Creators & Influencers'),
  cat('pod', 'podcasters', 'creators', 'Podcasters'),
  cat('stream', 'streamers', 'creators', 'Streamers'),
]
const names = (rows: { name: string }[]) => rows.map((c) => c.name)

describe('categoryRows', () => {
  it('Businesses: every group but Creators & Influencers, A to Z without counts', () => {
    const r = categoryRows(CATS, { tab: 'businesses', activeSlug: null })
    expect(names(r.row)).toEqual(['Food & Dining', 'Healthcare', 'Legal & Financial'])
    expect(r.activeGroup).toBeNull()
    expect(r.subs).toEqual([])
  })

  it('Businesses: busiest first, and a group with nothing in it hides', () => {
    const counts = { 'food-dining': 3, healthcare: 9, 'legal-financial': 0 }
    const r = categoryRows(CATS, { tab: 'businesses', activeSlug: null, counts })
    expect(names(r.row)).toEqual(['Healthcare', 'Food & Dining'])
  })

  it('a picked group opens its subcategories; a picked sub keeps its group pressed', () => {
    const g = categoryRows(CATS, { tab: 'businesses', activeSlug: 'food-dining' })
    expect(g.activeGroup?.slug).toBe('food-dining')
    expect(names(g.subs)).toEqual(['Bakeries', 'BBQ'])
    const s = categoryRows(CATS, { tab: 'businesses', activeSlug: 'bbq' })
    expect(s.activeGroup?.slug).toBe('food-dining')
  })

  it('a pick always shows, even at a count of 0', () => {
    const counts = { 'food-dining': 0, bbq: 0, bakeries: 4 }
    const r = categoryRows(CATS, { tab: 'businesses', activeSlug: 'bbq', counts })
    expect(names(r.row)).toContain('Food & Dining')
    expect(names(r.subs)).toEqual(['Bakeries', 'BBQ'])
  })

  it('the Professionals door narrows the row to its own groups', () => {
    const r = categoryRows(CATS, { tab: 'businesses', activeSlug: null, type: 'professional' })
    expect(names(r.row)).toEqual(['Healthcare', 'Legal & Financial'])
  })

  it('a picked group outside the door still shows, first, so it can be cleared', () => {
    const r = categoryRows(CATS, { tab: 'businesses', activeSlug: 'bbq', type: 'professional' })
    expect(names(r.row)[0]).toBe('Food & Dining')
  })

  it('Creators: the creator kinds in one row; Events: no row', () => {
    expect(names(categoryRows(CATS, { tab: 'creators', activeSlug: null }).row)).toEqual([
      'Podcasters',
      'Streamers',
    ])
    expect(categoryRows(CATS, { tab: 'events', activeSlug: null }).row).toEqual([])
  })
})

describe('categoryOnBar', () => {
  it('true when the rows show the pick, false for one they cannot show', () => {
    expect(categoryOnBar(CATS, { tab: 'businesses', activeSlug: 'bbq' })).toBe(true)
    expect(categoryOnBar(CATS, { tab: 'creators', activeSlug: 'podcasters' })).toBe(true)
    expect(categoryOnBar(CATS, { tab: 'creators', activeSlug: 'bbq' })).toBe(false)
    expect(categoryOnBar(CATS, { tab: 'events', activeSlug: 'bbq' })).toBe(false)
    expect(categoryOnBar(CATS, { tab: 'businesses', activeSlug: null })).toBe(false)
  })
})

describe('barShown (chips only for picks)', () => {
  it('Businesses: Near Me, Open Now, How You Get It and the category get no chip', () => {
    expect(barShown('businesses', { locationTypes: [] }).keys).toEqual([
      'location',
      'open_now',
      'location_type',
      'category',
    ])
  })

  it('a category the rows cannot show keeps its chip', () => {
    expect(barShown('creators', { locationTypes: [], categoryOnBar: false }).keys).not.toContain(
      'category'
    )
  })

  it('Creators: Partnerships, and the Niche and Platform values, get no chip', () => {
    const s = barShown('creators', { locationTypes: [], creatorAttrSlugs: ['beauty', 'tiktok'] })
    expect(s.keys).toEqual(['location', 'partners', 'category'])
    expect(s.attrs).toEqual(['beauty', 'tiktok'])
  })

  it('Events: Online is a button, but an old non-online location type keeps its chip', () => {
    expect(barShown('events', { locationTypes: ['virtual', 'national', 'hybrid'] }).keys).toContain(
      'location_type'
    )
    expect(barShown('events', { locationTypes: ['physical'] }).keys).toEqual(['location'])
  })
})

describe('creatorMenuSlugs', () => {
  it('collects the values of the Niche and Platform groups only', () => {
    const groups = [
      { slug: CREATOR_MENU_GROUPS.niche, values: [{ slug: 'beauty' }] },
      { slug: CREATOR_MENU_GROUPS.platform, values: [{ slug: 'tiktok' }, { slug: 'youtube' }] },
      { slug: 'audience-size', values: [{ slug: '10k-plus' }] },
    ]
    expect(creatorMenuSlugs(groups)).toEqual(['beauty', 'tiktok', 'youtube'])
  })
})

describe('allFiltersCount', () => {
  const from = (q: string) => {
    const p = new URLSearchParams(q)
    return (k: string) => p.get(k)
  }

  it('counts the same keys the filters clear', () => {
    expect([...ALL_FILTER_KEYS].sort()).toEqual([...FACET_KEYS].sort())
  })

  it('counts each value once, How You Get It once per word, Near Me once', () => {
    expect(allFiltersCount(from(''), { hasLocation: false })).toBe(0)
    expect(allFiltersCount(from('q=hair&sort=newest'), { hasLocation: false })).toBe(0)
    expect(allFiltersCount(from('price=$,$$&open_now=1'), { hasLocation: false })).toBe(3)
    // Online & Shipped is three stored values and one word.
    expect(
      allFiltersCount(from('location_type=virtual,national,hybrid'), { hasLocation: false })
    ).toBe(1)
    expect(allFiltersCount(from('category=bbq'), { hasLocation: true })).toBe(2)
  })

  it('a city page does not count the city it is', () => {
    expect(allFiltersCount(from('city=atlanta'), { hasLocation: false, hideCity: true })).toBe(0)
    expect(allFiltersCount(from('city=atlanta'), { hasLocation: false })).toBe(1)
  })
})

describe('resultsLabel and sortLabel', () => {
  it('reads "N Results", "1 Result", and "N Upcoming" on Events', () => {
    expect(resultsLabel(1312)).toBe('1,312 Results')
    expect(resultsLabel(1)).toBe('1 Result')
    expect(resultsLabel(0)).toBe('0 Results')
    expect(resultsLabel(23, 'events')).toBe('23 Upcoming')
  })

  it('calls relevance Best Match', () => {
    expect(sortLabel('relevance', 'Relevance')).toBe('Best Match')
    expect(sortLabel('newest', 'Newest')).toBe('Newest')
  })
})

describe('treeCategories and tabGroups (All Filters per tab)', () => {
  it('Businesses leaves Creators & Influencers out; Creators lists only it; Events lists all', () => {
    expect(names(treeCategories(CATS, 'businesses'))).not.toContain('Podcasters')
    expect(names(treeCategories(CATS, 'businesses'))).not.toContain('Creators & Influencers')
    expect(names(treeCategories(CATS, 'creators'))).toEqual([
      'Creators & Influencers',
      'Podcasters',
      'Streamers',
    ])
    expect(treeCategories(CATS, 'events')).toHaveLength(CATS.length)
  })

  it('a group scoped to creators shows on Creators only, unless a value is picked', () => {
    const groups = [
      { slug: 'amenities', applies_to: [], values: [{ slug: 'wifi' }] },
      { slug: 'creator-niche', applies_to: ['creator'], values: [{ slug: 'beauty' }] },
    ]
    expect(tabGroups(groups, 'businesses', []).map((g) => g.slug)).toEqual(['amenities'])
    expect(tabGroups(groups, 'creators', []).map((g) => g.slug)).toEqual([
      'amenities',
      'creator-niche',
    ])
    expect(tabGroups(groups, 'businesses', ['beauty']).map((g) => g.slug)).toEqual([
      'amenities',
      'creator-niche',
    ])
  })
})

describe('the one-line title', () => {
  it('names the door or tab, else Discover; the home tiles keep their photos', () => {
    expect(discoverTitle(null)).toBe('Discover')
    expect(discoverTitle('professional')).toBe('Professionals')
    expect(discoverTitle('creator')).toBe('Creators')
    expect(discoverTitle('event')).toBe('Events')
    expect(discoverTitle('nonsense')).toBe('Discover')
    expect(bannerPhotoFor('restaurant')).toMatch(/restaurants\.webp$/)
    expect(read('components/discovery/DiscoverBanner.tsx')).not.toContain('export function DiscoverBanner')
  })
})

describe('call sites', () => {
  const pages = ['app/(public)/discover/(index)/page.tsx', 'app/(public)/discover/[citySlug]/page.tsx']

  it('both Discover pages use the Quick Bar, with no sidebar and no banner', () => {
    for (const file of pages) {
      const src = read(file)
      expect(src, file).toContain('<QuickBar')
      // `exact` holds the real bar's height on the index page, only with For You on (ticket 443).
      expect(src, file).toMatch(/<QuickBarSkeleton tab=\{tab\} refresh=\{refresh\}( exact=\{forYou\} categories=\{categories\})? \/>/)
      // `byDate` is the index page's, for Events in date order (ticket 446).
      expect(src, file).toMatch(/controls=\{<SortMenu refresh=\{refresh\}( byDate=\{[^}]+\})? \/>\}/)
      expect(src, file).toContain('hideKeys={shown.keys}')
      expect(src, file).toContain('hideAttrs={shown.attrs}')
      expect(src, file).not.toContain('<FacetSidebar')
      expect(src, file).not.toContain('MobileFilterSheet')
      expect(src, file).not.toContain('SortDropdown')
      expect(src, file).not.toContain('<DiscoverBanner')
      expect(src, file).toContain('searchLabel')
    }
    expect(read(pages[1]!)).toContain('hideCityFilter')
  })

  it('the old sidebar parts are gone', () => {
    for (const gone of [
      'components/discovery/MobileFilterSheet.tsx',
      'components/discovery/SortDropdown.tsx',
      'components/discovery/MoreFilters.tsx',
      'components/discovery/moreFiltersCount.ts',
    ])
      expect(existsSync(resolve(process.cwd(), gone)), gone).toBe(false)
  })

  it('How Ranking Works sits in the Sort menu on Discover and beside the count elsewhere', () => {
    expect(read('components/discovery/SortMenu.tsx')).toContain('href="/how-ranking-works"')
    const grid = read('components/discovery/DiscoveryGrid.tsx')
    expect(grid).toContain(') : controls ? (')
    expect(grid).toContain('href="/how-ranking-works"')
  })

  it('All Filters is a bottom sheet on phones, a right panel on desktop, with Show N Results', () => {
    const src = read('components/discovery/AllFiltersSheet.tsx')
    expect(src).toContain("side={isDesktop ? 'right' : 'bottom'}")
    expect(src).toContain('Show {resultsLabel(total)}')
    expect(src).toContain('allFiltersCount(')
  })

  it('the tour anchors stay', () => {
    expect(read('components/discovery/DiscoveryGrid.tsx')).toContain(
      '<section aria-label="Discovery results">'
    )
    expect(read('components/discovery/SearchBar.tsx')).toContain('id="discovery-search"')
  })
})
