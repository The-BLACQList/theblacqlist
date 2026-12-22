// Ticket 440: a business wears the same mark on its own page's map as on the
// main map, and For Business shows an example logo pin that is nobody's.

import { panIntoView } from '@/lib/map/mapGroups'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ExamplePin } from '@/components/map/ExamplePin'
import { listingMark } from '@/lib/map/listingMark'
import { hasLogoPin } from '@/lib/map/rankListings'

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')
const business = {
  id: 'b1',
  name: 'Sample Studio',
  entity_type: 'business',
  trust_tier: 'claimed',
  tier: 'starter',
  logo_path: 'https://img.example/logo.png',
  cover_image_path: null,
} as unknown as Parameters<typeof listingMark>[0]

describe('the mark on a listing page', () => {
  it('is gold with the logo for a claimed page on a paid plan', () => {
    expect(listingMark(business)).toMatchObject({
      logoPin: true,
      logoSrc: 'https://img.example/logo.png',
    })
  })

  it('is the dark letter for a claimed page on Free', () => {
    expect(listingMark({ ...business, tier: 'free' }).logoPin).toBe(false)
  })

  it('is a dot, with no logo, for a page nobody has claimed', () => {
    expect(listingMark({ ...business, trust_tier: 'unclaimed' })).toMatchObject({
      trustTier: 'unclaimed',
      logoPin: false,
      logoSrc: null,
    })
  })

  it('follows the same plan rule as the main map', () => {
    for (const trust_tier of ['unclaimed', 'claimed', 'verified', 'certified'] as const) {
      for (const tier of ['free', 'starter', 'premium'] as (typeof business.tier)[]) {
        expect(listingMark({ ...business, trust_tier, tier }).logoPin).toBe(
          hasLogoPin(trust_tier, tier)
        )
      }
    }
    expect(read('app/api/map/listings/route.ts')).toContain('hasLogoPin(row.trust_tier, row.tier)')
  })

  it('is drawn by the main map’s own pin, and only when the refresh is on', () => {
    expect(read('components/entity-page/LocationMapCanvas.tsx')).toContain('pinBody(mark, true, true)')
    for (const f of [
      'app/[citySlug]/[entityType]/[listingSlug]/page.tsx',
      'components/entity-page/templates/StorefrontTemplate.tsx',
      'components/entity-page/templates/CreativeTemplate.tsx',
      'components/entity-page/templates/ProfessionalTemplate.tsx',
    ]) {
      expect(read(f), f).toMatch(
        /isFeatureEnabled\('discoverRefresh'\) \? listingMark\(entity\) : undefined/
      )
    }
  })
})

describe('the example pin on For Business', () => {
  const html = renderToStaticMarkup(h(ExamplePin, { plan: 'Starter and Up' }))

  it('says it is an example, and which plan includes it', () => {
    expect(html).toMatch(/<figcaption[\s\S]*Example Pin[\s\S]*Starter and Up/)
  })

  it('uses our own map picture, with its credit, and no logo', () => {
    expect(existsSync(join(process.cwd(), 'public/images/for-business/example-map.webp'))).toBe(true)
    expect(html).toContain('Protomaps © OpenStreetMap')
    expect(html.match(/<img /g)).toHaveLength(1)
    expect(html).toContain('lucide-store')
  })

  it('shows beside Your Logo on the Map only, behind the flag', () => {
    const page = read('app/(public)/for-business/page.tsx')
    expect(page.match(/pin: true/g)).toHaveLength(1)
    expect(page).toMatch(/title: 'Your Logo on the Map',[\s\S]{0,260}pin: true/)
    expect(page).toContain("row.pin && isFeatureEnabled('discoverRefresh')")
  })
})

describe('a mark the keyboard lands on', () => {
  const clear = { left: 0, top: 100, right: 390, bottom: 600 }
  const mark = (x: number, y: number) => ({ left: x, top: y, right: x + 40, bottom: y + 40 })

  it('stays put when it already shows whole', () => {
    expect(panIntoView(mark(100, 300), clear)).toBeNull()
  })

  it('slides in from the top row, the sheet and either side', () => {
    expect(panIntoView(mark(100, 90), clear)).toEqual([0, -20])
    expect(panIntoView(mark(100, 580), clear)).toEqual([0, 30])
    expect(panIntoView(mark(-20, 300), clear)).toEqual([-30, 0])
    expect(panIntoView(mark(370, 300), clear)).toEqual([30, 0])
  })
})

it('the phone strip scrolls the row that holds the cards', () => {
  const sheet = read('components/map/MapBottomSheet.tsx')
  expect(sheet).toContain("card.closest('ul') ?? box")
  expect(sheet).toContain('row.scrollTo({ left: row.scrollLeft + c.left - r.left')
  expect(read('components/map/MapResultsList.tsx')).toMatch(/<ul[\s\S]{0,260}overflow-x-auto/)
})
