// Ticket 317: the grid rescue, the filler phrases and the "Showing X of Y"
// maths. [Decision — founder, 2026-12-03] Best match first: the search as
// typed always leads, a rescue only adds after it when it found fewer than 3.

import { describe, expect, it, vi } from 'vitest'

import type { ResolvedFacetParams } from '@/lib/listings/facets'
import { LISTINGS_PAGE_SIZE_DEFAULT, showingCount } from '@/lib/listings/showing'
import type { AssistCategory } from '@/lib/search/assist'
import {
  RESCUE_BELOW,
  mergeIds,
  needsRescue,
  rescueCategory,
  rescuePlans,
  runRescue,
  understoodNoteText,
  wordsBesideCategory,
  type IdPage,
} from '@/lib/search/rescue'
import { stripFillerPhrases } from '@/lib/search/understand'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const BASE: ResolvedFacetParams = {
  p_q: null,
  p_category_id: null,
  p_city_id: null,
  p_entity_type: null,
  p_trust_tier: null,
  p_location_types: null,
  p_ownership_label: null,
  p_price_ranges: null,
  p_attribute_values: null,
  p_open_now: null,
  p_lat: null,
  p_lng: null,
  p_radius_miles: null,
  p_type_category_ids: null,
  p_type_location_types: null,
  p_levels: null,
  p_open_to_partnerships: null,
  p_has_deals: null,
  p_platforms: null,
  p_stockist_zip: null,
  p_include_jobs: false,
}

const CATEGORIES: AssistCategory[] = [
  { id: 'cat-beauty', name: 'Beauty & Personal Care', slug: 'beauty-personal-care', parentId: null },
  { id: 'cat-barber', name: 'Barber Shops', slug: 'barber-shops', parentId: 'cat-beauty' },
  { id: 'cat-plumb', name: 'Plumbing', slug: 'plumbing', parentId: null },
  { id: 'cat-photo', name: 'Photography & Videography', slug: 'photography-videography', parentId: null },
]

