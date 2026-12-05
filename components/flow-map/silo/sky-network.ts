/**
 * Ticket 319: the gold node network in the Collective's star field, modelled
 * on /coming-soon (app/coming-soon/node-network-background.tsx). The founder
 * asked for it back on 2026-12-05 ("I do want this back").
 *
 * The coming-soon network is flat; this one sits on the star shell so it turns
 * with the sky. Sizes, speeds and brightness are coming-soon's, turned from
 * pixels into angles at the desktop camera (about 14.5 pixels a degree), so it
 * reads the same on screen:
 *
 * - Nodes drift slowly. Two nodes closer than LINK_DEG are joined by a faint
 *   line that brightens as they near (coming-soon's LINK_DIST and
 *   MAX_LINK_OPACITY).
 * - Every 5 to 9 seconds one node flares: a faint ring opens from it and three
 *   light dots run to its nearest nodes (coming-soon's ambient pulse).
 * - No cursor reach and no click ripple: a click on the map picks a business.
 *
 * It is decoration only. It never reads data, so it says nothing about any
 * business, shopper or amount. Everything runs on the glass clock, so reduced
 * motion is one still frame. This file only does the maths; SiloScene draws it.
 */

/** Nodes on the whole sky. About 30 are on a desktop screen and 15 on a phone, as on coming-soon. */
export const NETWORK_NODES = 230
/** The shell the nodes sit on, inside the stars (380 to 580). */
export const NETWORK_R_MIN = 420
export const NETWORK_R_MAX = 540
/** How far a node strays from home, per axis, in degrees. */
export const WOBBLE_DEG = 2
/** Seconds for one sway of a node, per axis. */
const PERIOD_MIN = 40
const PERIOD_MAX = 90
/** Nodes closer than this are joined (coming-soon's 140px). */
export const LINK_DEG = 10
/** The brightest a line gets, as coming-soon's canvas alpha. */
export const MAX_LINK = 0.22
/** Node radius in CSS pixels and brightness, as coming-soon's. */
const RADIUS_MIN = 1
const RADIUS_MAX = 2.5
const ALPHA_MIN = 0.25
const ALPHA_MAX = 0.6

/** Pulses: one every 5 to 9 seconds, never at the start. */
export const PULSE_EVERY = 7
export const PULSE_JITTER = 2
/** The ring opens for this long, at this many degrees a second (coming-soon's 0.38px/ms). */
export const RING_S = 0.6
export const RING_DEG_PER_S = 26
/** The ring's brightest, as canvas alpha: coming-soon's 0.4 times its ambient 0.55. */
export const RING_ALPHA = 0.22
/** Light dots per pulse, and how fast they cross (coming-soon's 0.012 to 0.025 a frame). */
export const PULSE_FLOWS = 3
const FLOW_SPEED_MIN = 0.72
const FLOW_SPEED_MAX = 1.5
/** A dot fades this long after it lands. */
const FLOW_FADE_S = 0.2
/** A dot's brightest. Under 1 so the sky never reaches the bloom threshold. */
export const FLOW_ALPHA = 0.7
/** A flared node eases back down over about this long (coming-soon's 0.92 a frame). */
const FLARE_TAU_S = 0.2
/** The ring lights a node it passes within this many degrees of (coming-soon's 14px). */
const FLARE_BAND_DEG = 1
/** A pulse is over by now: the ring is gone, the dots have landed and faded. */
export const PULSE_LIFE_S = 1 / FLOW_SPEED_MIN + FLOW_FADE_S + 0.1

const DEG = Math.PI / 180

export type Vec3 = { x: number; y: number; z: number }

export interface NetworkNode {
  /** Home direction, unit length. */
  home: Vec3
  /** Two directions square to home and to each other, for the sway. */
  e1: Vec3
  e2: Vec3
  /** Distance from the centre of the sky. */
  r: number
  /** Sway speed per axis (radians a second) and starting phase. */
  w1: number
  w2: number
  p1: number
  p2: number
  /** CSS pixels. */
  radius: number
  /** Canvas alpha, 0 to 1. */
  alpha: number
}

