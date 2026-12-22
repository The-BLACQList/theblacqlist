// Ticket 347 round 2 (founder 2026-12-10): "a Map View visible on the
// Discover page to easily switch back and forth", and Cue included. List | Map
// on computers, a dark floating pill on phones, on Discover, the city pages,
// Cue's search page and the map.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SITE_TOUR_STEPS } from '@/lib/site-tour/steps'

const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')

describe('the switch', () => {
  const sw = read('components/discovery/ViewSwitch.tsx')
  const pill = read('components/discovery/ViewPill.tsx')

  it('List | Map shows from md up, and marks the current view', () => {
    expect(sw).toContain('md:inline-flex')
    expect(sw).toContain('aria-current="page"')
    expect(sw).toContain("label: 'List'")
    expect(sw).toContain("label: 'Map'")
  })

  it('the pill is for phones: hidden from md on both views (ticket 348)', () => {
    expect(pill).toContain('data-view-pill=""')
    expect(pill).toContain("'md:hidden',")
    expect(pill).toContain("onMap && 'lift-over-map-sheet'")
    expect(pill).toContain("aria-label={onMap ? 'List View' : 'Map View'}")
    expect(pill).toContain('min-h-11 min-w-11')
  })

  it('both add Cue’s picks on the way to the map', () => {
    expect(sw).toContain("current === 'list' ? withCuePicks(href, picks) : href")
    expect(pill).toContain('href={onMap ? href : withCuePicks(href, picks)}')
  })
})

describe('call sites', () => {
  it('the search row ends in the switch, and the lists add the pill (ticket 348)', () => {
    const row = read('components/discovery/SearchRow.tsx')
    expect(row).toContain('<ViewSwitch current={view} href={viewHref} className="ml-auto shrink-0" refresh={bar.refresh} />')
    expect(row).toContain("{viewHref && view === 'list' && <ViewPill to=\"map\" href={viewHref} refresh={bar.refresh} />}")
    // Not in the grid any more: one spot, the same on both views.
    const grid = read('components/discovery/DiscoveryGrid.tsx')
    expect(grid).not.toContain('<ViewSwitch')
    expect(grid).not.toContain('<ViewPill')
    for (const page of [
      'app/(public)/discover/(index)/page.tsx',
      'app/(public)/discover/[citySlug]/page.tsx',
      'app/(public)/search/page.tsx',
    ]) {
      const src = read(page)
      expect(src, page).toContain('<SearchRow')
      expect(src, page).toContain('view="list"')
    }
  })

  it('the map uses the same search row in its top bar, and the pill on the sheet', () => {
    const bar = read('components/map/MapTopBar.tsx')
    expect(bar).toContain('<SearchRow')
    expect(bar).toContain('view="map"')
    expect(bar).toContain('viewHref={listHref(address)}')
    expect(read('components/map/MapPanel.tsx')).not.toContain('<ViewSwitch')
    expect(read('components/map/MapExplore.tsx')).toContain(
      '<ViewPill href={listHref(address)} to="list" refresh={refresh} />'
    )
  })

  it('the sheet’s own button is All Cards, so there are never two List buttons', () => {
    const sheet = read('components/map/MapBottomSheet.tsx')
    expect(sheet).toContain("{expanded ? 'Map' : 'All Cards'}")
    expect(sheet).not.toContain("'List'")
  })

  it('Cue’s answer on /search hands its picks to the switch, and takes them back', () => {
    const answer = read('components/discovery/CueSearchAnswer.tsx')
    expect(answer).toContain('setViewPicks(lastReply ? cuePickIds(lastReply) : null)')
    expect(answer).toContain('setViewPicks(null)')
  })

  it('a list with cue= shows Cue’s Picks with a Show All', () => {
    const grid = read('components/discovery/DiscoveryGrid.tsx')
    expect(grid).toContain('Cue’s Picks')
    expect(grid).toContain('Show All')
    for (const page of [
      'app/(public)/discover/(index)/page.tsx',
      'app/(public)/discover/[citySlug]/page.tsx',
      'app/(public)/search/page.tsx',
    ]) {
      const src = read(page)
      expect(src, page).toContain('loadListingsByIds(')
      expect(src, page).toContain('cuePicksShowAllHref={withoutCuePicks(')
    }
  })

  it('loadListingsByIds keeps the published, not-held rule', () => {
    const q = read('lib/listings/query.ts')
    const fn = q.slice(q.indexOf('export async function loadListingsByIds'))
    expect(fn).toContain(".eq('status', 'published')")
    expect(fn).toContain(".eq('discover_hold', false)")
  })
})

describe('the tour', () => {
  it('the map step keeps the pill out of its way', () => {
    const map = SITE_TOUR_STEPS.find((s) => s.off?.includes('[data-view-pill]'))
    expect(map).toBeTruthy()
  })
})
