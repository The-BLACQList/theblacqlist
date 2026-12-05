import { describe, expect, it } from 'vitest'
import {
  FLOW_ALPHA,
  LINK_DEG,
  MAX_LINK,
  NETWORK_GOLD,
  NETWORK_R_MAX,
  NETWORK_R_MIN,
  PULSE_FLOWS,
  PULSE_LIFE_S,
  RING_S,
  WOBBLE_DEG,
  angleDeg,
  candidatePairs,
  canvasToLinear,
  flareAt,
  flowAt,
  linkStrength,
  nearestNodes,
  networkNodes,
  nodeDir,
  pickPulseNode,
  pulseAt,
  pulseStart,
  ringAt,
  type Vec3,
} from '@/components/flow-map/silo/sky-network'

// Ticket 319: the gold node network in the Collective's sky.

const SEED = 319
const nodes = networkNodes(SEED)

function dirAt(i: number, t: number): Vec3 {
  return nodeDir(nodes[i]!, t, { x: 0, y: 0, z: 0 })
}

describe('networkNodes', () => {
  it('is the same for the same seed and different for another', () => {
    expect(networkNodes(SEED)).toEqual(nodes)
    expect(networkNodes(SEED + 1)[0]!.home).not.toEqual(nodes[0]!.home)
  })

  it('puts every node on the shell, inside the stars', () => {
    for (const n of nodes) {
      expect(Math.hypot(n.home.x, n.home.y, n.home.z)).toBeCloseTo(1, 6)
      expect(n.r).toBeGreaterThanOrEqual(NETWORK_R_MIN)
      expect(n.r).toBeLessThanOrEqual(NETWORK_R_MAX)
      expect(n.radius).toBeGreaterThanOrEqual(1)
      expect(n.radius).toBeLessThanOrEqual(2.5)
      expect(n.alpha).toBeGreaterThanOrEqual(0.25)
      expect(n.alpha).toBeLessThanOrEqual(0.6)
    }
  })
})

describe('nodeDir', () => {
  it('stays a unit direction within the sway of home', () => {
    const bound = Math.SQRT2 * WOBBLE_DEG + 0.05
    for (let i = 0; i < nodes.length; i += 7) {
      for (const t of [0, 3.3, 41, 600, 12345]) {
        const d = dirAt(i, t)
        expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 6)
        expect(angleDeg(d, nodes[i]!.home)).toBeLessThanOrEqual(bound)
      }
    }
  })

  it('drifts slowly, about coming-soon pace', () => {
    // Under half a degree a second, so a few pixels a second on screen.
    for (let i = 0; i < nodes.length; i += 11) {
      expect(angleDeg(dirAt(i, 10), dirAt(i, 11))).toBeLessThan(0.5)
    }
  })

  it('is the same at the same time, so a still frame stays still', () => {
    expect(dirAt(5, 42.5)).toEqual(dirAt(5, 42.5))
  })
})

describe('links', () => {
  const pairs = candidatePairs(nodes)

  it('has no line past the link distance, and none brighter than coming-soon', () => {
    expect(linkStrength(LINK_DEG)).toBe(0)
    expect(linkStrength(LINK_DEG + 3)).toBe(0)
    expect(linkStrength(0)).toBeCloseTo(MAX_LINK, 9)
    expect(linkStrength(LINK_DEG / 2)).toBeCloseTo(MAX_LINK / 2, 9)
    expect(linkStrength(Number.NaN)).toBe(0)
  })

  it('lists every pair that can ever show, once each', () => {
    const listed = new Set(pairs.map(([i, j]) => `${i}:${j}`))
    expect(listed.size).toBe(pairs.length)
    for (const t of [0, 17, 63, 250]) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          if (linkStrength(angleDeg(dirAt(i, t), dirAt(j, t))) > 0) {
            expect(listed.has(`${i}:${j}`)).toBe(true)
          }
        }
      }
    }
  })

  it('stays a light web: a few lines per node, not a mesh', () => {
    expect(pairs.length).toBeGreaterThan(nodes.length)
    expect(pairs.length).toBeLessThan(nodes.length * 4)
  })
})

