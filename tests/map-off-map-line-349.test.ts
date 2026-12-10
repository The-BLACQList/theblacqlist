// Ticket 349: a search's results with no pin get a line on the map, never a
// silent gap (founder 2026-12-10, "One search, two views"). Staging (10 Dec):
// of 187 published pages with no pin only 14 are online; 98 are storefronts
// without a point and 65 serve an area, so the line says "Not on the Map".

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OffMapLine } from '@/components/map/OffMapLine'
import { offMapCount } from '@/lib/map/offMap'

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')

describe('offMapCount', () => {
  it('is Discover’s total less the pins', () => {
    expect(offMapCount(42, 34)).toEqual({ onMap: 34, off: 8 })
  })

  it('is null when every result has a pin, so no zero shows', () => {
    expect(offMapCount(34, 34)).toBeNull()
    expect(offMapCount(0, 0)).toBeNull()
  })

  it('never goes below zero', () => {
    expect(offMapCount(3, 5)).toBeNull()
  })
})

describe('OffMapLine', () => {
  it('says both counts and links to the list with the search', () => {
    const html = renderToStaticMarkup(
      createElement(OffMapLine, { offMap: { onMap: 1234, off: 8 }, href: '/discover?q=hair' })
    )
    expect(html).toContain('data-off-map=""')
    expect(html).toContain('1,234 on the Map · 8 Not on the Map ·')
    expect(html).toContain('href="/discover?q=hair"')
    expect(html).toContain('See in List')
    expect(html).not.toMatch(/Online-Only/)
  })
})

describe('where the line shows', () => {
  it('the map counts it from the search answer, not for Cue or Near Me', () => {
    const explore = read('components/map/MapExplore.tsx')
    expect(explore).toContain('filters.searchIds && search.answer && !showingCue && !near')
    expect(explore).toContain('offMapCount(search.answer.total, filtered.length)')
    expect(explore).toMatch(/discoverHref: listHref\(address\),\n\s+offMap,/)
  })

  it('the computer panel and the phone sheet both show it, once loaded', () => {
    const panel = read('components/map/MapPanel.tsx')
    expect(panel).toContain('{offMap && !loading && !loadError && <OffMapLine')
    const sheet = read('components/map/MapBottomSheet.tsx')
    expect(sheet).toContain('const offMap = !loading && !loadError ? props.offMap : null')
    expect(sheet).toMatch(/<OffMapLine\s+offMap={offMap}/)
    // A short screen keeps its map: the count rides on the heading instead.
    expect(sheet).toContain('map-short:inline')
    expect(sheet).toContain('map-short:hidden')
    expect(sheet).toContain('Not on the Map')
  })
})
