// Ticket 437 (founder pick 1A and 2A): one top row on Discover and the map
// (search, Filters, List | Map), the switch in the row at every width, and Ask
// Cue as the one floating button. Flag off keeps today's row and pills.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ query: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/discover',
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(nav.query),
}))

import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { SearchRow } from '@/components/discovery/SearchRow'
import { SortMenu } from '@/components/discovery/SortMenu'
import { TopRowFilters } from '@/components/discovery/TopRowFilters'
import { tabCountLabel } from '@/lib/listings/quickBar'
import type { DiscoveryEntity } from '@/types'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const listing = {
  id: 'e1', entity_type: 'business', slug: 'kitchen', name: 'Test Kitchen', description: 'Soul food.',
  category: { id: 'c', name: 'Food & Drink', slug: 'food-drink' }, city: { name: 'Atlanta', state_code: 'GA', slug: 'atlanta-ga' },
  trust_tier: 'verified', ownership_label: 'black_owned', cover_image_path: null, logo_path: null,
  identity_chips: [], is_featured: false, is_sponsored: false,
} as unknown as DiscoveryEntity
const css = read('app/globals.css')
const row = (refresh: boolean, view: 'list' | 'map' = 'list') =>
  renderToStaticMarkup(
    h(SearchRow, {
      view,
      viewHref: '/map?q=hair',
      placeholder: 'Search Businesses…',
      refresh,
      filters: refresh ? h(TopRowFilters, { tab: 'businesses' }) : undefined,
    })
  )

beforeEach(() => {
  nav.query = ''
})

describe('the top row', () => {
  it('reads search, Filters, then the switch', () => {
    const html = row(true)
    const at = ['id="discovery-search"', 'data-top-filters', 'data-view-switch'].map((s) => html.indexOf(s))
    expect(at.every((i) => i > 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('has the switch at every width and no floating pill', () => {
    const html = row(true)
    expect(html).not.toContain('data-view-pill')
    expect(html.match(/<nav[^>]*data-view-switch[^>]*>/)?.[0]).not.toContain('hidden')
    expect(row(false)).toContain('data-view-pill')
  })

  it('says which view is on, and names both when only the icons show', () => {
    for (const [view, on, off] of [['list', 'List', 'Map'], ['map', 'Map', 'List']] as const) {
      const html = row(true, view)
      expect(html).toMatch(new RegExp(`<span aria-current="page"[^>]*>.*?${on}</span></span>`))
      expect(html).toMatch(new RegExp(`<a [^>]*href="/map\\?q=hair"[^>]*>.*?${off}</span></a>`))
    }
  })

  it('shows a whole word in the search field on a phone, never a cut one', () => {
    const html = row(true)
    expect(html).toContain('max-md:placeholder:text-transparent')
    expect(html).toMatch(/aria-hidden="true"[^>]*max-md:peer-placeholder-shown:flex[^>]*>Search</)
    expect(row(false)).not.toContain('peer-placeholder-shown')
  })

  it('counts the filters from the address, before the search answers', () => {
    expect(row(true)).toMatch(/data-top-filters/)
    nav.query = 'open_now=1&location_type=physical&city=atlanta-ga'
    const button = row(true).match(/<button[^>]*data-top-filters[\s\S]*?<\/button>/)?.[0] ?? ''
    // The city has its own place, so it is not one of them.
    expect(button).toContain('(</span>2<span')
  })
})

describe('the results line', () => {
  it('names what it counts', () => {
    expect(tabCountLabel(765)).toBe('765 Businesses')
    expect(tabCountLabel(1)).toBe('1 Business')
    expect(tabCountLabel(1204, 'creators')).toBe('1,204 Creators')
    expect(tabCountLabel(1, 'creators')).toBe('1 Creator')
    expect(tabCountLabel(23, 'events')).toBe('23 Upcoming')
  })

  it('shows the pick alone and still says Sort', () => {
    expect(renderToStaticMarkup(h(SortMenu, { refresh: true }))).toContain('<span class="sr-only">Sort: </span>Best Match')
    expect(renderToStaticMarkup(h(SortMenu, {}))).toContain('>Sort: Best Match')
  })

  it('keeps the old line with the flag off', () => {
    const line = (refresh: boolean) =>
      renderToStaticMarkup(h(DiscoveryGrid, { entities: [listing], total: 12, controls: 'SORT', tab: 'businesses', refresh }))
    expect(line(false)).toContain('12 Results')
    expect(line(false)).toContain('SORT')
    expect(line(true)).toContain('12 Businesses')
    expect(line(true)).toContain('SORT')
  })
})

describe('one thing floats', () => {
  it('every new rule waits for the flag', () => {
    const start = css.indexOf('/* Discover refresh (ticket 437)')
    const block = css.slice(start, css.indexOf('/* The owner Cue (ticket 203)', start)).replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...block.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim()).filter((r) => !r.startsWith('@media'))
    expect(rules.length).toBeGreaterThan(5)
    for (const r of rules) expect(r).toContain("[data-discover='new']")
  })

  it('keeps a way to report a problem, in both menus', () => {
    expect(css).toMatch(/body:has\(\[data-discover='new'\]\) \.report-pill \{\s*display: none/)
    for (const f of ['components/nav/mobile-nav.tsx', 'components/nav/AccountMenu.tsx']) expect(read(f)).toContain('<ReportMenuItem')
    expect(read('components/map/MapExplore.tsx')).toMatch(/!refresh && \(?\s*<ViewPill/)
  })
})