describe('pulses', () => {
  it('start 5 to 9 seconds apart, never in the first few seconds', () => {
    expect(pulseStart(SEED, 1)).toBeGreaterThanOrEqual(5)
    for (let k = 1; k < 200; k++) {
      const gap = pulseStart(SEED, k + 1) - pulseStart(SEED, k)
      expect(gap).toBeGreaterThanOrEqual(5)
      expect(gap).toBeLessThanOrEqual(9)
    }
    expect(pulseAt(SEED, 0)).toBeNull()
    expect(pulseAt(SEED, 3)).toBeNull()
  })

  it('finds the pulse playing, and nothing between pulses', () => {
    const s = pulseStart(SEED, 4)
    expect(pulseAt(SEED, s + 0.1)).toEqual({ index: 4, age: expect.closeTo(0.1, 6) })
    expect(pulseAt(SEED, s + PULSE_LIFE_S + 0.01)).toBeNull()
    expect(pulseAt(SEED, s - 0.01)?.index ?? null).not.toBe(4)
  })

  it('picks an on-screen node when there is one', () => {
    for (let k = 1; k < 30; k++) {
      expect([3, 9, 40]).toContain(pickPulseNode(SEED, k, [3, 9, 40], nodes.length))
      const any = pickPulseNode(SEED, k, [], nodes.length)
      expect(any).toBeGreaterThanOrEqual(0)
      expect(any).toBeLessThan(nodes.length)
    }
  })

  it('opens a fading ring, then nothing', () => {
    expect(ringAt(0)!.deg).toBe(0)
    expect(ringAt(0.3)!.alpha).toBeLessThan(ringAt(0)!.alpha)
    expect(ringAt(RING_S)).toBeNull()
    expect(ringAt(-0.1)).toBeNull()
  })

  it('lights the pulse node first, and a node the ring never reaches not at all', () => {
    expect(flareAt(0, 0)).toBeGreaterThan(0.4)
    expect(flareAt(1, 0)).toBeLessThan(flareAt(0.1, 0))
    expect(flareAt(0.05, 12)).toBe(0)
    expect(flareAt(1, 40)).toBe(0)
  })

  it('sends dots that ease in, land and fade, never past their brightest', () => {
    const speed = 1
    expect(flowAt(0, speed)!.alpha).toBe(0)
    expect(flowAt(0.5, speed)!.t).toBeCloseTo(0.5, 6)
    expect(flowAt(0.5, speed)!.alpha).toBeCloseTo(FLOW_ALPHA, 6)
    expect(flowAt(1.1, speed)!.t).toBe(1)
    expect(flowAt(1.1, speed)!.alpha).toBeLessThan(FLOW_ALPHA)
    expect(flowAt(1.3, speed)).toBeNull()
  })

  it('runs its dots to the nearest nodes, never to itself', () => {
    const dirs = nodes.map((_, i) => dirAt(i, 0))
    const near = nearestNodes(dirs, 10, PULSE_FLOWS)
    expect(near).toHaveLength(PULSE_FLOWS)
    expect(near).not.toContain(10)
    const far = angleDeg(dirs[10]!, dirs[near[PULSE_FLOWS - 1]!]!)
    for (let j = 0; j < nodes.length; j++) {
      if (j !== 10 && !near.includes(j)) expect(angleDeg(dirs[10]!, dirs[j]!)).toBeGreaterThanOrEqual(far)
    }
  })
})

describe('brightness', () => {
  const lum = (c: Float32Array) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!

  it('matches the canvas over black: none at 0, the colour at 1', () => {
    const out = new Float32Array(3)
    canvasToLinear(NETWORK_GOLD, 0, out, 0)
    expect(Array.from(out)).toEqual([0, 0, 0])
    canvasToLinear([1, 1, 1], 1, out, 0)
    expect(out[0]).toBeCloseTo(1, 6)
  })

  it('keeps every part under the desktop bloom threshold (0.4)', () => {
    const out = new Float32Array(3)
    // The brightest node: the pulse node at its peak flare.
    canvasToLinear(NETWORK_GOLD, Math.min(1, 0.6 + flareAt(0, 0) * 0.4), out, 0)
    expect(lum(out)).toBeLessThan(0.4)
    canvasToLinear([0xea / 255, 0xd3 / 255, 0xa0 / 255], FLOW_ALPHA, out, 0)
    expect(lum(out)).toBeLessThan(0.4)
    canvasToLinear(NETWORK_GOLD, MAX_LINK, out, 0)
    expect(lum(out)).toBeLessThan(0.05)
  })
})
