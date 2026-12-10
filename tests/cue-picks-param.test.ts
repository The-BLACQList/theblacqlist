// Ticket 347: Cue's picks in the address (cue=<id>.<id>…), so they carry
// between the list and the map. Only listing ids travel, never words.

import { describe, expect, it } from 'vitest'
import {
  CUE_PICKS_MAX,
  cuePicksValue,
  parseCuePicks,
  withoutCuePicks,
} from '@/lib/listings/cuePicksParam'
import { withCuePicks } from '@/lib/assistant/viewPicks'

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`

describe('parseCuePicks', () => {
  it('reads ids in Cue’s order', () => {
    expect(parseCuePicks(`${id(2)}.${id(1)}`)).toEqual([id(2), id(1)])
  })

  it('nothing, or nothing valid, is null', () => {
    expect(parseCuePicks(null)).toBeNull()
    expect(parseCuePicks('')).toBeNull()
    expect(parseCuePicks('hair.<script>')).toBeNull()
  })

  it('skips bad ids, lowercases, drops repeats, keeps at most six', () => {
    expect(parseCuePicks(`x.${id(1).toUpperCase()}.${id(1)}`)).toEqual([id(1)])
    const many = [1, 2, 3, 4, 5, 6, 7, 8].map(id).join('.')
    expect(parseCuePicks(many)).toHaveLength(CUE_PICKS_MAX)
  })
})

describe('cuePicksValue', () => {
  it('joins valid ids with dots, and none is empty', () => {
    expect(cuePicksValue([id(1), id(2)])).toBe(`${id(1)}.${id(2)}`)
    expect(cuePicksValue([])).toBe('')
    expect(cuePicksValue(['nope'])).toBe('')
  })
})

describe('withoutCuePicks (Show All)', () => {
  it('keeps the search and drops the picks and the page', () => {
    expect(withoutCuePicks('/discover', { q: 'hair', cue: id(1), page: '2', tab: undefined })).toBe(
      '/discover?q=hair'
    )
    expect(withoutCuePicks('/search', { cue: id(1) })).toBe('/search')
  })
})

describe('withCuePicks (the switch on Cue’s search page)', () => {
  it('adds the picks to the map link', () => {
    expect(withCuePicks('/map?q=hair&list=search', [id(1)])).toBe(
      `/map?q=hair&list=search&cue=${id(1)}`
    )
    expect(withCuePicks('/map', [id(1)])).toBe(`/map?cue=${id(1)}`)
  })

  it('leaves the link alone with no picks, or when it already names some', () => {
    expect(withCuePicks('/map?q=hair', null)).toBe('/map?q=hair')
    expect(withCuePicks('/map?q=hair', [])).toBe('/map?q=hair')
    expect(withCuePicks(`/map?cue=${id(2)}`, [id(1)])).toBe(`/map?cue=${id(2)}`)
  })
})
