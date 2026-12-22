// Ticket 436 (founder pick Blend 1): cover on top, logo by the name, on
// Discover and the map. Nothing stands in for a picture a business has not
// given, and flag off keeps today's cards.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/discover',
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}))

import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { DiscoverCard } from '@/components/entities/DiscoverCard'
import { MapListingCard } from '@/components/map/MapListingCard'
import type { MapListing } from '@/lib/map/types'
import type { DiscoveryEntity } from '@/types'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const noop = () => {}
const COVER = 'https://images.unsplash.com/cover.jpg'
const LOGO = 'https://images.unsplash.com/logo.png'

const entity = (over: Partial<DiscoveryEntity> = {}) =>
  ({
    id: 'e1', entity_type: 'business', slug: 'kitchen', name: 'Test Kitchen', description: 'Soul food.',
    category: { id: 'c', name: 'Food & Drink', slug: 'food-drink' }, city: { name: 'Atlanta', state_code: 'GA', slug: 'atlanta-ga' },
    trust_tier: 'verified', ownership_label: 'black_owned', cover_image_path: null, logo_path: null,
    identity_chips: ['Women-Owned', 'Veteran-Owned'], is_featured: false, is_sponsored: false,
    ...over,
  }) as unknown as DiscoveryEntity
const discover = (over: Partial<DiscoveryEntity> = {}, props = {}) =>
  renderToStaticMarkup(h(DiscoverCard, { entity: entity(over), ...props }))

const pin = (over: Partial<MapListing> = {}) =>
  ({
    id: 'x', name: 'Test Kitchen', href: '/b/x', trustTier: 'verified', category: 'Food & Drink', cityName: 'Atlanta', state: 'GA',
    avgRating: null, reviewCount: 0, hours: null, lat: 33.7, lng: -84.4, logoSrc: null, coverSrc: null, ...over,
  }) as unknown as MapListing
const map = (variant: 'grid' | 'strip', over: Partial<MapListing> = {}, props = {}) =>
  renderToStaticMarkup(
    h(MapListingCard, { listing: pin(over), selected: false, hovered: false, variant, distance: null, onSelect: noop, onHover: noop, refresh: true, ...props })
  )
const state = (html: string) => html.match(/data-card="([^"]+)"/)?.[1]

describe('the four states, on Discover and the map', () => {
  it.each([
    [COVER, LOGO, 'cover-logo', 2],
    [COVER, null, 'cover', 1],
    [null, LOGO, 'logo', 1],
    [null, null, 'plain', 0],
  ])('cover %s, logo %s → %s', (cover, logo, want, pictures) => {
    const cards = [discover({ cover_image_path: cover, logo_path: logo }), map('grid', { coverSrc: cover, logoSrc: logo })]
    for (const html of cards) {
      expect(state(html)).toBe(want)
      expect(html.match(/<img/g)?.length ?? 0).toBe(pictures)
      // Decorative: the name is right beside them.
      expect(html.match(/alt=""/g)?.length ?? 0).toBe(pictures)
      expect(html).toContain('Test Kitchen')
      expect(html).toContain('View Page')
    }
  })

  it('never shows the logo of a page with no owner', () => {
    expect(state(discover({ trust_tier: 'unclaimed', logo_path: LOGO }))).toBe('plain')
  })
})

describe('the Discover card', () => {
  it('shows one identity tag, the quiet level pill and a plain Save', () => {
    const html = discover()
    expect(html).toContain('Women-Owned')
    expect(html).not.toContain('Veteran-Owned')
    expect(html).toContain('Verified')
    expect(html).toMatch(/data-tour="save-listing"[^>]*class="relative flex size-11/)
    expect(html).not.toContain('bg-black/50')
  })

  it('puts Featured on the cover, or above the category with none', () => {
    const withCover = discover({ is_featured: true, cover_image_path: COVER })
    const without = discover({ is_featured: true })
    expect(withCover).toMatch(/absolute left-3 top-3 z-10"><span[^>]*>Featured/)
    expect(without).toMatch(/mb-2"><span[^>]*>Featured/)
  })

  it('counts sponsored views and both of its links', () => {
    const src = read('components/entities/DiscoverCard.tsx')
    expect(src.match(/<SponsoredLink \{\.\.\.delivery\}/g)).toHaveLength(2)
    expect(src).toContain('<SponsoredImpression {...delivery} />')
  })

  it('offers See on Map only when the page has a place on it', () => {
    expect(discover({}, { mapHref: '/map?focus=e1' })).toContain('aria-label="See on Map: Test Kitchen"')
    expect(discover()).not.toContain('See on Map')
  })

  it('is used by the grid only when the refresh is on', () => {
    const grid = (refresh: boolean) =>
      renderToStaticMarkup(h(DiscoveryGrid, { entities: [entity()], total: 1, refresh }))
    expect(state(grid(true))).toBe('plain')
    expect(state(grid(false))).toBeUndefined()
  })
})

describe('the map cards', () => {
  it('pick the pin from anywhere on the card, with View Page and Save on top', () => {
    const html = map('grid', {}, { selected: true })
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*after:inset-0[^>]*>Test Kitchen<\/button>/)
    expect(html).toMatch(/<a aria-label="View Page: Test Kitchen" class="relative z-10/)
    expect(html).toContain('data-listing-id="x"')
  })

  it('mark a saved business', () => {
    expect(map('grid', {}, { saved: true })).toContain('Remove Test Kitchen from saved')
    expect(map('grid')).toContain('Save Test Kitchen')
  })

  it('keep the strip short: the logo, no cover, no pill, View Page once picked', () => {
    const html = map('strip', { coverSrc: COVER, logoSrc: LOGO })
    expect(html).toContain('logo.png')
    expect(html).not.toContain('cover.jpg')
    expect(html).not.toContain('Verified')
    expect(html).not.toContain('View Page')
    expect(map('strip', {}, { selected: true })).toContain('View Page')
  })

  it('have no lettered tile when there is no picture', () => {
    for (const v of ['grid', 'strip'] as const) expect(map(v)).not.toMatch(/>T[K]?<\/(span|div)>/)
  })

  it('never split a time (C1)', () => {
    const day = { open: '00:00', close: '24:00', closed: false }
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    const hours = Object.fromEntries(days.map((d) => [d, day])) as unknown as MapListing['hours']
    for (const v of ['grid', 'strip'] as const) expect(map(v, { hours })).toMatch(/Closes \d+:00\u00a0(AM|PM)/)
  })
})

describe('the map feed', () => {
  it('sends covers below Verified only with the refresh on', () => {
    expect(read('app/api/map/listings/route.ts')).toMatch(
      /const showPhoto =\s*discoverRefresh \|\| row\.trust_tier === 'verified' \|\| row\.trust_tier === 'certified'/
    )
  })
})
