// =============================================================================
// The Collective tighten-up: String Stays On (ticket 496)
// =============================================================================
// Founder, 2026-12-25: a pick stays lit through swipe, turn, zoom and Whole
// Tower, and clears on X, Escape, the same business again, or another pick.
// With the flag off, ticket 329's rule stands: zooming out lets go.
// =============================================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (f: string) =>
  readFileSync(join(process.cwd(), 'components/flow-map/silo', f), 'utf8')
const scene = read('SiloScene.tsx')
const experience = read('SiloExperience.tsx')

/** A function's body in the source, up to the next line that closes it. */
function body(src: string, head: string, close: string): string {
  const from = src.indexOf(head)
  expect(from, head).toBeGreaterThan(-1)
  return src.slice(from, src.indexOf(close, from))
}

describe('what keeps a string', () => {
  it('holds only behind the flag, for any open business', () => {
    expect(scene).toContain('return !!live.current.tighten && live.current.selectedId !== null')
  })

  it('riding, scrolling, Whole Tower and Recenter end the close-up, not the pick', () => {
    const letGo = body(scene, 'function letGo()', '\n    }\n')
    const held = letGo.indexOf('if (stringOn())')
    expect(held).toBeGreaterThan(-1)
    // The held branch returns before the line that clears the pick.
    expect(letGo.indexOf('return', held)).toBeLessThan(letGo.indexOf('l.onSelect(null)'))
    expect(letGo.slice(held, letGo.indexOf('return', held))).not.toContain('onSelect(')
  })

  it('pinching out and Move Farther back away from the stop', () => {
    expect(scene).toContain('if (next > pinch.zoom && r.focus && !stringOn()) letGo()')
    expect(scene).toContain('if (dir > 0 && r.focus && !stringOn()) letGo()')
  })

  it('a tap on empty space keeps it', () => {
    const up = body(scene, 'const onUp =', '\n    }\n')
    expect(up.indexOf('} else if (stringOn())')).toBeLessThan(up.indexOf('l.onSelect(null)'))
  })

  it('a floor picked from the list keeps it', () => {
    expect(body(experience, 'function pickFloor', '\n  }\n')).toContain(
      'if (stringModel) {\n      setTrailHeld(true)'
    )
  })
})

describe('what clears a string', () => {
  it('the same business again, or another one', () => {
    expect(scene).toContain('l.onSelect(hit.id === l.selectedId ? null : hit.id)')
  })

  it('the X and Escape', () => {
    expect(body(experience, 'function clearCard', '\n  }\n')).toContain('setSelectedId(null)')
    expect(experience).toContain('else if (selectedId) selectBusiness(null)')
  })
})

describe('taps around a string', () => {
  it('looks at the string’s own businesses first, and never at gaps or rings', () => {
    const pick = body(scene, 'function pickAt', '\n    }\n')
    expect(pick.indexOf('string.ids.has(s.b.id)')).toBeLessThan(pick.indexOf('sp.r + 6'))
    expect(pick.indexOf('if (best || string) return best')).toBeLessThan(
      pick.indexOf("kind: 'gap'")
    )
  })
})

describe('Follow a Dollar', () => {
  it('waits once the reader leaves the stop, and starts fresh with a new trail', () => {
    expect(experience).toContain('|| trailHeld || !motion || !active) return')
    expect(experience).toContain('onLeaveStop={leaveStop}')
    expect(body(experience, 'function leaveStop', '\n  }\n')).toContain('setTrailHeld(true)')
    expect(body(experience, 'function startTrail', '\n  }\n')).toContain('setTrailHeld(false)')
  })
})
