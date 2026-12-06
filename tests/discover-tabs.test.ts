// =============================================================================
// Ticket 322: One List. Businesses · Creators · Events
// =============================================================================
// [Decision — founder, 2026-12-06] Discover has three tabs. Businesses is
// sorted by Category and How You Get It, Creators and Events are their own
// tabs, and every old `?type=` link keeps working. These tests pin the pure
// pieces (kind, tab parsing, the canonical redirect, the query the tab asks
// for, the tab links) and the call sites that cannot run under node.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, it, expect } from 'vitest'

import {
  DISCOVER_TABS,
  legacyTypeTab,
  listingKind,
  parseDiscoverTab,
  tabEntityType,
  tabMeta,
} from '@/lib/listings/kind'
import {
  canonicalDiscoverQuery,
  canonicalTabQuery,
  parseDiscoverParams,
} from '@/lib/listings/discover-params'
import { tabHref } from '@/lib/listings/tabHref'
import {
  BUSINESSES_TAB_TYPE,
  businessesCategoryIds,
  type CategoryNode,
} from '@/lib/listings/type-shortcuts'
import { resolveFacetParams } from '@/lib/listings/facets'
import { COLLECTION_TYPES } from '@/components/discovery/facetConstants'
import { filterListings, NO_FILTERS } from '@/lib/map/filterListings'
import type { MapListing } from '@/lib/map/types'

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8')

describe('listingKind', () => {
  it('reads creator, event and job from the type and calls everything else a Business', () => {
    expect(listingKind('creator')).toBe('creator')
    expect(listingKind('event')).toBe('event')
    expect(listingKind('job')).toBe('job')
    for (const t of ['business', 'restaurant', 'service_provider', 'professional', 'creative', 'vendor'])
      expect(listingKind(t)).toBe('business')
    expect(listingKind(null)).toBe('business')
    expect(listingKind('something-new')).toBe('business')
  })
})

describe('the three tabs', () => {
  it('are Businesses, Creators and Events, in that order', () => {
    expect(DISCOVER_TABS.map((t) => t.label)).toEqual(['Businesses', 'Creators', 'Events'])
    expect(DISCOVER_TABS.map((t) => t.searchLabel)).toEqual([
      'Search Businesses',
      'Search Creators',
      'Search Events',
    ])
    expect(tabMeta('events').kind).toBe('event')
  })

  it('reads ?tab= leniently: anything unknown is Businesses', () => {
    expect(parseDiscoverTab('creators')).toBe('creators')
    expect(parseDiscoverTab('events')).toBe('events')
    expect(parseDiscoverTab(['events', 'creators'])).toBe('events')
    expect(parseDiscoverTab(undefined)).toBe('businesses')
    expect(parseDiscoverTab('Events')).toBe('businesses')
    expect(parseDiscoverTab('jobs')).toBe('businesses')
  })

  it('asks the search for one type only on Creators and Events', () => {
    expect(tabEntityType('businesses')).toBeUndefined()
    expect(tabEntityType('creators')).toBe('creator')
    expect(tabEntityType('events')).toBe('event')
  })

  it('maps old ?type= values to a tab, and leaves collections alone', () => {
    expect(legacyTypeTab('creator')).toBe('creators')
    // Ticket 326: the crafts Creatives stood for live on Creators now.
    expect(legacyTypeTab('creative')).toBe('creators')
    expect(legacyTypeTab('event')).toBe('events')
    expect(legacyTypeTab('business')).toBe('businesses')
    for (const t of ['restaurant', 'service_provider', 'professional', 'vendor', 'job'])
      expect(legacyTypeTab(t)).toBeNull()
    expect(legacyTypeTab(undefined)).toBeNull()
  })
})

