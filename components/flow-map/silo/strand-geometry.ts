/**
 * Ticket 319: the strand shapes for the Collective, as plain arrays.
 *
 * The strands follow the same curves the map already draws (linkCurve and
 * supplyCurve in SiloScene), so a strand never moves, only how it's lit. This
 * file only does the maths; strands.ts turns the arrays into three objects.
 * Nothing here depends on an amount: every strand gets the same width and
 * spacing, so a strand never hints at what was spent (ticket 250).
 */

import * as THREE from 'three'

export interface StrandSpec {
  curve: THREE.Curve<THREE.Vector3>
  /** Colour at the start (t = 0), brightness already in. */
  from: THREE.Color
  /** Colour at the end (t = 1), brightness already in. */
  to: THREE.Color
  /** 0 to 1, fixed per strand, so the light along strands never moves in step. */
  seed: number
}

/** Screen-space line segments: one entry per segment. */
export interface LineData {
  /** Segment count. */
  count: number
  /** xyz start, xyz end. */
  positions: Float32Array
  /** rgb start, rgb end. */
  colors: Float32Array
  /** t start, t end, distance start, distance end (scene units from the strand's start). */
  along: Float32Array
  /** One seed per segment, the same along a strand. */
  seeds: Float32Array
}

/** A stable 0 to 1 number from an id, so a strand's phase is the same on every visit. */
export function strandSeed(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

/** Points along a curve, with the running distance at each. */
function sample(curve: THREE.Curve<THREE.Vector3>, segments: number) {
  const pts = curve.getPoints(segments)
  const dist = new Float32Array(pts.length)
  for (let i = 1; i < pts.length; i++) dist[i] = dist[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!)
  return { pts, dist }
}

function lineBuffers(count: number): LineData {
  return {
    count,
    positions: new Float32Array(count * 6),
    colors: new Float32Array(count * 6),
    along: new Float32Array(count * 4),
    seeds: new Float32Array(count),
  }
}

/** One screen-space line per strand, `segments` pieces each. */
export function lineData(strands: readonly StrandSpec[], segments: number): LineData {
  const out = lineBuffers(strands.length * segments)
  const c = new THREE.Color()
  let k = 0
  for (const s of strands) {
    const { pts, dist } = sample(s.curve, segments)
    for (let i = 0; i < segments; i++) {
      const p0 = pts[i]!
      const p1 = pts[i + 1]!
      out.positions.set([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z], k * 6)
      c.copy(s.from).lerp(s.to, i / segments)
      out.colors.set([c.r, c.g, c.b], k * 6)
      c.copy(s.from).lerp(s.to, (i + 1) / segments)
      out.colors.set([c.r, c.g, c.b], k * 6 + 3)
      out.along.set([i / segments, (i + 1) / segments, dist[i]!, dist[i + 1]!], k * 4)
      out.seeds[k] = s.seed
      k++
    }
  }
  return out
}
