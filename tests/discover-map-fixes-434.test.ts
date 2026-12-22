// Ticket 434 (Discover and Map refresh, step 1): everything here sits behind
// FEATURE_DISCOVER_REFRESH, so each check renders the piece with the flag on
// and off. Off must stay exactly as it was.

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

import { SearchAssistPanel } from '@/components/discovery/SearchAssist'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import { MapPhoneControls } from '@/components/map/MapControls'
import { OffMapLine } from '@/components/map/OffMapLine'
import { CuePicksLine } from '@/components/map/MapPanel'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const css = read('app/globals.css')
const noop = () => {}
const assistData = {
  query: 'zzzz', exactTotal: 0, scopeLabel: null, chips: [], gaps: [], uncovered: [],
  nearestToYou: null, elsewhere: null, online: null, explore: { categories: [], cities: [] },
}

describe('phone zoom', () => {
  const html = renderToStaticMarkup(h(MapPhoneControls, { onZoomIn: noop, onZoomOut: noop, onLocate: noop }))

  it('has Near me, Zoom in and Zoom out, in that order, each a named button', () => {
    const names = [...html.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map((m) => m[1])
    expect(names).toEqual(['Near me, use my location', 'Zoom in', 'Zoom out'])
  })

  it('makes every button 44px', () => {
    for (const [button] of html.matchAll(/<button[^>]*>/g)) expect(button).toMatch(/\bsize-11\b/)
  })

  it('keeps the tour anchor and steps aside for the open sheet', () => {
    expect(html).toContain('data-map-locate=""')
    expect(css).toMatch(/\n\[data-tour='map'\]:has\(\[data-map-sheet='open'\]\) \[data-map-zoom\] \{\s*visibility: hidden;/)
  })

  it('only shows with the flag on', () => {
    expect(read('components/map/MapExplore.tsx')).toMatch(/\) : refresh \? \(\s*<MapPhoneControls/)
  })
})

describe('links told apart without colour', () => {
  it('underlines See in List and Show All when on, on hover only when off', () => {
    const offMap = { onMap: 28, off: 12 }
    const line = (refresh: boolean) => renderToStaticMarkup(h(OffMapLine, { offMap, href: '/discover', refresh }))
    const picks = (refresh: boolean) => renderToStaticMarkup(h(CuePicksLine, { onShowAll: noop, refresh }))
    for (const render of [line, picks]) {
      expect(render(true)).toMatch(/underline-offset-2 underline /)
      expect(render(false)).toMatch(/underline-offset-2 hover:underline /)
    }
  })
})

describe('the no-results line', () => {
  // The map leaves out listings with no location, so "every business" is not true there.
  const line = (refresh: boolean) =>
    renderToStaticMarkup(h(SearchAssistPanel, { data: assistData, mapHref: '/map', refresh })).match(
      /<p class="font-subhead text-sm text-charcoal">Or .*?<\/p>/
    )?.[0]

  it('says browse by area with an underlined link when on', () => {
    expect(line(true)).toMatch(/Or browse by area\. <a [^>]*\bunderline underline-offset-2"[^>]*>Open the Map<\/a>/)
  })

  it('keeps today’s words when off', () => {
    expect(line(false)).toMatch(/Or see every business at once\. <a [^>]*>Open the map<\/a>/)
  })
})

describe('save button', () => {
  const save = (refresh: boolean, initialIsSaved: boolean) =>
    renderToStaticMarkup(h(SaveIconButton, { listingId: 'x', listingName: 'Shop', initialIsSaved, refresh }))

  it('is 44px with a black focus ring when on, 40px and gold when off', () => {
    expect(save(true, false)).toMatch(/\bsize-11\b/)
    expect(save(true, false)).toContain('focus-visible:ring-brand-black')
    expect(save(true, false)).not.toMatch(/\bh-10\b/)
    expect(save(false, false)).toMatch(/\bh-10 w-10\b/)
    expect(save(false, false)).toContain('focus-visible:ring-amber-gold')
  })

  it('still fills solid gold when saved', () => {
    expect(save(true, true)).toMatch(/(^|[\s"])bg-amber-gold /)
    expect(save(true, true)).not.toContain('hover:bg-light-gold')
  })
})

describe('the map marks what is picked', () => {
  it('rings the picked card in Ink, thicker than a hovered one', () => {
    expect(read('components/map/MapListingCard.tsx')).toContain("'ring-[3px] ring-inset ring-ink shadow-md'")
  })

  it('scopes its CSS to the flag', () => {
    expect(css).toMatch(/\[data-discover='new'\] \.blacq-popup-tier \{\s*font-size: 12px;/)
    expect(css).toContain("[data-discover='new'] .blacq-pin-btn:focus-visible")
    expect(read('components/map/MapExplore.tsx')).toContain("data-discover={refresh ? 'new' : undefined}")
  })
})

describe('the flag is read on the server and passed down', () => {
  it.each([
    'app/(public)/discover/(index)/page.tsx',
    'app/(public)/discover/[citySlug]/page.tsx',
    'app/(public)/search/page.tsx',
    'app/(public)/map/page.tsx',
  ])('%s', (page) => {
    expect(read(page)).toContain("isFeatureEnabled('discoverRefresh')")
  })
})
