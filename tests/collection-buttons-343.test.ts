// =============================================================================
// Ticket 343: Professionals and Products & Services on the Discover bar
// =============================================================================
// [Decision - founder, 2026-12-09] "I do not see in the filters how I would
// personally filter for professionals or products & services." Pick: two
// buttons on the Businesses tab's Quick Bar, the same filters as the home
// doors of the same names. Tabs stay Businesses · Creators · Events.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, it, expect } from 'vitest'

import {
  PRODUCTS_SERVICES_GROUPS,
  howYouGetItValues,
  isProductsServicesOn,
  toggleHowYouGetIt,
  toggleProductsServices,
} from '@/lib/listings/howYouGetIt'
import { BAR_COLLECTION_TYPE, barShown } from '@/lib/listings/quickBar'
import { PRODUCTS_DOOR_VALUES } from '@/components/home/TheAvenues'

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8')

const DOOR = howYouGetItValues(['come', 'online'])

describe('Products & Services button', () => {
  it('is the home door: They Come to You + Online & Shipped', () => {
    expect(PRODUCTS_SERVICES_GROUPS).toEqual(['come', 'online'])
    expect(PRODUCTS_DOOR_VALUES).toEqual(DOOR)
  })

  it('a tap from nothing sets the door values; a second tap clears them', () => {
    const on = toggleProductsServices([])
    expect(on).toEqual(DOOR)
    expect(isProductsServicesOn(on)).toBe(true)
    expect(toggleProductsServices(on)).toEqual([])
  })

  it('reads on for the door link in any order', () => {
    expect(isProductsServicesOn([...DOOR].reverse())).toBe(true)
  })

  it('built from the How You Get It menu, it reads on too', () => {
    const viaMenu = toggleHowYouGetIt(toggleHowYouGetIt([], 'come'), 'online')
    expect(isProductsServicesOn(viaMenu)).toBe(true)
  })

  it('reads off with only one of the two groups, or with Visit Them as well', () => {
    expect(isProductsServicesOn(howYouGetItValues(['online']))).toBe(false)
    expect(isProductsServicesOn(howYouGetItValues(['come']))).toBe(false)
    const plusVisit = howYouGetItValues(['visit', 'come', 'online'])
    expect(isProductsServicesOn(plusVisit)).toBe(false)
  })

  it('a tap while it reads off replaces the pick with the door, as the door link does', () => {
    expect(toggleProductsServices(howYouGetItValues(['visit']))).toEqual(DOOR)
  })
})

describe('Professionals button', () => {
  it('is the home door collection', () => {
    expect(BAR_COLLECTION_TYPE).toBe('professional')
    expect(read('components/home/TheAvenues.tsx')).toContain("href: '/discover?type=professional'")
  })

  it('gets no chip on Businesses while the button shows it', () => {
    expect(barShown('businesses', { locationTypes: [], type: 'professional' }).keys).toContain(
      'type'
    )
  })

  it('any other collection keeps its chip so it can be cleared', () => {
    for (const type of ['restaurant', 'service_provider', null])
      expect(barShown('businesses', { locationTypes: [], type }).keys).not.toContain('type')
  })

  it('the chip list honours the hidden key', () => {
    expect(read('components/discovery/ActiveFilterChips.tsx')).toContain(
      "if (type && shows('type'))"
    )
  })

  it('both Discover pages pass the type to barShown', () => {
    for (const file of [
      'app/(public)/discover/(index)/page.tsx',
      'app/(public)/discover/[citySlug]/page.tsx',
    ])
      expect(read(file), file).toMatch(/barShown\(tab, \{[^}]*type: params\.type \?\? null,/)
  })
})

describe('the bar', () => {
  const src = read('components/discovery/QuickBar.tsx')

  it('shows both buttons on the Businesses tab only, before Near Me', () => {
    const pro = src.indexOf('Professionals\n')
    const ps = src.indexOf('Products & Services\n')
    const near = src.indexOf('{nearMeButton}')
    expect(pro).toBeGreaterThan(-1)
    expect(ps).toBeGreaterThan(pro)
    expect(near).toBeGreaterThan(ps)
    // Each sits in its own Businesses-only block.
    const before = (i: number) => src.slice(src.lastIndexOf('{tab ===', i), i)
    expect(before(pro)).toContain("{tab === 'businesses' && (")
    expect(before(ps)).toContain("{tab === 'businesses' && (")
  })

  it('the buttons set the same URL keys as the doors', () => {
    expect(src).toContain("setParam('type', professionals ? '' : BAR_COLLECTION_TYPE)")
    expect(src).toContain(
      "setParam('location_type', toggleProductsServices(locationTypes).join(','))"
    )
  })

  it('the skeleton keeps room for them on Businesses', () => {
    const skeleton = src.slice(src.indexOf('export function QuickBarSkeleton'))
    expect(skeleton.match(/tab === 'businesses' && <div/g)?.length).toBe(2)
  })
})
