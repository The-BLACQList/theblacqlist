// =============================================================================
// Ticket 367: One Thing Today on Business Home.
//   * one suggestion, never empty: a photo tip is always there
//   * the next undone page step, a post when the plan can run one and none is
//     live, and a photo tip, rotating by day
//   * the copy: Title Case labels, none of the banned words
//   * the page: behind the habits flag, on top of Needs You
// =============================================================================

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { pageChecklist } from '@/lib/dashboard/home'
import { oneThingToday, type OneThingInput } from '@/lib/dashboard/oneThing'
import { PHOTO_TIPS } from '@/lib/media/photoQuality'

const DAY = 86_400_000
const at = (day: number) => new Date(day * DAY + 15 * 3_600_000)

const done = pageChecklist({ cover: true, tagline: true, description: true, contact: true, cta: true, seoTitle: true })
const noTagline = pageChecklist({ cover: true, tagline: false, description: false, contact: true, cta: true, seoTitle: true })

const input = (over: Partial<OneThingInput> = {}): OneThingInput => ({
  pageId: 'p1',
  checklist: done,
  canPost: false,
  hasActivePost: false,
  now: at(20_000),
  ...over,
})

describe('oneThingToday', () => {
  it('is a photo tip when nothing else is waiting, a different tip on another day', () => {
    const a = oneThingToday(input({ now: at(20_000) }))
    const b = oneThingToday(input({ now: at(20_001) }))
    expect(a.key).toBe('photo')
    expect(a.href).toBe('/dashboard/pages/p1/media')
    expect(a.label).toBe(`Photo Tip: ${PHOTO_TIPS[20_000 % PHOTO_TIPS.length]!.title}`)
    expect(b.label).not.toBe(a.label)
  })

  it('rotates through the next page step, a post and a photo tip', () => {
    const seen = new Set<string>()
    for (let d = 0; d < 6; d++) {
      seen.add(oneThingToday(input({ checklist: noTagline, canPost: true, now: at(30_000 + d) })).key)
    }
    expect([...seen].sort()).toEqual(['photo', 'post', 'step'])
  })

  it('names the first undone step, never a later one', () => {
    const steps = Array.from({ length: 4 }, (_, d) => oneThingToday(input({ checklist: noTagline, now: at(40_000 + d) })))
    const step = steps.find((s) => s.key === 'step')!
    expect(step.label).toBe('Write a Tagline')
    expect(step.href).toBe('/dashboard/pages/p1/edit')
  })

  it('suggests a post only when the plan can run one and none is live or scheduled', () => {
    const keys = (over: Partial<OneThingInput>) =>
      new Set(Array.from({ length: 4 }, (_, d) => oneThingToday(input({ ...over, now: at(50_000 + d) })).key))
    expect(keys({ canPost: true }).has('post')).toBe(true)
    expect(keys({ canPost: true, hasActivePost: true }).has('post')).toBe(false)
    expect(keys({ canPost: false }).has('post')).toBe(false)
  })

  it('copy: Title Case labels and none of the banned words', () => {
    const all = Array.from({ length: 12 }, (_, d) =>
      oneThingToday(input({ checklist: noTagline, canPost: true, now: at(60_000 + d) }))
    )
    for (const t of all) {
      expect(t.label).toMatch(/^[A-Z]/)
      expect(`${t.label} ${t.detail}`).not.toMatch(/verified|confirmed|\ball\b|\bevery\b|\bonly\b|100%|—|\(|\)/i)
    }
  })
})

describe('Business Home wiring', () => {
  const page = readFileSync('app/dashboard/page.tsx', 'utf8')
  const card = readFileSync('components/dashboard/home/NeedsYou.tsx', 'utf8')

  it('is behind the habits flag and sits on top of Needs You', () => {
    expect(page).toMatch(/const oneThing = habitsOn\s*\?\s*oneThingToday\(/)
    expect(page).toContain('<NeedsYou items={needs} oneThing={oneThing} />')
    const band = card.indexOf('data-testid="one-thing-today"')
    expect(band).toBeGreaterThan(card.indexOf('id="needs-you-heading"'))
    expect(band).toBeLessThan(card.indexOf("You&apos;re All Caught Up"))
  })
})
