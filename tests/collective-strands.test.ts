import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { lineData, strandSeed, type StrandSpec } from '@/components/flow-map/silo/strand-geometry'

// Ticket 319: the strand shapes for the Collective.

const SEGMENTS = 16

function spec(seed = 0.3): StrandSpec {
  return {
    curve: new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 10, 0),
      new THREE.Vector3(4, 8, 1),
      new THREE.Vector3(8, 3, -2),
      new THREE.Vector3(10, 0, 0)
    ),
    from: new THREE.Color(1, 0, 0),
    to: new THREE.Color(0, 0, 1),
    seed,
  }
}

function curveLength(s: StrandSpec, segments: number) {
  const pts = s.curve.getPoints(segments)
  let d = 0
  for (let i = 1; i < pts.length; i++) d += pts[i]!.distanceTo(pts[i - 1]!)
  return d
}

describe('lineData', () => {
  it('is empty for no strands', () => {
    const d = lineData([], SEGMENTS)
    expect(d.count).toBe(0)
    expect(d.positions).toHaveLength(0)
  })

  it('gives each strand one entry per segment', () => {
    const d = lineData([spec(), spec(0.7)], SEGMENTS)
    expect(d.count).toBe(2 * SEGMENTS)
    expect(d.positions).toHaveLength(2 * SEGMENTS * 6)
    expect(d.colors).toHaveLength(2 * SEGMENTS * 6)
    expect(d.along).toHaveLength(2 * SEGMENTS * 4)
    expect(d.seeds).toHaveLength(2 * SEGMENTS)
  })

  it('runs t from 0 to 1 without going back, and distance adds up to the curve', () => {
    const s = spec()
    const d = lineData([s], SEGMENTS)
    let lastT = 0
    let lastD = 0
    for (let k = 0; k < d.count; k++) {
      const [t0, t1, d0, d1] = Array.from(d.along.slice(k * 4, k * 4 + 4))
      expect(t0).toBeCloseTo(lastT, 6)
      expect(d0).toBeCloseTo(lastD, 4)
      expect(t1!).toBeGreaterThan(t0!)
      expect(d1!).toBeGreaterThan(d0!)
      lastT = t1!
      lastD = d1!
    }
    expect(lastT).toBeCloseTo(1, 6)
    expect(lastD).toBeCloseTo(curveLength(s, SEGMENTS), 3)
  })

  it('runs colour from the start colour to the end colour', () => {
    const d = lineData([spec()], SEGMENTS)
    expect(Array.from(d.colors.slice(0, 3))).toEqual([1, 0, 0])
    const last = d.colors.slice(-3)
    expect(last[0]).toBeCloseTo(0, 6)
    expect(last[2]).toBeCloseTo(1, 6)
  })

  it('keeps one seed along a strand', () => {
    const d = lineData([spec(0.25)], SEGMENTS)
    expect(new Set(Array.from(d.seeds)).size).toBe(1)
  })
})

describe('strandSeed', () => {
  it('seeds are stable, between 0 and 1, and differ by id', () => {
    expect(strandSeed('abc')).toBe(strandSeed('abc'))
    expect(strandSeed('abc')).not.toBe(strandSeed('abd'))
    for (const id of ['', 'a', 'listing-123', 'x>y']) {
      expect(strandSeed(id)).toBeGreaterThanOrEqual(0)
      expect(strandSeed(id)).toBeLessThan(1)
    }
  })
})