describe('canonicalTabQuery: old links land on the right tab (a real 307 in proxy.ts)', () => {
  it('leaves a canonical URL alone', () => {
    expect(canonicalTabQuery({})).toBeNull()
    expect(canonicalTabQuery({ tab: 'creators' })).toBeNull()
    expect(canonicalTabQuery({ tab: 'events', q: 'market' })).toBeNull()
    expect(canonicalTabQuery({ type: 'professional' })).toBeNull()
    expect(canonicalTabQuery({ type: 'professional', location_type: 'physical,hybrid' })).toBeNull()
  })

  it('sends ?type=creator to the Creators tab and ?type=event to Events', () => {
    expect(canonicalTabQuery({ type: 'creator' })).toBe('?tab=creators')
    expect(canonicalTabQuery({ type: 'event', city: 'atlanta' })).toBe('?city=atlanta&tab=events')
  })

  it('sends ?type=business to the bare Businesses tab', () => {
    expect(canonicalTabQuery({ type: 'business' })).toBe('')
    expect(canonicalTabQuery({ type: 'business', q: 'tacos' })).toBe('?q=tacos')
  })

  it('drops tab=businesses and an unknown tab from the URL', () => {
    expect(canonicalTabQuery({ tab: 'businesses' })).toBe('')
    expect(canonicalTabQuery({ tab: 'nonsense', q: 'hair' })).toBe('?q=hair')
  })

  it('drops a collection chip left over on Creators or Events', () => {
    expect(canonicalTabQuery({ tab: 'creators', type: 'professional' })).toBe('?tab=creators')
  })

  it('keeps the page number', () => {
    expect(canonicalTabQuery({ type: 'creator', page: '2' })).toBe('?tab=creators&page=2')
  })

  it('is stable: the redirect target is itself canonical', () => {
    for (const p of [
      { type: 'creator' },
      { type: 'event', q: 'x' },
      { tab: 'businesses', type: 'business' },
      { tab: 'creators', type: 'vendor' },
    ]) {
      const once = canonicalTabQuery(p)!
      expect(canonicalTabQuery(Object.fromEntries(new URLSearchParams(once)))).toBeNull()
    }
  })

  it('canonicalDiscoverQuery applies the open-now fix and the tab fix together', () => {
    expect(canonicalDiscoverQuery({ open: 'now', type: 'creator' })).toBe('?open_now=1&tab=creators')
    expect(canonicalDiscoverQuery({ open: 'now' })).toBe('?open_now=1')
    expect(canonicalDiscoverQuery({ type: 'event' })).toBe('?tab=events')
    expect(canonicalDiscoverQuery({ q: 'x' })).toBeNull()
  })
})

describe('parseDiscoverParams with tabs', () => {
  it('Businesses asks for business rows only, with no type of its own', () => {
    const r = parseDiscoverParams({}, { tabs: true })
    expect(r.type).toBeUndefined()
    expect(r.businessesOnly).toBe(true)
  })

  it('a collection chip on Businesses stays the type', () => {
    const r = parseDiscoverParams({ type: 'professional' }, { tabs: true })
    expect(r.type).toBe('professional')
    expect(r.businessesOnly).toBe(true)
  })

  it('Creators and Events ask for their own type and nothing else', () => {
    expect(parseDiscoverParams({ tab: 'creators' }, { tabs: true })).toMatchObject({ type: 'creator' })
    expect(parseDiscoverParams({ tab: 'events', type: 'vendor' }, { tabs: true }).type).toBe('event')
    expect(parseDiscoverParams({ tab: 'events' }, { tabs: true }).businessesOnly).toBeUndefined()
  })

  it('an old ?type=creator never reaches the search as a chip on Businesses', () => {
    // proxy.ts redirects it first; this is the backstop if it ever runs unredirected.
    expect(parseDiscoverParams({ type: 'creator' }, { tabs: true }).type).toBeUndefined()
  })

  it('/search has no tabs and is unchanged', () => {
    const r = parseDiscoverParams({ type: 'creator' })
    expect(r.type).toBe('creator')
    expect(r.businessesOnly).toBeUndefined()
  })
})

