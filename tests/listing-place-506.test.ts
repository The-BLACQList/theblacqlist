// Ticket 506: a listing outside our cities shows its own town. It used to read
// "Online" in search results and "Multiple Locations" on its card.

import { describe, expect, it } from 'vitest'
import { getEntityHref, getLocationString } from '@/lib/listings/cardFacts'
import { listingPlace, ownTown, placeLabel, stateSpellings } from '@/lib/listings/place'
import { mapRow, NESTED_SELECT, type RawRow } from '@/lib/listings/query'
import type { DiscoveryEntity } from '@/types'

const ATLANTA = { name: 'Atlanta', slug: 'atlanta-ga', states: { code: 'GA' } }

function row(over: Partial<RawRow>): RawRow {
  return {
    id: '1', slug: 'red-stick-books', name: 'Red Stick Books', tagline: null,
    entity_type: 'business', location_type: 'physical', category_id: null,
    trust_tier: 'unclaimed', tier: 'free', ownership_label: 'black_owned',
    is_featured: false, is_sponsored: false, logo_path: null, cover_image_path: null,
    avg_rating: null, review_count: 0, save_count: 0, categories: null, cities: null,
    listing_details_business: { description: null, city_text: 'Baton Rouge', state: 'LA' },
    ...over,
  }
}
const card = (over: Partial<RawRow> = {}): DiscoveryEntity => mapRow(row(over))

describe('the town on a card', () => {
  it('shows a shop outside our cities by its own town', () => {
    expect(getLocationString(card(), true)).toBe('Baton Rouge, LA')
    expect(getLocationString(card({ location_type: 'service_area' }), true)).toBe('Baton Rouge, LA · Comes to You')
  })
  it('never invents a city link for it', () => {
    expect(card().city).toBeNull()
    expect(getEntityHref(card())).toBe('/online/business/red-stick-books')
  })
  it('keeps the linked city first, and leaves those cards as they were', () => {
    const metro = card({ cities: ATLANTA, listing_details_business: { description: null, city_text: 'College Park', state: 'GA' } })
    expect(getLocationString(metro, true)).toBe('Atlanta, GA')
    expect(metro).not.toHaveProperty('town')
  })
  it('keeps online and ships-nationwide businesses without a town', () => {
    expect(card({ location_type: 'virtual' }).town).toBeNull()
    expect(getLocationString(card({ location_type: 'virtual' }), true)).toBe('Online only')
    expect(placeLabel(card({ location_type: 'national' }))).toBeNull()
  })
  it('reads the town in the shared select', () => {
    expect(NESTED_SELECT).toMatch(/listing_details_business\([^)]*city_text, state/)
  })
})

describe('the town on a page', () => {
  const page = { location_type: 'physical' as const, city: null, details: { city_name: 'Norfolk', state_abbr: 'VA' } }
  it('comes from the details when no city is linked', () => {
    expect(placeLabel(page)).toBe('Norfolk, VA')
    expect(listingPlace({ ...page, city: { name: 'Atlanta', state_abbr: 'GA' } })?.name).toBe('Atlanta')
  })
  it('shows a state by its code however the owner typed it', () => {
    for (const typed of ['ny', 'NY', ' New York ', 'new york', 'N.Y.'])
      expect(placeLabel({ ...page, details: { city_name: 'Buffalo', state_abbr: typed } })).toBe('Buffalo, NY')
    expect(ownTown('physical', 'Toronto', 'Ontario')?.state_abbr).toBe('Ontario')
  })
  it('matches a state in the ways it is stored', () => {
    expect(stateSpellings('NY')).toEqual(['NY', 'ny', 'New York', 'new york'])
    expect(stateSpellings('Ontario')).toEqual(['Ontario'])
  })
  it('is empty when nobody typed a town', () => {
    expect(ownTown('physical', '  ', 'VA')).toBeNull()
    expect(placeLabel({ ...page, details: { city_name: 'Norfolk', state_abbr: null } })).toBe('Norfolk')
  })
})
