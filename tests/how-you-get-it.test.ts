// =============================================================================
// Ticket 322: How You Get It
// =============================================================================
// Four shopper words over the six stored location_type values. The URL keeps
// the stored values, so the search and every old link are unchanged. `hybrid`
// (a storefront that also ships) sits in two groups, which is the one subtle
// part these tests pin.
// =============================================================================

import { describe, it, expect } from 'vitest'

import {
  HOW_YOU_GET_IT,
  HOW_YOU_GET_IT_TITLE,
  VALID_LOCATION_TYPES,
} from '@/lib/constants/listing'
import {
  activeHowYouGetIt,
  howYouGetItChips,
  howYouGetItValues,
  isHowYouGetItOn,
  removeHowYouGetItChip,
  toggleHowYouGetIt,
} from '@/lib/listings/howYouGetIt'
import { searchSchema } from '@/lib/validations/search'

describe('the groups', () => {
  it('are the four approved words, in order', () => {
    expect(HOW_YOU_GET_IT_TITLE).toBe('How You Get It')
    expect(HOW_YOU_GET_IT.map((g) => g.label)).toEqual([
      'Visit Them',
      'They Come to You',
      'Online & Shipped',
      'Pop-Ups & Markets',
    ])
  })

  it('cover every stored value, and only stored values', () => {
    const covered = new Set(HOW_YOU_GET_IT.flatMap((g) => [...g.values]))
    expect([...covered].sort()).toEqual([...VALID_LOCATION_TYPES].sort())
  })

  it('put hybrid in Visit Them and in Online & Shipped', () => {
    expect(howYouGetItValues(['visit'])).toEqual(['physical', 'hybrid'])
    expect(howYouGetItValues(['online'])).toEqual(['virtual', 'national', 'hybrid'])
    expect(howYouGetItValues(['come', 'online'])).toEqual(['service_area', 'virtual', 'national', 'hybrid'])
  })

  it('build URLs the search validator accepts', () => {
    for (const g of HOW_YOU_GET_IT) {
      const parsed = searchSchema.safeParse({ location_type: g.values.join(',') })
      expect(parsed.success, g.id).toBe(true)
    }
  })
})

describe('toggleHowYouGetIt', () => {
  it('turns a group on by adding its values', () => {
    expect(toggleHowYouGetIt([], 'visit')).toEqual(['physical', 'hybrid'])
    expect(toggleHowYouGetIt(['service_area'], 'popup')).toEqual(['service_area', 'traveling'])
  })

  it('turns a group off without taking hybrid from another group still on', () => {
    const both = toggleHowYouGetIt(toggleHowYouGetIt([], 'visit'), 'online')
    expect(activeHowYouGetIt(both)).toEqual(['visit', 'online'])
    const onlineOnly = toggleHowYouGetIt(both, 'visit')
    expect(onlineOnly.sort()).toEqual(['hybrid', 'national', 'virtual'])
    expect(isHowYouGetItOn(onlineOnly, 'online')).toBe(true)
    expect(isHowYouGetItOn(onlineOnly, 'visit')).toBe(false)
  })

  it('a half-set group from an old link turns fully on with one tap', () => {
    expect(isHowYouGetItOn(['virtual'], 'online')).toBe(false)
    expect(toggleHowYouGetIt(['virtual'], 'online')).toEqual(['virtual', 'national', 'hybrid'])
  })

  it('leaves values no full group holds alone when another group goes off', () => {
    expect(toggleHowYouGetIt(['traveling', 'virtual'], 'popup')).toEqual(['virtual'])
  })
})

describe('chips', () => {
  it('one chip per word, not per value', () => {
    expect(howYouGetItChips(['physical', 'hybrid']).map((c) => c.label)).toEqual(['Visit Them'])
    expect(
      howYouGetItChips(['service_area', 'virtual', 'national', 'hybrid']).map((c) => c.label)
    ).toEqual(['They Come to You', 'Online & Shipped'])
  })

  it('a leftover value from an old link still gets a chip to remove', () => {
    const chips = howYouGetItChips(['virtual', 'oops'])
    expect(chips.map((c) => c.label)).toEqual(['Online & Shipped', 'oops'])
    expect(chips[0]!.values).toEqual(['virtual'])
  })

  it("a chip's × keeps what another chip still needs", () => {
    const sel = ['physical', 'hybrid', 'virtual', 'national']
    const chips = howYouGetItChips(sel)
    expect(chips.map((c) => c.label)).toEqual(['Visit Them', 'Online & Shipped'])
    const afterVisit = removeHowYouGetItChip(sel, chips[0]!)
    expect(afterVisit).toEqual(['hybrid', 'virtual', 'national'])
    expect(activeHowYouGetIt(afterVisit)).toEqual(['online'])
    expect(removeHowYouGetItChip(afterVisit, howYouGetItChips(afterVisit)[0]!)).toEqual([])
  })

  it('the Products & Services door arrives as two chips', () => {
    const door = howYouGetItValues(['come', 'online'])
    expect(howYouGetItChips(door).map((c) => c.label)).toEqual(['They Come to You', 'Online & Shipped'])
  })
})
