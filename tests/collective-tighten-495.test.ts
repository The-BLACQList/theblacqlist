import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  isChainLink,
  spotlightFor,
  stringCrowd,
  trailSpotlight,
} from '@/lib/spend/silo-spotlight'

// Ticket 495: only the string stays lit. Everything around it dims, for a pick
// and for Follow a Dollar.

const b = (id: string, floorIndex: number, linked = true) => ({ id, floorIndex, linked })
const BUSINESSES = [
  b('cafe', 1),
  b('deli', 1, false),
  b('bakery', 2),
  b('mill', 3),
  b('farm', 4),
  b('salon', 1),
]
const SUPPLY = [
  { from: 'cafe', to: 'bakery' },
  { from: 'deli', to: 'bakery' },
  { from: 'bakery', to: 'mill' },
  { from: 'mill', to: 'farm' },
]

describe('whose Shoppers line is on the string', () => {
  it('is the shops at the top of it and the pick itself', () => {
    const spot = spotlightFor('mill', SUPPLY)!
    expect([...stringCrowd(spot, 'mill', BUSINESSES)].sort()).toEqual(['cafe', 'mill'])
  })

  it('never invents a line for a business with no counted receipts', () => {
    const spot = spotlightFor('bakery', SUPPLY)!
    expect(stringCrowd(spot, 'bakery', BUSINESSES).has('deli')).toBe(false)
  })

  it('is just the pick in Live, where businesses have no lines between them', () => {
    const spot = spotlightFor('salon', [])!
    expect([...stringCrowd(spot, 'salon', BUSINESSES)]).toEqual(['salon'])
  })
})

describe('Follow a Dollar as a string', () => {
  it('lights its own stops and no supply line: the trail draws those', () => {
    const spot = trailSpotlight(['cafe', 'bakery', 'mill'])
    expect(spot.ids.has('mill')).toBe(true)
    expect(spot.ids.has('farm')).toBe(false)
    expect(SUPPLY.some((l) => isChainLink(l, spot))).toBe(false)
  })
})

describe('the scene (ticket 495)', () => {
  const scene = readFileSync(
    join(process.cwd(), 'components/flow-map/silo/SiloScene.tsx'),
    'utf8'
  )

  it('keeps its own light with the flag off', () => {
    expect(scene).toContain('quiet: { value: tight ? QUIET.rest : 1 }')
    expect(scene).toContain('if (l.tighten && quietGap !== 0)')
  })

  it('dims the glass, rings, core and column together', () => {
    expect(scene.match(/uQuiet: glass\.quiet/g)?.length).toBe(4)
  })

  it('holds new receipts and gap names back while a string is lit', () => {
    expect(scene).toContain('!(tight && spot) && (')
    expect(scene).toContain('if (tight && spot) return toggleLabel(el, slot, false)')
  })
})
