// =============================================================================
// Ticket 312: Find Local Photographers and Videographers. The Find a Creative
// links go to the right category and stay near the owner's page: its map point
// first (25 miles), then its city, then the national list.
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  CREATIVE_CATEGORIES,
  CREATIVE_RADIUS_MILES,
  FindACreative,
  creativeHref,
  toCreativeNear,
} from '@/components/dashboard/FindACreative'
import { RADIUS_OPTIONS, parseLocationFromQuery } from '@/lib/listings/location-params'
import { searchSchema } from '@/lib/validations/search'

const ATLANTA = { lat: 33.748_995, lng: -84.387_982 }

function query(href: string) {
  const url = new URL(href, 'https://example.test')
  return { path: url.pathname, params: url.searchParams }
}

describe('Find a Creative categories', () => {
  it('sends photographers to the parent category, where they are filed', () => {
    expect(CREATIVE_CATEGORIES.map((c) => c.slug)).toEqual([
      'photography-videography',
      'graphic-design',
    ])
    expect(CREATIVE_CATEGORIES[0].label).toBe('Photographers & Videographers')
    expect(CREATIVE_CATEGORIES[1].label).toBe('Graphic Designers')
  })
})

describe('creativeHref', () => {
  it('looks within 25 miles of the page when it has a map point', () => {
    const href = creativeHref('photography-videography', 'atlanta-ga', ATLANTA)
    const { path, params } = query(href)
    expect(path).toBe('/discover')
    expect(params.get('category')).toBe('photography-videography')
    expect(params.get('lat')).toBe('33.749')
    expect(params.get('lng')).toBe('-84.388')
    expect(params.get('radius')).toBe('25')
    // No city filter on top: travelling pros in a nearby city still show.
    expect(params.has('city')).toBe(false)
  })

  it('rounds the point to three decimals so no exact address reaches the URL', () => {
    const href = creativeHref('graphic-design', null, { lat: 40.712_776_4, lng: -74.005_974_1 })
    expect(href).toBe('/discover?tab=creators&category=graphic-design&lat=40.713&lng=-74.006&radius=25')
  })

  it('builds a location the Discover page accepts whole', () => {
    expect(RADIUS_OPTIONS).toContain(CREATIVE_RADIUS_MILES)
    const { params } = query(creativeHref('photography-videography', null, ATLANTA))
    expect(parseLocationFromQuery((k) => params.get(k))).toEqual({
      lat: 33.749,
      lng: -84.388,
      radius: 25,
    })
    expect(searchSchema.safeParse(Object.fromEntries(params)).success).toBe(true)
  })

  it('falls back to the city when the page has no map point', () => {
    expect(creativeHref('photography-videography', 'atlanta-ga')).toBe(
      '/discover/atlanta-ga?tab=creators&category=photography-videography'
    )
    expect(creativeHref('photography-videography', 'atlanta-ga', null)).toBe(
      '/discover/atlanta-ga?tab=creators&category=photography-videography'
    )
  })

  it('falls back to the city when the map point is broken', () => {
    const broken = { lat: Number.NaN, lng: -84.388 }
    expect(creativeHref('graphic-design', 'atlanta-ga', broken)).toBe(
      '/discover/atlanta-ga?tab=creators&category=graphic-design'
    )
    expect(creativeHref('graphic-design', 'atlanta-ga', { lat: 95, lng: 10 })).toBe(
      '/discover/atlanta-ga?tab=creators&category=graphic-design'
    )
  })

  it('falls back to the national list with neither', () => {
    expect(creativeHref('photography-videography')).toBe('/discover?tab=creators&category=photography-videography')
    expect(creativeHref('graphic-design', null, null)).toBe('/discover?tab=creators&category=graphic-design')
  })
})

describe('toCreativeNear', () => {
  it('reads numbers and numeric strings', () => {
    expect(toCreativeNear(33.7, -84.4)).toEqual({ lat: 33.7, lng: -84.4 })
    expect(toCreativeNear('33.7', '-84.4')).toEqual({ lat: 33.7, lng: -84.4 })
  })

  it('drops a missing, empty or out-of-range point', () => {
    expect(toCreativeNear(null, -84.4)).toBeNull()
    expect(toCreativeNear(33.7, undefined)).toBeNull()
    expect(toCreativeNear('', '')).toBeNull()
    expect(toCreativeNear('abc', 1)).toBeNull()
    expect(toCreativeNear(91, 0)).toBeNull()
    expect(toCreativeNear(0, 181)).toBeNull()
  })
})

describe('FindACreative', () => {
  it('shows the full box with local links when the page has a map point', () => {
    const html = renderToStaticMarkup(createElement(FindACreative, { near: ATLANTA }))
    expect(html).toContain('Need Better Photos or Video?')
    expect(html).toContain('Find local ')
    expect(html).toContain('>Photographers &amp; Videographers</a>')
    expect(html).toContain('>Graphic Designers</a>')
    expect(html).toContain('on The BLACQList.')
    expect(html).toContain(
      'href="/discover?tab=creators&amp;category=photography-videography&amp;lat=33.749&amp;lng=-84.388&amp;radius=25"'
    )
    expect(html).toContain('href="/discover?tab=creators&amp;category=graphic-design&amp;lat=33.749')
  })

  it('shows one soft line for photographers and videographers', () => {
    const soft = renderToStaticMarkup(
      createElement(FindACreative, { soft: true, citySlug: 'atlanta-ga' })
    )
    expect(soft).toContain('data-find-a-creative="soft"')
    expect(soft).toContain('Need better photos or video? Find local ')
    expect(soft).toContain('/discover/atlanta-ga?tab=creators&amp;category=photography-videography')
    expect(soft).not.toContain('graphic-design')
    expect(soft).toContain('on The BLACQList.')
  })

  it('does not say local when it only has the national list', () => {
    const soft = renderToStaticMarkup(createElement(FindACreative, { soft: true }))
    expect(soft).not.toContain('local')
    expect(soft).toContain('Need better photos or video? Find ')
  })
})
