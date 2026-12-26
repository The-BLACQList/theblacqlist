import { describe, expect, it } from 'vitest'

import { buildDemoCollective, demoDollarTrail } from '@/lib/spend/collective-demo'
import { frameStop, frameWhole, headingAt, type Clear } from '@/lib/spend/silo-frame'
import {
  GOLD,
  SILO,
  headingTo,
  placeBusinesses,
  wrapAngle,
  type Orbit,
  type Point3,
} from '@/lib/spend/silo-layout'
import {
  CROWD,
  buildString,
  downFrom,
  newMemo,
  pathMemo,
  pathThrough,
  stepMemo,
  upFrom,
} from '@/lib/spend/silo-string'

type B = { id: string; floorIndex: number; familyIndex: number; linked: boolean }
const biz = (id: string, floorIndex: number, linked = false): B => ({
  id,
  floorIndex,
  familyIndex: 0,
  linked,
})
/** Places each business on its floor, in the order given around the tower. */
const place = (list: readonly B[]) =>
  new Map<string, Point3>(
    list.map((b, i) => [b.id, { x: Math.sin(i / 10) * 20, y: -b.floorIndex * 20, z: Math.cos(i / 10) * 20 }])
  )
const line = (from: string, to: string) => ({ from, to })

// Two shops share a supplier, which buys from one maker.
const LIST = [biz('shopA', 1, true), biz('shopB', 1, true), biz('sup', 2), biz('mak', 3), biz('other', 2)]
const SUPPLY = [line('shopA', 'sup'), line('shopB', 'sup'), line('sup', 'mak')]
const string = (pick: string) => buildString(pick, LIST, SUPPLY, place(LIST), null)!

describe('Ticket 497: a string in floor order', () => {
  it('groups the string by floor and leaves other businesses off', () => {
    const s = string('sup')
    expect([...s.floors.keys()].sort()).toEqual([1, 2, 3])
    expect(s.floors.get(1)).toEqual(['shopA', 'shopB'])
    expect(s.floors.get(2)).toEqual(['sup'])
    expect(s.size).toBe(4)
  })

  it('steps up and down lines, never sideways', () => {
    const { businesses, supply } = buildDemoCollective()
    const placed = new Map(placeBusinesses(businesses, SILO).map((p) => [p.id, p]))
    const floor = new Map(businesses.map((b) => [b.id, b.floorIndex]))
    for (const b of businesses.filter((_, i) => i % 7 === 0)) {
      const s = buildString(b.id, businesses, supply, placed, null)
      if (!s) continue
      for (const id of s.spot.ids) {
        for (const d of s.downs(id)) expect(floor.get(d)!).toBeGreaterThan(floor.get(id)!)
        for (const u of s.ups(id)) {
          if (u !== CROWD) expect(floor.get(u)!).toBeLessThan(floor.get(id)!)
        }
      }
      const path = pathThrough(s, newMemo(), b.id)
      expect(path).toContain(b.id)
      const floors = path.map((id) => (id === CROWD ? 0 : floor.get(id)!))
      expect(floors).toEqual([...new Set(floors)].sort((x, y) => x - y))
    }
  })

  it('goes back up to the business it came down from', () => {
    const s = string('sup')
    const m = stepMemo(s, newMemo(), 'shopB', 'sup', 'down')
    expect(upFrom(s, m, 'sup')).toBe('shopB')
    expect(pathThrough(s, m, 'sup')).toEqual([CROWD, 'shopB', 'sup', 'mak'])
    expect(pathThrough(s, newMemo(), 'sup')).toEqual([CROWD, 'shopA', 'sup', 'mak'])
  })

  it('keeps to one way through while riding', () => {
    const s = string('sup')
    const path = [CROWD, 'shopB', 'sup', 'mak']
    const m = pathMemo(newMemo(), path)
    for (const id of path) expect(pathThrough(s, m, id)).toEqual(path)
  })

  it('shows Shoppers as one stop at the top', () => {
    const s = string('mak')
    expect(s.ups('shopA')).toEqual([CROWD])
    expect(upFrom(s, newMemo(), CROWD)).toBeNull()
    expect(s.downs(CROWD)).toEqual(['shopA', 'shopB'])
  })

  it('has no step where Live has no line', () => {
    const live = [biz('linked', 1, true), biz('quiet', 1)]
    const one = buildString('linked', live, [], place(live), null)!
    expect(pathThrough(one, newMemo(), 'linked')).toEqual([CROWD, 'linked'])
    expect(downFrom(one, newMemo(), 'linked')).toBeNull()
    const none = buildString('quiet', live, [], place(live), null)!
    expect(pathThrough(none, newMemo(), 'quiet')).toEqual(['quiet'])
    expect(none.crowd.size).toBe(0)
  })

  it('follows a sample dollar in its own order', () => {
    const { businesses, supply } = buildDemoCollective()
    const placed = new Map(placeBusinesses(businesses, SILO).map((p) => [p.id, p]))
    const ids = demoDollarTrail(businesses, supply, 0)
    const s = buildString(ids[0]!, businesses, supply, placed, ids)!
    expect(s.kind).toBe('trail')
    expect(s.color).toBe(GOLD)
    expect(pathThrough(s, newMemo(), ids[1]!).filter((id) => id !== CROWD)).toEqual([...ids])
  })
})

