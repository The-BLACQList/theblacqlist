import { describe, it, expect } from 'vitest'

import {
  YOUR_LINE_DRAW,
  parseYouParam,
  pickYourLine,
  yourLineDrawAt,
  yourLineHref,
} from '@/lib/spend/your-line'
import type { SiloBusiness } from '@/lib/spend/silo-layout'

// Ticket 298: See Your Line.

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

function biz(id: string, over: Partial<SiloBusiness> = {}): SiloBusiness {
  return {
    id,
    name: id,
    href: null,
    level: 'local',
    floorIndex: 1,
    familyIndex: 0,
    linked: false,
    figuresShown: false,
    transactionCount: 0,
    amountCents: 0,
    optedIn: false,
    isYou: false,
    youPending: false,
    isOwned: false,
    ownedPending: false,
    ...over,
  }
}

describe('parseYouParam', () => {
  it('reads ?you=1 as any of the reader’s businesses', () => {
    expect(parseYouParam('1')).toEqual({ focus: true, listingId: null })
  })

  it('reads a listing id, lower-cased', () => {
    expect(parseYouParam(A.toUpperCase())).toEqual({ focus: true, listingId: A })
  })

  it('ignores anything else', () => {
    for (const v of [undefined, '', '0', 'yes', 'drop table', `${A}x`, 1]) {
      expect(parseYouParam(v)).toEqual({ focus: false, listingId: null })
    }
  })

  it('takes the first of a repeated param', () => {
    expect(parseYouParam([A, '1'])).toEqual({ focus: true, listingId: A })
  })
})

describe('yourLineHref', () => {
  it('names the business when there is one', () => {
    expect(yourLineHref(A)).toBe(`/flow-map?you=${A}`)
  })

  it('falls back to ?you=1', () => {
    expect(yourLineHref(null)).toBe('/flow-map?you=1')
    expect(yourLineHref('not-an-id')).toBe('/flow-map?you=1')
  })
})

describe('pickYourLine', () => {
  const list = [
    biz(A, { linked: true }),
    biz(B, { youPending: true }),
    biz(C, { linked: true, isYou: true }),
  ]

  it('opens on the named business when it is the reader’s, in review or counted', () => {
    expect(pickYourLine(list, B)?.id).toBe(B)
    expect(pickYourLine(list, C)?.id).toBe(C)
  })

  it('never opens on someone else’s business, even when the link names it', () => {
    expect(pickYourLine(list, A)?.id).toBe(C)
  })

  it('prefers a counted line, then one in review', () => {
    expect(pickYourLine(list, null)?.id).toBe(C)
    expect(pickYourLine([biz(A), biz(B, { youPending: true })], null)?.id).toBe(B)
  })

  it('is null for a reader with no line', () => {
    expect(pickYourLine([biz(A, { linked: true })], A)).toBeNull()
  })
})

describe('yourLineDrawAt', () => {
  const { delayMs, growMs, holdMs, fadeMs } = YOUR_LINE_DRAW

  it('waits for the camera, then grows, holds and fades once', () => {
    expect(yourLineDrawAt(0)).toBeNull()
    expect(yourLineDrawAt(delayMs - 1)).toBeNull()
    expect(yourLineDrawAt(delayMs)).toEqual({ grow: 0, glow: 1 })
    const mid = yourLineDrawAt(delayMs + growMs / 2)!
    expect(mid.grow).toBeGreaterThan(0.5)
    expect(mid.grow).toBeLessThan(1)
    expect(yourLineDrawAt(delayMs + growMs + 1)).toEqual({ grow: 1, glow: 1 })
    const fading = yourLineDrawAt(delayMs + growMs + holdMs + fadeMs / 2)!
    expect(fading.grow).toBe(1)
    expect(fading.glow).toBeCloseTo(0.5)
    expect(yourLineDrawAt(delayMs + growMs + holdMs + fadeMs)).toBeNull()
  })

  it('only ever grows', () => {
    let last = -1
    for (let t = delayMs; t < delayMs + growMs + holdMs; t += 50) {
      const g = yourLineDrawAt(t)!.grow
      expect(g).toBeGreaterThanOrEqual(last)
      last = g
    }
  })
})
