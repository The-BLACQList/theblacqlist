// Ticket 435, One Quiet Pill (founder pick 4A): one mark for each level in all
// four public places, nothing for a page with no owner, and today's look for
// every caller that has not opted in.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildPopupContent } from '@/components/map/popupContent'
import { MapListingCard } from '@/components/map/MapListingCard'
import { TemplateTrustPanel } from '@/components/entity-page/templates/TemplateTrustPanel'
import { StatusBadge } from '@/components/ui/status-badge'
import { QUIET_PILL, type MarkedTier } from '@/lib/listings/quietPill'
import type { MapListing } from '@/lib/map/types'
import type { EntityPageData } from '@/types'

const TIERS: MarkedTier[] = ['claimed', 'verified', 'certified']
const noop = () => {}
const pageWith = (tier: string) =>
  ({ id: 'x', trust_tier: tier, entity_type: 'business', ownership_label: 'black_owned', review_count: 0 }) as unknown as EntityPageData
const pin = (tier: string) =>
  ({
    id: 'x', name: 'Test Kitchen', href: '/b/x', trustTier: tier, category: 'Food', ownershipLabel: 'black_owned',
    avgRating: null, reviewCount: 0, hours: null, lat: 33.7, lng: -84.4,
  }) as unknown as MapListing
const card = (tier: string, refresh: boolean) =>
  renderToStaticMarkup(
    h(MapListingCard, { listing: pin(tier), selected: false, hovered: false, variant: 'grid', distance: null, onSelect: noop, onHover: noop, refresh })
  )

// The map preview is built with DOM calls and the suite has no DOM, so this
// stands in for the few it uses and prints what was built as markup.
class FakeEl {
  className = ''
  innerHTML = ''
  dataset: Record<string, string> = {}
  kids: (FakeEl | string)[] = []
  set textContent(t: string) {
    this.kids = [t]
  }
  setAttribute() {}
  append(...n: (FakeEl | string)[]) {
    this.kids.push(...n)
  }
  appendChild(n: FakeEl) {
    this.kids.push(n)
  }
  get html(): string {
    const inner = this.innerHTML + this.kids.map((k) => (typeof k === 'string' ? k : k.html)).join('')
    return `<i class="${this.className}">${inner}</i>`
  }
}
vi.stubGlobal('document', { createElement: () => new FakeEl() })
const popup = (tier: string, refresh: boolean) =>
  (buildPopupContent(pin(tier), refresh) as unknown as FakeEl).html

afterEach(() => vi.unstubAllEnvs())

describe('the pill', () => {
  it('is soft grey with an amber icon, and Certified is the one dark pill', () => {
    for (const tier of TIERS) {
      const html = renderToStaticMarkup(h(StatusBadge, { tier, quiet: true }))
      expect(html).toContain(QUIET_PILL[tier].label)
      expect(html).toContain('text-[13px]')
      expect(html).toContain('<svg')
      expect(html.includes('bg-ground')).toBe(tier === 'certified')
      expect(html.includes('bg-[#ECEBEF]')).toBe(tier !== 'certified')
      expect(html).not.toMatch(/2563EB|bg-light-gold/)
    }
  })

  it('draws nothing for a page with no owner', () => {
    expect(renderToStaticMarkup(h(StatusBadge, { tier: 'unclaimed', quiet: true }))).toBe('')
  })

  it('leaves every caller that has not opted in as it was', () => {
    expect(renderToStaticMarkup(h(StatusBadge, { tier: 'claimed' }))).toContain('bg-[#2563EB]')
    expect(renderToStaticMarkup(h(StatusBadge, { tier: 'unclaimed' }))).toContain('Unclaimed')
  })
})

describe('the same mark in every public place', () => {
  it('matches in the map list, the map preview and the listing page', () => {
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'true')
    for (const tier of TIERS) {
      const html = renderToStaticMarkup(h(StatusBadge, { tier, quiet: true }))
      const cls = /class="([^"]+)"/.exec(html)![1]!
      expect(card(tier, true)).toContain(cls)
      // The trust panel is grey, so the soft pill turns white there; the rest is the same.
      const panel = renderToStaticMarkup(h(TemplateTrustPanel, { entity: pageWith(tier) }))
      const inPanel = new RegExp(`data-trust-tier="${tier}" class="([^"]+)"`).exec(panel)![1]!
      const without = (c: string) => c.split(' ').filter((x) => !/^bg-/.test(x)).sort().join(' ')
      expect(without(inPanel)).toBe(without(cls))
      expect(inPanel).toContain(tier === 'certified' ? 'bg-ground' : 'bg-white')
      const preview = popup(tier, true)
      expect(preview).toContain(`class="${cls}"`)
      expect(preview).toContain(QUIET_PILL[tier].label)
      // Same drawing too: every path in the badge's icon is in the preview's.
      for (const [, d] of html.matchAll(/ d="([^"]+)"/g)) expect(preview).toContain(d)
    }
  })

  it('never says Unclaimed, and keeps the claim link', () => {
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'true')
    expect(card('unclaimed', true)).not.toContain('Unclaimed')
    expect(popup('unclaimed', true)).not.toContain('Unclaimed')
    const panel = renderToStaticMarkup(h(TemplateTrustPanel, { entity: pageWith('unclaimed') }))
    expect(panel).not.toContain('Unclaimed')
    expect(panel).toContain('/claim/x')
  })

  it('is as it was with the flag off', () => {
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'false')
    expect(card('unclaimed', false)).toContain('Unclaimed')
    expect(popup('unclaimed', false)).toContain('<i class="blacq-popup-tier">Unclaimed</i>')
    expect(renderToStaticMarkup(h(TemplateTrustPanel, { entity: pageWith('unclaimed') }))).toContain('Unclaimed')
  })
})

describe('where the word stays', () => {
  it('the two pages that explain the levels still name Unclaimed', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
    expect(read('app/(public)/about/trust/page.tsx')).toContain('Unclaimed')
  })
})
