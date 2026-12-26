import { headingTo, wrapAngle, type Orbit, type Point3 } from './silo-layout'

/**
 * Ticket 497: camera views for a string, framed in the part of the screen the
 * controls and the card leave free. Plain maths, no three.js.
 */

/** The uncovered part of the canvas, in canvas pixels. */
export interface Clear {
  cx: number
  cy: number
  w: number
  h: number
  W: number
  H: number
}

/** What standing further back costs, per unit. */
const FAR = 0.007
/** What turning away from the last heading costs, per radian. */
const SWING = 1.1

/** Where a point lands, as a share of the clear area's half size. Null behind the eye. */
function land(o: Orbit, p: Point3, tanH: number, tanW: number): [number, number] | null {
  const ce = Math.cos(o.el)
  const se = Math.sin(o.el)
  const sa = Math.sin(o.az)
  const ca = Math.cos(o.az)
  const dx = p.x - (o.x + o.R * ce * sa)
  const dy = p.y - (o.y + o.R * se)
  const dz = p.z - (o.z + o.R * ce * ca)
  const fwd = -(dx * ce * sa + dy * se + dz * ce * ca)
  if (fwd < 2) return null
  const rt = dx * ca - dz * sa
  const up = -dx * se * sa + dy * ce - dz * se * ca
  return [rt / fwd / tanW, up / fwd / tanH]
}

const half = (c: Clear, fovDeg: number) => {
  const tan = Math.tan((fovDeg * Math.PI) / 360)
  return { tanH: (tan * c.h) / c.H, tanW: (tan * c.w) / c.H }
}

const STOP_R = [30, 38, 46, 56, 66, 78, 90, 102, 114, 126]
const STOP_EL = [0.1, 0.2, 0.32, 0.44]

/**
 * The view that keeps `at` near the middle and as many of `near` as it can in
 * the clear area. Tries a small set of angles and distances; closest wins ties.
 * `from` is the heading of the stop before, so a step turns as little as it can.
 */
export function frameStop(
  at: Point3,
  near: readonly Point3[],
  c: Clear,
  fovDeg: number,
  from: number | null = null
): Orbit {
  const { tanH, tanW } = half(c, fovDeg)
  const home = headingTo(at)
  // Slide the look point toward the neighbours, never so far the stop leaves the middle.
  const lean = near.reduce((n, p) => n + p.y - at.y, 0)
  const lift = near.length > 0 ? Math.max(-10, Math.min(10, lean * 0.2)) : 0
  let best: Orbit | null = null
  let bestCost = Infinity
  for (const R of STOP_R) {
    for (const el of STOP_EL) {
      for (let i = -6; i <= 6; i++) {
        const az = home + i * 0.16
        const o: Orbit = { x: at.x, y: at.y + lift, z: at.z, az, el, R }
        const me = land(o, at, tanH, tanW)
        if (!me) continue
        let cost = R * FAR + Math.abs(i) * 0.05 + Math.abs(el - 0.32) * 0.5
        if (from !== null) cost += Math.abs(wrapAngle(az - from)) * SWING
        cost += Math.max(0, Math.abs(me[0]) - 0.5) * 6 + Math.max(0, Math.abs(me[1]) - 0.45) * 6
        for (const p of near) {
          const q = land(o, p, tanH, tanW)
          if (!q) {
            cost += 2.5
            continue
          }
          const out = Math.max(Math.abs(q[0]) - 0.82, Math.abs(q[1]) - 0.86, 0)
          cost += Math.min(2, out * 1.6) / Math.sqrt(near.length)
        }
        if (cost < bestCost) {
          bestCost = cost
          best = o
        }
      }
    }
  }
  return best ?? { ...at, az: home, el: 0.4, R: 26 }
}

/** The closest view from outside that holds every point in the clear area. */
export function frameWhole(points: readonly Point3[], c: Clear, fovDeg: number): Orbit {
  const { tanH, tanW } = half(c, fovDeg)
  const n = Math.max(1, points.length)
  const ys = points.length > 0 ? points.map((p) => p.y) : [0]
  const sx = points.reduce((t, p) => t + p.x, 0)
  const sz = points.reduce((t, p) => t + p.z, 0)
  const mid = { x: sx / n, y: (Math.min(...ys) + Math.max(...ys)) / 2, z: sz / n }
  const home = Math.atan2(sx, sz)
  let best: Orbit | null = null
  let bestR = Infinity
  let bestCost = Infinity
  for (let R = 50; R <= 330 && R <= bestR + 40; R += 8) {
    for (const el of [0.12, 0.2, 0.3]) {
      for (let i = -6; i <= 6; i++) {
        const o: Orbit = { ...mid, az: home + i * 0.26, el, R }
        const pts: [number, number][] = []
        for (const p of points) {
          const q = land(o, p, tanH, tanW)
          if (!q || Math.abs(q[0]) > 0.72 || Math.abs(q[1]) > 0.86) break
          pts.push(q)
        }
        if (pts.length < points.length) continue
        // Dots kept apart read as a string, not a pile.
        let gap = 0.3
        for (let a = 0; a < pts.length; a++)
          for (let b = a + 1; b < pts.length; b++)
            gap = Math.min(gap, Math.hypot(pts[a]![0] - pts[b]![0], pts[a]![1] - pts[b]![1]))
        const cost = R * 0.01 + Math.abs(i) * 0.04 - gap * 2
        if (cost < bestCost) {
          bestCost = cost
          best = o
          bestR = R
        }
      }
    }
  }
  return best ?? { ...mid, az: home, el: 0.2, R: 300 }
}

/** The string's stop closest to a height: where a swipe comes to rest. */
export function stopNear(path: readonly Point3[], y: number): Point3 | null {
  return path.reduce<Point3 | null>(
    (best, p) => (!best || Math.abs(p.y - y) < Math.abs(best.y - y) ? p : best),
    null
  )
}

/** Whether a canvas point is outside the part the controls leave free. */
export function outOfClear(at: { x: number; y: number }, c: Clear): boolean {
  return Math.abs(at.x - c.cx) > c.w / 2 || Math.abs(at.y - c.cy) > c.h / 2
}

/** The string's heading at a height, so riding turns with it. */
export function headingAt(path: readonly Point3[], y: number): number | null {
  const p = [...path].sort((a, b) => b.y - a.y)
  const top = p[0]
  if (!top) return null
  if (y >= top.y) return headingTo(top)
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!
    const b = p[i]!
    if (y < b.y) continue
    const t = a.y === b.y ? 0 : (a.y - y) / (a.y - b.y)
    return headingTo(a) + wrapAngle(headingTo(b) - headingTo(a)) * t
  }
  return headingTo(p[p.length - 1]!)
}