/** A stable 0 to 1 number from a seed and a couple of integers. */
export function hash01(seed: number, a: number, b = 0): number {
  let h = 2166136261 ^ seed
  h = Math.imul(h ^ a, 16777619)
  h = Math.imul(h ^ (a >>> 16), 16777619)
  h = Math.imul(h ^ b, 16777619)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

function seeded(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x / l, y: v.y / l, z: v.z / l }
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

function dot(a: Vec3, b: Vec3) {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

/** The angle between two unit directions, in degrees. */
export function angleDeg(a: Vec3, b: Vec3): number {
  return Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / DEG
}

/** The nodes, spread evenly over the sky, the same on every visit. */
export function networkNodes(seed: number, count = NETWORK_NODES): NetworkNode[] {
  const rand = seeded(seed)
  const out: NetworkNode[] = []
  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1
    const a = rand() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const home = { x: s * Math.cos(a), y: u, z: s * Math.sin(a) }
    // Any direction not along home will do to start the sway axes.
    const ref = Math.abs(home.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 }
    const e1 = norm(cross(home, ref))
    const e2 = cross(home, e1)
    const period = () => PERIOD_MIN + rand() * (PERIOD_MAX - PERIOD_MIN)
    out.push({
      home,
      e1,
      e2,
      r: NETWORK_R_MIN + rand() * (NETWORK_R_MAX - NETWORK_R_MIN),
      w1: (2 * Math.PI) / period(),
      w2: (2 * Math.PI) / period(),
      p1: rand() * Math.PI * 2,
      p2: rand() * Math.PI * 2,
      radius: RADIUS_MIN + rand() * (RADIUS_MAX - RADIUS_MIN),
      alpha: ALPHA_MIN + rand() * (ALPHA_MAX - ALPHA_MIN),
    })
  }
  return out
}

/** Where a node points at `time` seconds: home, swayed a little on each axis. Writes into `out`. */
export function nodeDir(n: NetworkNode, time: number, out: Vec3): Vec3 {
  const a = WOBBLE_DEG * DEG * Math.sin(n.w1 * time + n.p1)
  const b = WOBBLE_DEG * DEG * Math.sin(n.w2 * time + n.p2)
  // Small angles: step off home along the two axes, then back onto the sphere.
  const x = n.home.x + a * n.e1.x + b * n.e2.x
  const y = n.home.y + a * n.e1.y + b * n.e2.y
  const z = n.home.z + a * n.e1.z + b * n.e2.z
  const l = Math.hypot(x, y, z)
  out.x = x / l
  out.y = y / l
  out.z = z / l
  return out
}

/** The furthest two nodes can sway toward each other, in degrees. */
const MAX_CLOSING_DEG = 2 * Math.SQRT2 * WOBBLE_DEG

/** Every pair that can ever come within LINK_DEG, each once (i < j). */
export function candidatePairs(nodes: readonly NetworkNode[]): Array<[number, number]> {
  const limit = Math.cos((LINK_DEG + MAX_CLOSING_DEG) * DEG)
  const out: Array<[number, number]> = []
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (dot(nodes[i]!.home, nodes[j]!.home) >= limit) out.push([i, j])
    }
  }
  return out
}

/** A line's brightness (canvas alpha) at this angle apart: none past LINK_DEG, MAX_LINK at zero. */
export function linkStrength(deg: number): number {
  if (!(deg < LINK_DEG)) return 0
  return (1 - Math.max(0, deg) / LINK_DEG) * MAX_LINK
}

export interface Pulse {
  /** Counts up from 1; the same index is the same pulse. */
  index: number
  /** Seconds since it started. */
  age: number
}

/** When pulse `k` starts: about every 7 seconds, 5 to 9 apart, the first after 5. */
export function pulseStart(seed: number, k: number): number {
  return PULSE_EVERY * k + PULSE_JITTER * (hash01(seed, k, 1) - 0.5)
}

