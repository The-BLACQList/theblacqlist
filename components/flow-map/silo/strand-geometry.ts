/**
 * Ticket 319: the strand shapes for the Collective, as plain arrays.
 *
 * Every look starts from the same curves the map already draws (linkCurve and
 * supplyCurve in SiloScene), so a strand never moves, only how it's lit. This
 * file only does the maths; strands.ts turns the arrays into three objects.
 * Nothing here depends on an amount: every strand gets the same width, twist
 * and spacing, so a strand never hints at what was spent (ticket 250).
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

/** A ribbon mesh: two vertices per curve point. */
export interface RibbonData {
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
  /** t, distance. */
  along: Float32Array
  /** -1 on one edge, +1 on the other. */
  side: Float32Array
  seeds: Float32Array
  index: Uint32Array
}

export interface RibbonOptions {
  /** Full width in scene units, at the widest. */
  width: number
  /** Scene units for one full turn. */
  pitch: number
}

export const RIBBON: RibbonOptions = { width: 0.3, pitch: 16 }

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

/**
 * A frame at every point that turns only as much as the curve does (parallel
 * transport), so a twist stays even along the whole strand.
 */
export function strandFrames(pts: readonly THREE.Vector3[]) {
  const n = pts.length
  const tangents: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!
    const b = pts[Math.min(n - 1, i + 1)]!
    const t = new THREE.Vector3().subVectors(b, a)
    if (t.lengthSq() < 1e-12) t.set(0, -1, 0)
    tangents.push(t.normalize())
  }
  const normals: THREE.Vector3[] = []
  const binormals: THREE.Vector3[] = []
  // Start from whichever axis is least along the first tangent.
  const t0 = tangents[0]!
  const ax = Math.abs(t0.x)
  const ay = Math.abs(t0.y)
  const az = Math.abs(t0.z)
  const seedAxis =
    ax <= ay && ax <= az
      ? new THREE.Vector3(1, 0, 0)
      : ay <= az
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(0, 0, 1)
  let prev = seedAxis.sub(t0.clone().multiplyScalar(seedAxis.dot(t0))).normalize()
  for (let i = 0; i < n; i++) {
    const t = tangents[i]!
    const nrm = prev.clone().sub(t.clone().multiplyScalar(prev.dot(t)))
    if (nrm.lengthSq() < 1e-12) nrm.copy(prev)
    nrm.normalize()
    normals.push(nrm)
    binormals.push(new THREE.Vector3().crossVectors(t, nrm).normalize())
    prev = nrm
  }
  return { tangents, normals, binormals }
}

/** Narrower near both ends, never to nothing. */
export function ribbonTaper(t: number): number {
  const s = (e0: number, e1: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
    return k * k * (3 - 2 * k)
  }
  return 0.3 + 0.7 * s(0, 0.12, t) * (1 - s(0.88, 1, t))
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

/**
 * D Ribbon: a flat band that turns round the curve as it goes, so its face
 * and its edges catch the light in turn as the view moves.
 */
export function ribbonData(
  strands: readonly StrandSpec[],
  segments: number,
  opts: RibbonOptions = RIBBON,
  widthScale = 1
): RibbonData {
  const per = segments + 1
  const verts = strands.length * per * 2
  const out: RibbonData = {
    positions: new Float32Array(verts * 3),
    normals: new Float32Array(verts * 3),
    colors: new Float32Array(verts * 3),
    along: new Float32Array(verts * 2),
    side: new Float32Array(verts),
    seeds: new Float32Array(verts),
    index: new Uint32Array(strands.length * segments * 6),
  }
  const c = new THREE.Color()
  const w = new THREE.Vector3()
  const n = new THREE.Vector3()
  const p = new THREE.Vector3()
  let v = 0
  let ix = 0
  strands.forEach((s, si) => {
    const { pts, dist } = sample(s.curve, segments)
    const { tangents, normals, binormals } = strandFrames(pts)
    const base = si * per * 2
    for (let i = 0; i < per; i++) {
      const t = i / segments
      const a = (2 * Math.PI * dist[i]!) / opts.pitch + s.seed * 2 * Math.PI
      w.copy(normals[i]!)
        .multiplyScalar(Math.cos(a))
        .addScaledVector(binormals[i]!, Math.sin(a))
      n.crossVectors(tangents[i]!, w).normalize()
      const half = 0.5 * opts.width * widthScale * ribbonTaper(t)
      c.copy(s.from).lerp(s.to, t)
      for (const side of [-1, 1]) {
        p.copy(pts[i]!).addScaledVector(w, side * half)
        out.positions.set([p.x, p.y, p.z], v * 3)
        out.normals.set([n.x, n.y, n.z], v * 3)
        out.colors.set([c.r, c.g, c.b], v * 3)
        out.along.set([t, dist[i]!], v * 2)
        out.side[v] = side
        out.seeds[v] = s.seed
        v++
      }
    }
    for (let i = 0; i < segments; i++) {
      const a = base + i * 2
      out.index.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], ix)
      ix += 6
    }
  })
  return out
}
