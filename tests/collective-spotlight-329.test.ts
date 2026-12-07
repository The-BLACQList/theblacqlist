// =============================================================================
// The Collective's spotlight (ticket 329)
// =============================================================================
// Pins the founder's picks of 2026-12-06: picking a business lights its whole
// chain (everyone buying from it, all the way up, and everyone it buys from,
// all the way down), never sideways, and nothing is lit when nothing is picked.
// =============================================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { buildDemoCollective } from '@/lib/spend/collective-demo'
import { isChainLink, spotlightFor, type SpotlightLink } from '@/lib/spend/silo-spotlight'

// shop → supplier → maker → grower, plus a second shop on the same supplier
// and a second supplier the first shop also buys from.
const SUPPLY: SpotlightLink[] = [
  { from: 'shop', to: 'supplier' },
  { from: 'shop', to: 'supplier2' },
  { from: 'shop2', to: 'supplier' },
  { from: 'supplier', to: 'maker' },
  { from: 'maker', to: 'grower' },
  { from: 'supplier2', to: 'maker2' },
]

describe('spotlightFor', () => {
  it('is null when nothing is picked', () => {
    expect(spotlightFor(null, SUPPLY)).toBeNull()
  })

  it('is just the business in Live, where there are no supply lines', () => {
    const spot = spotlightFor('b1')!
    expect([...spot.ids]).toEqual(['b1'])
  })

  it('lights a shop’s whole chain down the floors', () => {
    const spot = spotlightFor('shop', SUPPLY)!
    expect([...spot.ids].sort()).toEqual(['grower', 'maker', 'maker2', 'shop', 'supplier', 'supplier2'])
  })

  it('lights everything above a grower', () => {
    const spot = spotlightFor('grower', SUPPLY)!
    expect([...spot.ids].sort()).toEqual(['grower', 'maker', 'shop', 'shop2', 'supplier'])
  })

  it('never goes sideways: a supplier’s other buyer is not on a shop’s chain', () => {
    const spot = spotlightFor('shop', SUPPLY)!
    expect(spot.ids.has('shop2')).toBe(false)
    expect(isChainLink({ from: 'shop2', to: 'supplier' }, spot)).toBe(false)
  })

  it('lights a middle business both ways', () => {
    const spot = spotlightFor('supplier', SUPPLY)!
    expect([...spot.up].sort()).toEqual(['shop', 'shop2', 'supplier'])
    expect([...spot.down].sort()).toEqual(['grower', 'maker', 'supplier'])
    expect(isChainLink({ from: 'shop', to: 'supplier' }, spot)).toBe(true)
    expect(isChainLink({ from: 'maker', to: 'grower' }, spot)).toBe(true)
    expect(isChainLink({ from: 'shop', to: 'supplier2' }, spot)).toBe(false)
  })

  it('ends on a loop instead of walking forever', () => {
    const loop: SpotlightLink[] = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'a' },
    ]
    expect([...spotlightFor('a', loop)!.ids].sort()).toEqual(['a', 'b', 'c'])
  })

  it('on the demo tower, every lit line has both ends lit', () => {
    const demo = buildDemoCollective()
    const linked = demo.businesses.filter((b) => b.linked)
    for (const b of linked.slice(0, 40)) {
      const spot = spotlightFor(b.id, demo.supply)!
      expect(spot.ids.has(b.id)).toBe(true)
      for (const l of demo.supply) {
        if (!isChainLink(l, spot)) continue
        expect(spot.ids.has(l.from) && spot.ids.has(l.to)).toBe(true)
      }
      // A pick never lights the whole tower.
      expect(spot.ids.size).toBeLessThan(demo.businesses.length)
    }
  })
})

describe('SiloScene spotlight wiring', () => {
  const src = readFileSync(join(process.cwd(), 'components/flow-map/silo/SiloScene.tsx'), 'utf8')

  it('a second tap on the picked dot lets it go', () => {
    expect(src).toMatch(/l\.onSelect\(hit\.id === l\.selectedId \? null : hit\.id\)/)
  })

  it('names only the picked chain while a pick is on', () => {
    expect(src).toMatch(/if \(spot && !spot\.ids\.has\(s\.b\.id\)\) continue/)
  })

  it('stands down while Follow a Dollar runs', () => {
    expect(src).toMatch(/trailing \? null : spotlightFor\(/)
  })
})