const FOV = 45
const PHONE: Clear = { cx: 160, cy: 280, w: 320, h: 460, W: 390, H: 664 }

/** Where a point lands, as a share of the clear part's half size. */
function land(o: Orbit, p: Point3, c: Clear): [number, number] {
  const eye = {
    x: o.x + o.R * Math.cos(o.el) * Math.sin(o.az),
    y: o.y + o.R * Math.sin(o.el),
    z: o.z + o.R * Math.cos(o.el) * Math.cos(o.az),
  }
  const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }
  const f = { x: (o.x - eye.x) / o.R, y: (o.y - eye.y) / o.R, z: (o.z - eye.z) / o.R }
  const r = { x: Math.cos(o.az), z: -Math.sin(o.az) }
  const u = { x: -r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y }
  const fwd = d.x * f.x + d.y * f.y + d.z * f.z
  const tan = Math.tan((FOV * Math.PI) / 360) / c.H
  expect(fwd).toBeGreaterThan(0)
  return [
    (d.x * r.x + d.z * r.z) / fwd / (tan * c.w),
    (d.x * u.x + d.y * u.y + d.z * u.z) / fwd / (tan * c.h),
  ]
}

describe('Ticket 497: framing', () => {
  const { businesses, supply } = buildDemoCollective()
  const placed = new Map(placeBusinesses(businesses, SILO).map((p) => [p.id, p]))
  const picks = businesses.filter((b, i) => b.linked && i % 9 === 0)

  it('keeps the stop near the middle of the clear part of the screen', () => {
    for (const b of picks) {
      const s = buildString(b.id, businesses, supply, placed, null)!
      const path = pathThrough(s, newMemo(), b.id).filter((id) => id !== CROWD)
      const i = path.indexOf(b.id)
      const near = [path[i - 1], path[i + 1]].flatMap((id) => (id ? [placed.get(id)!] : []))
      const [x, y] = land(frameStop(placed.get(b.id)!, near, PHONE, FOV), placed.get(b.id)!, PHONE)
      expect(Math.abs(x)).toBeLessThan(0.75)
      expect(Math.abs(y)).toBeLessThan(0.75)
    }
  })

  it('holds the whole string in the clear part', () => {
    for (const b of picks) {
      const s = buildString(b.id, businesses, supply, placed, null)!
      const points = [...s.spot.ids].map((id) => placed.get(id)!)
      const orbit = frameWhole(points, PHONE, FOV)
      for (const p of points) {
        const [x, y] = land(orbit, p, PHONE)
        expect(Math.abs(x)).toBeLessThanOrEqual(1.01)
        expect(Math.abs(y)).toBeLessThanOrEqual(1.01)
      }
    }
  })

  it('heads along the string while riding between its floors', () => {
    const path = [
      { x: 0, y: 0, z: 10 },
      { x: 10, y: -20, z: 0 },
    ]
    const turn = (y: number, p: Point3) => wrapAngle(headingAt(path, y)! - headingTo(p))
    expect(turn(0, path[0]!)).toBeCloseTo(0)
    expect(turn(-20, path[1]!)).toBeCloseTo(0)
    expect(Math.abs(turn(-10, path[0]!))).toBeCloseTo(Math.PI / 4)
    expect(Math.abs(turn(-10, path[1]!))).toBeCloseTo(Math.PI / 4)
    expect(headingAt([], 0)).toBeNull()
  })
})
