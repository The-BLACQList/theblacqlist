// Ticket 438: the map leads its page, and the map and the list add up.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { MapCountLines } from '@/components/map/MapCountLines'
import { countOffMap, offMapIn, offMapWords, onMapHeading } from '@/lib/map/mapCounts'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('the counts', () => {
  const noPoint = [
    { id: 'a', citySlug: 'atlanta-ga' },
    { id: 'b', citySlug: 'atlanta-ga' },
    { id: 'c', citySlug: 'chicago-il' },
    { id: 'd', citySlug: null },
    { id: 'not-a-match', citySlug: 'atlanta-ga' },
  ]
  const byCity = countOffMap(['a', 'b', 'c', 'd', 'has-a-pin'], noPoint)

  it('counts the matches with no point, by city', () => {
    expect(byCity).toEqual({ 'atlanta-ga': 2, 'chicago-il': 1, '': 1 })
  })

  it('gives one city its own, and no city all of them', () => {
    expect(offMapIn(byCity, 'atlanta-ga')).toBe(2)
    expect(offMapIn(byCity, 'houston-tx')).toBe(0)
    expect(offMapIn(byCity, null)).toBe(4)
  })

  it('says nothing when the server sent no count', () => {
    expect(offMapIn(undefined, null)).toBeNull()
    expect(offMapIn(null, 'atlanta-ga')).toBeNull()
    expect(offMapIn({}, 'constructor')).toBe(0)
  })
})

describe('the words', () => {
  it('heads the list with what is on the map', () => {
    expect(onMapHeading(671, null)).toBe('671 On the Map')
    expect(onMapHeading(1200, 'businesses')).toBe('1,200 On the Map')
    expect(onMapHeading(1, 'creators')).toBe('1 Creator On the Map')
    expect(onMapHeading(12, 'events')).toBe('12 Events On the Map')
  })

  it('is true of a business that will never have a point, so it does not say "yet"', () => {
    expect(offMapWords(94, 671)).toBe('94 more have no map location.')
    expect(offMapWords(1, 10)).toBe('1 more has no map location.')
    expect(offMapWords(1, 0)).toBe('1 has no map location.')
  })
})

describe('the line under the heading', () => {
  const line = (off: number | null, onBack: (() => void) | null = null) =>
    renderToStaticMarkup(h(MapCountLines, { counts: { onMap: 10, off }, href: '/discover?q=hair', onBack }))

  it('leads to the same search in the list', () => {
    expect(line(3)).toContain('href="/discover?q=hair"')
    expect(line(3)).toContain('See Them in the List')
    expect(line(1)).toContain('See It in the List')
  })

  it('goes away at zero, and while the count is not known', () => {
    expect(line(0)).toBe('')
    expect(line(null)).toBe('')
  })

  it('offers the way back after opening one business', () => {
    const html = line(3, () => {})
    expect(html).toContain('Back to the Businesses in View')
    expect(html).not.toContain('no map location')
  })
})

describe('the flag', () => {
  it('leaves the search answer as it was when off', () => {
    const route = read('app/api/map/search/route.ts')
    expect(route).toContain("isFeatureEnabled('discoverRefresh')")
  })

  it('keeps the map credit above the phone sheet', () => {
    expect(read('app/globals.css')).toMatch(
      /\[data-discover='new'\] \[data-tour='map'\] \.maplibregl-ctrl-bottom-right \{\s*bottom: var\(--map-sheet-h/
    )
  })
})
