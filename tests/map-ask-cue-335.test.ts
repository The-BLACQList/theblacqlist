// =============================================================================
// Ticket 335: Ask Cue on the map (founder 2026-12-08)
// =============================================================================
// Founder: "I want the Ask Cue button to sit beside, to the left of the
// location button" and "when a user asks cue and is on the map, the map page
// should move, act with cue's search."
// Picks: the map frames Cue's businesses and shows only them, with a Show All
// chip; on a phone Cue stays open with a See on Map button.
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, it, expect } from 'vitest'

import type { AssistantCard, CueReply } from '@/lib/ai/assistant-limits'
import { cueMapPicks } from '@/lib/map/cuePicks'
import { NO_FILTERS, activeFilterCount, filterListings } from '@/lib/map/filterListings'
import type { MapListing } from '@/lib/map/types'

const ROOT = path.resolve(__dirname, '..')
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8')

function listing(id: string): MapListing {
  return {
    id,
    name: id,
    entityType: 'business',
    href: `/b/${id}`,
    category: 'Beauty',
    categorySlug: 'beauty',
    citySlug: 'atlanta-ga',
    cityName: 'Atlanta',
    street: null,
    state: null,
    zip: null,
    trustTier: 'claimed',
    logoSrc: null,
    logoPin: false,
    ownershipLabel: 'black_owned',
    avgRating: null,
    reviewCount: 0,
    isFeatured: false,
    isSponsored: false,
    priceRange: null,
    hours: null,
    coverSrc: null,
    lat: 33.75,
    lng: -84.39,
  }
}

function card(id: string, related = false): AssistantCard {
  return {
    id,
    name: id,
    href: `/b/${id}`,
    categoryName: 'Beauty',
    cityLabel: 'Atlanta, GA',
    rating: null,
    reviewCount: 0,
    imageSrc: null,
    ...(related ? { related: true } : {}),
  }
}

function reply(cards: AssistantCard[], extra: Partial<Extract<CueReply, { kind: 'reply' }>> = {}): CueReply {
  return { kind: 'reply', text: 'Here you go.', cards, actions: [], near: false, ...extra }
}

const MAP = ['a', 'b', 'c', 'd'].map(listing)
const ids = (ls: readonly MapListing[]) => ls.map((l) => l.id)

describe('cueMapPicks', () => {
  it('keeps the businesses with a pin, in Cue’s order', () => {
    expect(ids(cueMapPicks(reply([card('c'), card('online-only'), card('a')]), MAP))).toEqual(['c', 'a'])
  })

  it('uses the matches, not the related ones, when there are matches', () => {
    expect(ids(cueMapPicks(reply([card('a'), card('b', true)]), MAP))).toEqual(['a'])
  })

  it('uses the related ones when there are no matches', () => {
    expect(ids(cueMapPicks(reply([card('b', true), card('d', true)]), MAP))).toEqual(['b', 'd'])
  })

  it('gives none for no cards, a stopped reply, or a fallback', () => {
    expect(cueMapPicks(reply([]), MAP)).toEqual([])
    expect(cueMapPicks(reply([card('a')], { stopped: true }), MAP)).toEqual([])
    expect(cueMapPicks({ kind: 'fallback', href: '/search?q=x', reason: 'error' }, MAP)).toEqual([])
  })

  it('gives none when nothing Cue found has a pin', () => {
    expect(cueMapPicks(reply([card('online-only')]), MAP)).toEqual([])
  })

  it('lists a business once', () => {
    expect(ids(cueMapPicks(reply([card('a'), card('a')]), MAP))).toEqual(['a'])
  })
})

describe('the Cue picks filter', () => {
  it('is off in NO_FILTERS', () => {
    expect(NO_FILTERS.cueIds).toBeNull()
    expect(filterListings(MAP, NO_FILTERS)).toHaveLength(4)
  })

  it('shows only Cue’s businesses while set', () => {
    expect(ids(filterListings(MAP, { ...NO_FILTERS, cueIds: ['b', 'd'] }))).toEqual(['b', 'd'])
    expect(filterListings(MAP, { ...NO_FILTERS, cueIds: [] })).toEqual([])
  })

  it('wins over the search answer while set (ticket 347)', () => {
    const searchIds = new Set(['a', 'c'])
    expect(ids(filterListings(MAP, { ...NO_FILTERS, searchIds, cueIds: ['b'] }))).toEqual(['b'])
    expect(ids(filterListings(MAP, { ...NO_FILTERS, searchIds }))).toEqual(['a', 'c'])
  })

  it('counts as a filter, so Clear All shows and clears it', () => {
    expect(activeFilterCount({ ...NO_FILTERS, cueIds: ['a'] })).toBe(1)
  })
})

describe('wiring', () => {
  it('puts Ask Cue on the locate button’s row on the computer map', () => {
    const src = read('components/assistant/Assistant.tsx')
    expect(src).toContain("onMap && 'md:bottom-48 lg:bottom-8 lg:right-[68px]'")
    // MapControls: bottom-8 right-4 and 44px buttons, so 16 + 44 + 8 = 68.
    const controls = read('components/map/MapControls.tsx')
    expect(controls).toContain('absolute bottom-8 right-4')
    expect(controls).toContain('size-11')
  })

  it('says Cue’s Picks with a Show All while they show, in the panel and the sheet (ticket 348)', () => {
    const line = read('components/map/MapPanel.tsx')
    expect(line).toContain('Cue’s Picks')
    expect(line).toContain('Show All')
    expect(line).toContain('{showingCue && <CuePicksLine')
    expect(read('components/map/MapBottomSheet.tsx')).toMatch(/\{showingCue && \(\s*<CuePicksLine/)
    expect(read('components/map/MapExplore.tsx')).toContain("onShowAll: () => setParam(CUE_PICKS_KEY, '')")
  })

  it('offers See on Map only on the phone sheet', () => {
    const src = read('components/assistant/Assistant.tsx')
    expect(src).toContain('!isDesktop && cueOnMap ? cueOnMap.turnId : null')
    expect(read('components/assistant/AssistantAnswer.tsx')).toContain('See on Map')
  })
})