describe('tabHref', () => {
  it('keeps the words, the city and Near Me, and drops the filters of the tab left', () => {
    const params = {
      q: 'soul food',
      city: 'atlanta',
      lat: '33.7',
      lng: '-84.4',
      radius: '10',
      type: 'restaurant',
      category: 'food-dining',
      location_type: 'physical,hybrid',
      page: '3',
    }
    expect(tabHref('/discover', 'events', params)).toBe(
      '/discover?tab=events&q=soul+food&city=atlanta&lat=33.7&lng=-84.4&radius=10'
    )
    expect(tabHref('/discover', 'businesses', params)).toBe(
      '/discover?q=soul+food&city=atlanta&lat=33.7&lng=-84.4&radius=10'
    )
  })

  it('is the bare path for Businesses with nothing kept', () => {
    expect(tabHref('/discover/atlanta', 'businesses', { type: 'vendor' })).toBe('/discover/atlanta')
    expect(tabHref('/discover/atlanta', 'creators', {})).toBe('/discover/atlanta?tab=creators')
  })
})

describe('the Businesses tab search (lib/listings/facets.ts businessesOnly)', () => {
  const CATS: CategoryNode[] = [
    { id: 'food', slug: 'food-dining', parent_id: null },
    { id: 'bakery', slug: 'bakeries', parent_id: 'food' },
    { id: 'creators', slug: 'creators-influencers', parent_id: null },
    { id: 'podcasters', slug: 'podcasters', parent_id: 'creators' },
    { id: 'events', slug: 'events-entertainment', parent_id: null },
  ]

  it('every category except the Creators group and its subcategories', () => {
    expect(businessesCategoryIds(CATS)).toEqual(['food', 'bakery', 'events'])
  })

  const stub = {
    from: () => ({ select: async () => ({ data: CATS }) }),
  } as unknown as Parameters<typeof resolveFacetParams>[0]

  // Ticket 326: matched by category alone. With 'business' a business-typed
  // photographer would match on entity_type and land on Businesses too.
  it('sends the by-category sentinel plus every business category', async () => {
    const { params } = await resolveFacetParams(stub, { businessesOnly: true })
    expect(params.p_entity_type).toBe(BUSINESSES_TAB_TYPE)
    expect(params.p_type_category_ids).toEqual(['food', 'bakery', 'events'])
  })

  it('a collection chip wins over the tab', async () => {
    const { params } = await resolveFacetParams(stub, { businessesOnly: true, type: 'vendor' })
    expect(params.p_entity_type).toBe('vendor')
  })

  it('without the tab nothing changes', async () => {
    const { params } = await resolveFacetParams(stub, {})
    expect(params.p_entity_type).toBeNull()
  })

  it('query.ts drops creator, event and job rows from the tab, sponsored slots included', () => {
    const src = read('lib/listings/query.ts')
    // Ticket 326: and every row filed under a Creators-tab category.
    expect(src).toContain(
      "(listingKind(entityType) !== 'business' || (!!categoryId && creatorCats.has(categoryId)))"
    )
    expect(src).toContain('if (!offTab(raw.entity_type, raw.category_id)) byId.set(raw.id, mapRow(raw))')
    expect(src).toContain('if (offTab(raw.entity_type, raw.category_id)) continue')
  })
})

describe('the Type filter lists collections only', () => {
  it('has no Businesses, Creators, Creatives or Events option', () => {
    const values = COLLECTION_TYPES.map((t) => t.value)
    expect(values).not.toContain('business')
    expect(values).not.toContain('creator')
    // Ticket 326: Creatives went to the Creators tab.
    expect(values).not.toContain('creative')
    expect(values).not.toContain('event')
    expect(values).toEqual(
      expect.arrayContaining(['restaurant', 'service_provider', 'professional', 'vendor'])
    )
  })
})