const page = (ids: string[], total = ids.length): IdPage => ({ ids, total, error: false })
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`)

describe('needsRescue', () => {
  const q = { ...BASE, p_q: 'barbr' }
  it('rescues below three, never at three or more', () => {
    expect(RESCUE_BELOW).toBe(3)
    expect(needsRescue(q, page([]))).toBe(true)
    expect(needsRescue(q, page(['a']))).toBe(true)
    expect(needsRescue(q, page(['a', 'b']))).toBe(true)
    expect(needsRescue(q, page(['a', 'b', 'c']))).toBe(false)
  })

  it('never rescues a browse or an outage', () => {
    expect(needsRescue(BASE, page([]))).toBe(false)
    expect(needsRescue(q, { ids: [], total: 0, error: true })).toBe(false)
  })
})

describe('typo → category', () => {
  it('finds the category one typo away', () => {
    expect(rescueCategory('barbr', CATEGORIES)?.slug).toBe('barber-shops')
    expect(rescueCategory('plumbr', CATEGORIES)?.slug).toBe('plumbing')
  })

  it('finds nothing for words no category is about', () => {
    expect(rescueCategory('zzqxv', CATEGORIES)).toBeNull()
  })

  it('keeps the other words', () => {
    const barber = CATEGORIES[1]!
    expect(wordsBesideCategory('barbr atlanta', barber)).toEqual(['atlanta'])
    expect(wordsBesideCategory('barbr', barber)).toEqual([])
  })

  it('plans the category with the other words, then the category alone', () => {
    const plans = rescuePlans({ ...BASE, p_q: 'barbr atlanta' }, CATEGORIES)
    const category = plans.filter((p) => p.understood.mode === 'category')
    expect(category.map((p) => [p.params.p_category_id, p.params.p_q])).toEqual([
      ['cat-barber', 'atlanta'],
      ['cat-barber', null],
    ])
    expect(category[0]!.understood.category).toEqual({ slug: 'barber-shops', name: 'Barber Shops' })
  })

  it('never overrides a category the visitor picked', () => {
    const plans = rescuePlans({ ...BASE, p_q: 'barbr', p_category_id: 'cat-plumb' }, CATEGORIES)
    expect(plans.some((p) => p.understood.mode === 'category')).toBe(false)
  })

  it('plans the understood form first', () => {
    const plans = rescuePlans({ ...BASE, p_q: 'how do i find a barbr' }, CATEGORIES)
    expect(plans[0]!.understood.mode).toBe('search')
    expect(plans.at(-1)!.understood.mode).toBe('category')
  })
})

describe('runRescue', () => {
  const resolved = { ...BASE, p_q: 'barbr' }

  it('does nothing when the typed search found three', async () => {
    const run = vi.fn()
    const out = await runRescue({
      resolved,
      literal: page(ids('l', 3)),
      limit: 24,
      offset: 0,
      run,
      loadCategories: async () => CATEGORIES,
    })
    expect(out).toBeNull()
    expect(run).not.toHaveBeenCalled()
  })

  it('puts the typed matches first and never repeats one', async () => {
    const run = vi.fn(async (p: ResolvedFacetParams) =>
      p.p_category_id === 'cat-barber' ? page(['l1', 'c1', 'c2', 'c3'], 4) : page([])
    )
    const out = await runRescue({
      resolved,
      literal: page(['l1', 'l2']),
      limit: 24,
      offset: 0,
      run,
      loadCategories: async () => CATEGORIES,
    })
    expect(out?.ids).toEqual(['l1', 'l2', 'c1', 'c2', 'c3'])
    expect(out?.total).toBe(5)
    expect(out?.understood).toEqual({
      mode: 'category',
      words: ['barbr'],
      category: { slug: 'barber-shops', name: 'Barber Shops' },
      literalTotal: 2,
    })
    expect(out?.params.p_category_id).toBe('cat-barber')
  })

  it('continues page 1 exactly on page 2', async () => {
    const all = ['l1', ...ids('c', 40)]
    const run = vi.fn(async (p: ResolvedFacetParams, limit: number, offset: number) => {
      if (p.p_q === 'barbr') return page(['l1'].slice(offset, offset + limit), 1)
      return p.p_category_id ? page(ids('c', 40).slice(offset, offset + limit), 40) : page([])
    })
    const args = { resolved, run, loadCategories: async () => CATEGORIES }
    const one = await runRescue({ ...args, literal: page(['l1']), limit: 24, offset: 0 })
    const two = await runRescue({ ...args, literal: page([], 1), limit: 24, offset: 24 })
    expect(one?.total).toBe(41)
    expect(two?.total).toBe(41)
    expect([...one!.ids, ...two!.ids]).toEqual(all)
  })

  it('keeps the typed search when no rescue adds anything', async () => {
    const out = await runRescue({
      resolved: { ...BASE, p_q: 'zzqxv' },
      literal: page(['l1']),
      limit: 24,
      offset: 0,
      run: async () => page([]),
      loadCategories: async () => CATEGORIES,
    })
    expect(out).toBeNull()
  })

  it('skips the category rescue when categories cannot load', async () => {
    const run = vi.fn(async () => page([]))
    const out = await runRescue({
      resolved,
      literal: page([]),
      limit: 24,
      offset: 0,
      run,
      loadCategories: async () => null,
    })
    expect(out).toBeNull()
  })
})

describe('mergeIds', () => {
  it('joins in order, each id once', () => {
    expect(mergeIds([['a', 'b'], ['b', 'c', 'a', 'd']])).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('understoodNoteText', () => {
  it('says what filled the grid', () => {
    expect(understoodNoteText({ mode: 'search', words: ['bathroom'], literalTotal: 0 })).toBe(
      'Nothing matched every word, so here are results for “bathroom”.'
    )
    expect(understoodNoteText({ mode: 'browse', words: [], literalTotal: 0 })).toBe(
      'Showing every business.'
    )
    expect(
      understoodNoteText({
        mode: 'category',
        words: ['barbr'],
        category: { slug: 'barber-shops', name: 'Barber Shops' },
        literalTotal: 0,
      })
    ).toBe('Nothing matched every word, so here are results in Barber Shops.')
    expect(
      understoodNoteText({
        mode: 'category',
        words: ['barbr'],
        category: { slug: 'barber-shops', name: 'Barber Shops' },
        literalTotal: 1,
      })
    ).toBe('Only 1 business matched every word, so more in Barber Shops follow.')
    expect(understoodNoteText({ mode: 'search', words: ['bath'], literalTotal: 2 })).toBe(
      'Only 2 businesses matched every word, so results for “bath” follow.'
    )
  })

  it('never remarks on ownership', () => {
    const text = understoodNoteText({ mode: 'browse', words: [], literalTotal: 1 })
    expect(text).not.toMatch(/black|owned/i)
  })
})

describe('stripFillerPhrases', () => {
  it('takes out near me, nearby and open now', () => {
    expect(stripFillerPhrases('plumber near me')).toBe('plumber')
    expect(stripFillerPhrases('Nearby dentist')).toBe('dentist')
    expect(stripFillerPhrases('coffee open now near me')).toBe('coffee')
    expect(stripFillerPhrases('food truck near by')).toBe('food truck')
  })

  it('leaves everything else, and quoted names', () => {
    expect(stripFillerPhrases('soul food')).toBe('soul food')
    expect(stripFillerPhrases('Nearly New Thrift')).toBe('Nearly New Thrift')
    expect(stripFillerPhrases('"Open Now Cafe"')).toBe('"Open Now Cafe"')
  })

  it('is empty when nothing else was typed', () => {
    expect(stripFillerPhrases('near me')).toBe('')
    expect(stripFillerPhrases(' open now ')).toBe('')
  })
})

describe('showingCount', () => {
  const card = (sponsored = false) => ({ sponsored_placement_id: sponsored ? 'sp' : undefined })
  const cards = (n: number, sponsored = 0) => [
    ...Array.from({ length: sponsored }, () => card(true)),
    ...Array.from({ length: n }, () => card()),
  ]

  it('counts the pages before plus this page', () => {
    expect(showingCount({ entities: cards(24), total: 60, currentPage: 1, pageSize: 24 })).toBe(24)
    expect(showingCount({ entities: cards(24), total: 60, currentPage: 2, pageSize: 24 })).toBe(48)
    // The short last page: 48 + 12, not 3 × 12.
    expect(showingCount({ entities: cards(12), total: 60, currentPage: 3, pageSize: 24 })).toBe(60)
  })

  it('does not count paid slots as results', () => {
    expect(showingCount({ entities: cards(24, 3), total: 60, currentPage: 1, pageSize: 24 })).toBe(24)
    expect(showingCount({ entities: cards(5, 2), total: 5, currentPage: 1, pageSize: 24 })).toBe(5)
  })

  it('never says more than were found', () => {
    expect(showingCount({ entities: cards(24), total: 20, currentPage: 1, pageSize: 24 })).toBe(20)
  })

  it('pages by the same 24 as queryListings', async () => {
    const { LISTINGS_PAGE_SIZE } = await import('@/lib/listings/query')
    expect(LISTINGS_PAGE_SIZE_DEFAULT).toBe(LISTINGS_PAGE_SIZE)
  })
})
