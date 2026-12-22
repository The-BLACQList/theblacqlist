// =============================================================================
// Ticket 410 (My Account round 3, C's first visit; founder 2026-12-19).
//   * no home place and no saves: Welcome, the City card, A Few Places to Start
//   * the start places ship anywhere (virtual, national), one per category first
//   * no city or neighborhood named on a card (R04/R05); no grey icon tiles (E3)
//   * once a city is saved (or something saved), the page is 409's
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('@/components/ui/save-icon-button', () => ({
  SaveIconButton: (props: { listingName: string }) =>
    createElement('button', { 'data-marker': 'save', 'aria-label': `Save ${props.listingName}` }),
}))

import { START_SUB, StartPlaces } from '@/components/account/refresh/member/StartPlaces'
import {
  chooseStartPlaces,
  isNewMember,
  SHIPS_ANYWHERE,
  START_PLACES,
  startFact,
  welcomeLine,
  type StartPlace,
} from '@/lib/account/refresh/member'

const start = (id: string, over: Partial<StartPlace> = {}): StartPlace => ({
  listingId: id,
  name: `Kiln ${id}`,
  href: `/online/business/${id}`,
  imageSrc: null,
  categoryId: `cat-${id}`,
  categoryName: 'Home & Gifts',
  how: 'Ships Nationwide',
  ...over,
})

describe('who gets the first visit', () => {
  it('is a member with no home place and nothing saved', () => {
    expect(isNewMember({ hasPlace: false, savedCount: 0 })).toBe(true)
    expect(isNewMember({ hasPlace: true, savedCount: 0 })).toBe(false) // a city saved: 409
    expect(isNewMember({ hasPlace: false, savedCount: 2 })).toBe(false)
  })

  it('welcomes them by name', () => {
    expect(welcomeLine('Ana')).toBe('Welcome, Ana.')
    expect(welcomeLine('  ')).toBe('Welcome.')
    expect(welcomeLine(null)).toBe('Welcome.')
  })
})

describe('A Few Places to Start', () => {
  it('reads only pages that reach anyone', () => {
    expect([...SHIPS_ANYWHERE]).toEqual(['virtual', 'national'])
  })

  it('takes four, one per category first, with photos leading', () => {
    const rows = [
      start('a', { categoryId: 'candles' }),
      start('b', { categoryId: 'candles', imageSrc: '/b.webp' }),
      start('c', { categoryId: 'books' }),
      start('d', { categoryId: 'books' }),
      start('e', { categoryId: 'tea' }),
    ]
    const out = chooseStartPlaces(rows)
    expect(out).toHaveLength(START_PLACES)
    expect(out.map((p) => p.listingId)).toEqual(['b', 'c', 'e', 'a'])
  })

  it('gives each card one fact with no place name in it', () => {
    expect(startFact(start('a'))).toBe('Ships Nationwide · Home & Gifts')
    expect(startFact(start('a', { how: 'Online Only', categoryName: null }))).toBe('Online Only')
  })

  const out = renderToStaticMarkup(
    createElement(StartPlaces, { places: [start('a', { imageSrc: '/a.webp' }), start('b'), start('c'), start('d')] })
  )

  it('has the heading, the sub line and four cards', () => {
    expect(out).toContain('A Few Places to Start')
    expect(out).toContain(START_SUB)
    expect(out.match(/<li[ >]/g)).toHaveLength(4)
    expect(out.match(/data-type-led="true"/g)).toHaveLength(3)
    expect(out.match(/<img /g)).toHaveLength(1)
  })

  it('never names a city or neighborhood in the words', () => {
    const text = out.replace(/<[^>]+>/g, ' ')
    expect(text).not.toMatch(/\b(near|in) [A-Z]/)
    expect(START_SUB).not.toMatch(/[A-Z][a-z]+ [A-Z]/) // no proper place name
  })

  it('shows nothing when no page ships anywhere yet', () => {
    expect(renderToStaticMarkup(createElement(StartPlaces, { places: [] }))).toBe('')
  })
})

describe('the page', () => {
  const home = readFileSync(path.join(process.cwd(), 'components/account/refresh/member/RefreshMemberHome.tsx'), 'utf8')
  const fresh = readFileSync(path.join(process.cwd(), 'components/account/refresh/member/NewMemberHome.tsx'), 'utf8')
  const data = readFileSync(path.join(process.cwd(), 'lib/account/refresh/startPlacesData.ts'), 'utf8')

  it('sends a new member to the first-visit page', () => {
    expect(home).toMatch(/if \(isNewMember\(\{ hasPlace: home\.hasPlace, savedCount \}\)\) \{\s*return <NewMemberHome/)
  })

  it('keeps the order: welcome, the City card, start places, rows', () => {
    const order = ['<ForYouGreeting', '<CityAskCard', '<StartPlacesIsland', '<AccountRows', '<MemberFooter'].map((t) => fresh.indexOf(t))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(fresh).toContain('cityName={null}')
    expect(fresh).toContain("Let&apos;s find your places.")
  })

  it('reads published pages by how they operate, no city column shown', () => {
    expect(data).toContain(".in('location_type', [...SHIPS_ANYWHERE])")
    expect(data).toContain(".eq('status', 'published')")
    expect(data).not.toMatch(/cities[^)]*\bname\b/)
  })
})