/** The pulse still playing at `time`, if any. */
export function pulseAt(seed: number, time: number): Pulse | null {
  const k0 = Math.floor((time + PULSE_JITTER) / PULSE_EVERY)
  for (let k = k0; k >= Math.max(1, k0 - 1); k--) {
    const start = pulseStart(seed, k)
    if (start <= time) {
      const age = time - start
      return age < PULSE_LIFE_S ? { index: k, age } : null
    }
  }
  return null
}

/** The pulse's node: one on screen when there is one, so a pulse is seen. */
export function pickPulseNode(seed: number, index: number, onScreen: readonly number[], total: number): number {
  const h = hash01(seed, index, 2)
  if (onScreen.length > 0) return onScreen[Math.floor(h * onScreen.length)]!
  return Math.floor(h * total)
}

/** The ring at this age: how far it has opened (degrees) and its alpha, or null once gone. */
export function ringAt(age: number): { deg: number; alpha: number } | null {
  if (age < 0 || age >= RING_S) return null
  return { deg: age * RING_DEG_PER_S, alpha: (1 - age / RING_S) * RING_ALPHA }
}

/**
 * How lit a node is (0 to 1) by a pulse of this age, `deg` from where it
 * started. The ring lights each node it passes, which then eases back down,
 * as on coming-soon (where the glow is twice the ring's alpha).
 */
export function flareAt(age: number, deg: number): number {
  const crossed = Math.max(0, deg - FLARE_BAND_DEG) / RING_DEG_PER_S
  if (crossed >= RING_S || age < crossed) return 0
  const peak = 2 * (1 - crossed / RING_S) * RING_ALPHA
  return Math.min(1, peak * Math.exp(-(age - crossed) / FLARE_TAU_S))
}

/** Speed of dot `i` of pulse `index`, in strand lengths a second. */
export function flowSpeed(seed: number, index: number, i: number): number {
  return FLOW_SPEED_MIN + hash01(seed, index, 10 + i) * (FLOW_SPEED_MAX - FLOW_SPEED_MIN)
}

/**
 * A light dot at this pulse age: how far along (0 to 1) and how bright (0 to
 * FLOW_ALPHA). It eases in as it leaves the node, so it never stacks on the
 * flare, and fades once it lands.
 */
export function flowAt(age: number, speed: number): { t: number; alpha: number } | null {
  const t = Math.min(1, age * speed)
  const landed = age - 1 / speed
  if (landed >= FLOW_FADE_S) return null
  const easeIn = Math.min(1, t / 0.15)
  const fade = landed > 0 ? 1 - landed / FLOW_FADE_S : 1
  return { t, alpha: FLOW_ALPHA * easeIn * fade }
}

/** The `n` nodes nearest node `i`, by direction now. */
export function nearestNodes(dirs: readonly Vec3[], i: number, n: number): number[] {
  const from = dirs[i]!
  return dirs
    .map((d, j) => ({ j, c: j === i ? -Infinity : dot(from, d) }))
    .sort((a, b) => b.c - a.c)
    .slice(0, n)
    .map((x) => x.j)
}

/**
 * A colour as the 2D canvas would paint it at this alpha over black, turned
 * into the linear values three blends in, so the sky matches coming-soon.
 * Writes [r, g, b] into `out` at `at`.
 */
export function canvasToLinear(
  srgb: readonly [number, number, number],
  alpha: number,
  out: Float32Array,
  at: number
) {
  for (let c = 0; c < 3; c++) {
    const v = srgb[c]! * alpha
    out[at + c] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
}

/** #C4A065 and #EAD3A0, coming-soon's gold and its light dots, 0 to 1. */
export const NETWORK_GOLD: readonly [number, number, number] = [0xc4 / 255, 0xa0 / 255, 0x65 / 255]
export const NETWORK_FLOW: readonly [number, number, number] = [0xea / 255, 0xd3 / 255, 0xa0 / 255]