describe('the map chips are the same three kinds', () => {
  const listing = (id: string, entityType: string) => ({ id, entityType }) as unknown as MapListing

  it('a restaurant is a Business and a creator page is a Creator', () => {
    const all = [listing('a', 'business'), listing('b', 'restaurant'), listing('c', 'creator')]
    expect(filterListings(all, { ...NO_FILTERS, entityType: 'business' }).map((l) => l.id)).toEqual([
      'a',
      'b',
    ])
    expect(filterListings(all, { ...NO_FILTERS, entityType: 'creator' }).map((l) => l.id)).toEqual(['c'])
  })
})

describe('call sites (source contract)', () => {
  const PAGES = ['app/(public)/discover/(index)/page.tsx', 'app/(public)/discover/[citySlug]/page.tsx']

  for (const file of PAGES) {
    it(`${file} searches with tabs and shows the tab row`, () => {
      const src = read(file)
      expect(src).toContain('tabs: true')
      expect(src).toContain('<DiscoverTabs')
      expect(src).toContain('<TabEmptyState')
    })
  }

  it('proxy.ts redirects old links on /discover and on a city page', () => {
    const src = read('proxy.ts')
    expect(src).toContain('canonicalDiscoverQuery(Object.fromEntries(request.nextUrl.searchParams))')
    expect(src).toContain('canonicalTabQuery(Object.fromEntries(request.nextUrl.searchParams))')
    expect(src).toMatch(/\/\^\\\/discover\\\/\[\^\/\]\+\$\//)
  })

  it('the home doors keep their six names and point at the new places', () => {
    const src = read('components/home/TheAvenues.tsx')
    for (const label of ['Brick & Mortar', 'Products & Services', 'Professionals', 'Creatives', 'Events', 'Jobs'])
      expect(src).toContain(`label: '${label}'`)
    expect(src).toContain("href: '/discover?tab=events'")
    expect(src).toContain("href: '/discover?type=professional'")
    expect(src).not.toContain('/discover?type=business')
    expect(src).not.toContain('/discover?type=event')
  })

  it('the hero Professionals chip opens the collection', () => {
    expect(read('components/home/HomeHero.tsx')).toContain(
      "{ label: 'Professionals', href: '/discover?type=professional' }"
    )
  })
})

describe('"What Are You Adding?" on /add-business', () => {
  const page = read('app/add-business/page.tsx')
  const chooser = read('app/add-business/_components/AddChooser.tsx')

  it('opens on the chooser unless the link already says which kind', () => {
    expect(page).toContain("as === 'business' || as === 'creator'")
    expect(page).toContain('What Are You Adding?')
    expect(page).toContain('Pick one. You can add more pages later.')
  })

  it('offers a Business, a Creator Page and, while posting is open, an Event', () => {
    expect(chooser).toContain("href: '/add-business?as=business'")
    expect(chooser).toContain("href: '/add-business?as=creator'")
    expect(chooser).toContain("href: '/add-event'")
    expect(chooser).toContain("badge: 'Most People Pick This'")
    expect(chooser).toContain("badge: 'Growth and Up'")
    expect(page).toContain("showEvent={isFeatureEnabled('postingSubmissions')}")
  })

  it('signs in back to the same step', () => {
    expect(page).toContain('`/add-business?as=${mode}`')
    expect(page).toContain("'/sign-in?next=/add-business'")
  })
})

describe('Event Services & Entertainment (display name only)', () => {
  it('the migration renames by slug and records its way back', () => {
    const sql = read('supabase/migrations/20261218000000_event_services_rename.sql')
    expect(sql).toContain("SET name = 'Event Services & Entertainment'")
    expect(sql).toContain("WHERE slug = 'events-entertainment'")
    expect(sql).toMatch(/Rollback \(DOWN\):[\s\S]*SET name = 'Events & Entertainment'/)
    expect(sql).not.toMatch(/SET\s+slug/i)
  })

  it('the seed and the onboarding interest use the new name', () => {
    expect(read('supabase/seed.sql')).toContain("'Event Services & Entertainment', 'events-entertainment'")
    expect(read('lib/onboarding/interests.ts')).toContain(
      "{ slug: 'events-entertainment', label: 'Event Services & Entertainment' }"
    )
  })
})
