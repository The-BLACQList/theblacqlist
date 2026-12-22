// =============================================================================
// Ticket 460: Cuisine is easy to find
// =============================================================================
// [Decision - founder, 2026-12-22] "Button + Top of Filters": a Cuisine button
// starts the kinds row under Food & Dining, and in Filters Cuisine sits open
// right under Category. Rendered for real, so the order and the open state are
// what a visitor gets.
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let url = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => '/discover',
  useSearchParams: () => new URLSearchParams(url),
}))

import { FacetSidebar } from '@/components/discovery/FacetSidebar'
import { QuickBar } from '@/components/discovery/QuickBar'
import { barShown } from '@/lib/listings/quickBar'
import type { DiscoverTab } from '@/lib/listings/kind'

const cat = (id: string, slug: string, name: string, parent_id: string | null = null) => ({ id, slug, name, parent_id })
const group = (slug: string, name: string, display_order: number, values: [string, string][]) => ({
  id: slug,
  slug,
  name,
  display_order,
  values: values.map(([s, n]) => ({ id: `v-${s}`, slug: s, name: n })),
})

const props = (tab: DiscoverTab, over: Record<string, unknown> = {}) =>
  ({
    tab,
    total: 9,
    categories: [
      cat('food', 'food-dining', 'Food & Dining'),
      cat('rest', 'restaurants', 'Restaurants', 'food'),
      cat('beauty', 'beauty-grooming', 'Beauty'),
      cat('barber', 'barber-shops', 'Barber Shops', 'beauty'),
    ],
    groups: [
      group('amenities', 'Amenities', 5, [['wifi', 'Free Wi-Fi']]),
      group('cuisine', 'Cuisine', 10, [['caribbean', 'Caribbean'], ['fusion', 'Fusion']]),
    ],
    counts: {
      attribute: { 'v-caribbean': 4, 'v-wifi': 2 },
      price: {},
      openNow: 0,
      category: { 'food-dining': 9, restaurants: 6, 'beauty-grooming': 3, 'barber-shops': 2 },
      ...over,
    },
  }) as unknown as Parameters<typeof QuickBar>[0]

const bar = (q: string, tab: DiscoverTab = 'businesses', over = {}) => {
  url = q
  return renderToStaticMarkup(createElement(QuickBar, props(tab, over)))
}
const sheet = (q: string) => {
  url = q
  return renderToStaticMarkup(createElement(FacetSidebar, props('businesses')))
}
const cuisineButton = />Cuisine(?:<span[^>]*>\((\d+)\)<\/span>)?<svg/
const sections = (html: string) =>
  [...html.matchAll(/<details([^>]*)>\s*<summary[^>]*>([^<]+)/g)].map((m) => ({
    title: m[2],
    open: / open=/.test(m[1]!),
  }))

beforeEach(() => {
  url = ''
})

describe('the Cuisine button', () => {
  it('starts the kinds row under Food & Dining and its kinds', () => {
    for (const q of ['category=food-dining', 'category=restaurants']) {
      const html = bar(q)
      const row = html.slice(html.indexOf('aria-label="Kinds of Food &amp; Dining"'))
      expect(row, q).toMatch(cuisineButton)
      expect(row.search(cuisineButton)).toBeLessThan(row.indexOf('>Restaurants<'))
    }
  })

  it('shows for the Restaurants collection, which has no kinds row of its own', () => {
    expect(bar('type=restaurant')).toMatch(cuisineButton)
  })

  it('shows nowhere else', () => {
    for (const q of ['', 'category=beauty-grooming', 'category=barber-shops', 'attrs=caribbean'])
      expect(bar(q), q).not.toMatch(cuisineButton)
    expect(bar('category=food-dining', 'creators')).not.toMatch(cuisineButton)
    expect(bar('category=food-dining', 'events')).not.toMatch(cuisineButton)
  })

  it('counts every picked cuisine and no other pick', () => {
    expect(bar('category=food-dining&attrs=caribbean,fusion,wifi').match(cuisineButton)?.[1]).toBe('2')
    expect(bar('category=food-dining').match(cuisineButton)?.[1]).toBeUndefined()
  })

  it('goes away when no cuisine has a result, and stays when the counts did not load', () => {
    expect(bar('category=food-dining', 'businesses', { attribute: {} })).not.toMatch(cuisineButton)
    expect(bar('category=food-dining&attrs=fusion', 'businesses', { attribute: {} })).toMatch(cuisineButton)
    expect(bar('category=food-dining', 'businesses', { attribute: {}, countsUnavailable: true })).toMatch(cuisineButton)
  })
})

describe('Cuisine in Filters', () => {
  it('sits open right under Category for food, once', () => {
    for (const q of ['category=food-dining', 'category=restaurants', 'type=restaurant']) {
      const s = sections(sheet(q))
      const i = s.findIndex((x) => x.title === 'Category')
      expect(s[i + 1], q).toEqual({ title: 'Cuisine', open: true })
      expect(s.filter((x) => x.title === 'Cuisine')).toHaveLength(1)
      expect(s.find((x) => x.title === 'Amenities')?.open).toBe(false)
    }
  })

  it('stays out for other categories, and keeps its old place for a pick with no category', () => {
    expect(sections(sheet('category=beauty-grooming')).map((x) => x.title)).not.toContain('Cuisine')
    const t = sections(sheet('attrs=caribbean')).map((x) => x.title)
    expect(t.indexOf('Cuisine')).toBeGreaterThan(t.indexOf('Amenities'))
  })
})

it('a picked cuisine keeps its chip: phones can hide the bar', () => {
  expect(barShown('businesses', { locationTypes: [] }).attrs).toEqual([])
})
