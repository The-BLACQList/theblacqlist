// =============================================================================
// Ticket 388 (My Account round 2): Your Places, Updated.
//   * places with news lead, newest news first; the rest keep save order
//   * one label per place (its newest news); New Near You is not a saved place
//   * the card goes to the news when there is news, else the place page
//   * nothing saved: Start Your List, pointing to Discover
//   * on the page: after Tune, with Since You Last Came and Recently Saved retired
//     under FEATURE_ACCOUNT_FOR_YOU, and the visit window moved on once
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('@/components/home/CardCarousel', () => ({
  CardCarousel: (props: { ariaLabel: string; children: unknown }) =>
    createElement('div', { 'data-marker': 'row', 'aria-label': props.ariaLabel }, props.children as never),
}))

import { YourPlaces } from '@/components/account/forYou/YourPlaces'
import type { SinceItem } from '@/lib/account/sinceLastCame'
import { composeYourPlaces, PLACES_ROW, type SavedPlace } from '@/lib/account/yourPlaces'

const place = (id: string): SavedPlace => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/atlanta/business/${id}`,
  imageSrc: `https://img.test/${id}.jpg`,
  categoryName: 'Beauty & Grooming',
  cityName: 'Atlanta',
})

const item = (listingId: string, kind: SinceItem['kind'], at: number, title = `${kind} ${listingId}`): SinceItem => ({
  key: `${kind}:${listingId}:${at}`,
  kind,
  title,
  byline: `Place ${listingId}`,
  href: `/news/${listingId}/${at}`,
  listingId,
  at,
})

describe('composeYourPlaces', () => {
  const saved = ['a', 'b', 'c', 'd'].map(place)

  it('leads with places that have news, newest first, then keeps save order', () => {
    const out = composeYourPlaces(saved, [item('c', 'post', 100), item('d', 'deal', 300)], 'Since Mon, Dec 14')
    expect(out.places.map((p) => p.listingId)).toEqual(['d', 'c', 'a', 'b'])
    expect(out.updated).toBe(2)
    expect(out.label).toBe('Since Mon, Dec 14')
  })

  it('gives each place one label, from its newest news', () => {
    const out = composeYourPlaces(saved, [item('b', 'event', 50), item('b', 'deal', 200), item('b', 'post', 120)], null)
    const b = out.places[0]!
    expect(b.listingId).toBe('b')
    expect(b.news?.label).toBe('New Deal')
    expect(b.news?.href).toBe('/news/b/200')
    expect(out.updated).toBe(1)
  })

  it('leaves out New Near You: those places are not saved', () => {
    const out = composeYourPlaces(saved, [item('z', 'new', 999), item('a', 'new', 999)], null)
    expect(out.places.map((p) => p.listingId)).toEqual(['a', 'b', 'c', 'd'])
    expect(out.updated).toBe(0)
    expect(out.places.every((p) => p.news === null)).toBe(true)
  })

  it('shows a place once and caps the row', () => {
    const many = Array.from({ length: PLACES_ROW + 4 }, (_, i) => place(`p${i}`))
    const out = composeYourPlaces([...many, place('p0')], [], null)
    expect(out.places).toHaveLength(PLACES_ROW)
    expect(new Set(out.places.map((p) => p.listingId)).size).toBe(PLACES_ROW)
  })

  it('a place with news saved long ago still leads', () => {
    const many = Array.from({ length: PLACES_ROW }, (_, i) => place(`p${i}`))
    const out = composeYourPlaces([...many, place('old')], [item('old', 'event', 10)], null)
    expect(out.places[0]?.listingId).toBe('old')
    expect(out.places).toHaveLength(PLACES_ROW)
  })
})

describe('the Your Places row', () => {
  it('shows the label and the news, and links the card to the news', () => {
    const data = composeYourPlaces(
      [place('a'), place('b')],
      [item('a', 'post', 100, 'Holiday Hours Are Here')],
      'Since Mon, Dec 14'
    )
    const html = renderToStaticMarkup(createElement(YourPlaces, { data, savedCount: 7 }))
    expect(html).toContain('Your Places, Updated')
    expect(html).toContain('1 place has news · Since Mon, Dec 14')
    expect(html).toContain('All Saved (7)')
    expect(html).toContain('New Post')
    expect(html).toContain('Holiday Hours Are Here')
    expect(html).toContain('href="/news/a/100"')
    // No news: the place page and its category and city.
    expect(html).toContain('href="/atlanta/business/b"')
    expect(html).toContain('Beauty &amp; Grooming · Atlanta')
  })

  it('says it quietly when no place has news', () => {
    const html = renderToStaticMarkup(createElement(YourPlaces, { data: composeYourPlaces([place('a')], [], null), savedCount: 1 }))
    expect(html).toContain('No news since you last came. It shows up here first.')
    expect(html).not.toContain('New Post')
  })

  it('with nothing saved, offers Start Your List and Discover', () => {
    const html = renderToStaticMarkup(createElement(YourPlaces, { data: composeYourPlaces([], [], null), savedCount: 0 }))
    expect(html).toContain('Start Your List')
    expect(html).toContain('Save places you want to try.')
    expect(html).toContain('href="/discover"')
    expect(html).toContain('Discover Businesses')
    expect(html).not.toContain('Your Places, Updated')
  })
})

describe('the For You page', () => {
  // 389 moved the For You page into ForYouHome; the page hands over to it.
  const src = readFileSync(path.join(process.cwd(), 'app/account/(overview)/page.tsx'), 'utf8')
  const forYou = src.slice(src.indexOf('if (forYou) {'), src.indexOf('if (memberHome) {'))
  const home = readFileSync(path.join(process.cwd(), 'components/account/forYou/ForYouHome.tsx'), 'utf8')

  it('puts Your Places after Tune Your Picks', () => {
    expect(home.indexOf('<TuneChips')).toBeGreaterThan(-1)
    expect(home.indexOf('<YourPlacesIsland')).toBeGreaterThan(home.indexOf('<TuneChips'))
  })

  it('retires Since You Last Came and Recently Saved there, and keeps them elsewhere', () => {
    expect(forYou).toContain('<ForYouHome')
    expect(forYou).not.toContain('{recentlySaved}')
    expect(forYou).not.toContain('{notes}')
    expect(home).not.toContain('NotesIsland')
    expect(home).not.toContain('SinceYouLastCame')
    expect(src.slice(src.indexOf('if (memberHome) {'))).toContain('{recentlySaved}')
  })

  it('moves the visit window on from Your Places', () => {
    const island = readFileSync(path.join(process.cwd(), 'components/account/forYou/YourPlacesIsland.tsx'), 'utf8')
    expect(island).toContain('after(() => bumpVisit(')
  })
})
