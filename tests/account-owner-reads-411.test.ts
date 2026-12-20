// =============================================================================
// Ticket 411 (My Account round 3, owner reads; founder 2026-12-19).
//   * O2: "{n} More" / "Same as Last Week" / "{n} Fewer", never a percent or "down"
//   * Free: no page views; Starter: this week only; Growth+: vs last week
//   * D1: only week-on-week numbers in the strip; Posts This Month outside
//   * One Thing Today: a review reply first (when the plan allows), then the
//     biggest open step with its edit link, then the first post, then a tip
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  accountOneThing,
  compareText,
  monthWindows,
  viewsLevel,
  weekVsLast,
  weekWindows,
  type AccountOneThingInput,
} from '@/lib/account/refresh/owner'
import type { NeedsYouItem } from '@/lib/dashboard/home'
import { POST_WHY, STEP_WHY } from '@/lib/dashboard/oneThing'
import { canAccess } from '@/lib/stripe/features'
import type { PageToDos } from '@/lib/listings/pageToDos'

const NOW = new Date('2026-12-20T15:00:00Z')

describe('O2 words', () => {
  it('says More, Same or Fewer, never a percent or down', () => {
    expect(compareText(5, 2)).toBe('3 More')
    expect(compareText(2, 2)).toBe('Same as Last Week')
    expect(compareText(1, 3)).toBe('2 Fewer')
    expect(compareText(0, 0, 'Month')).toBe('Same as Last Month')
    for (const [a, b] of [[0, 9], [9, 0], [4, 4]] as const) {
      expect(compareText(a, b)).not.toMatch(/%|down|Down|▼/)
    }
  })
})

describe('what each plan sees', () => {
  const level = (tier: string) =>
    viewsLevel({ analytics: canAccess(tier, 'analytics'), advanced: canAccess(tier, 'analytics_advanced') })

  it('Free none, Starter this week, Growth and Premium compare', () => {
    expect(level('free')).toBe('none')
    expect(level('starter')).toBe('this_week')
    expect(level('growth')).toBe('compare')
    expect(level('premium')).toBe('compare')
  })

  const counts = { reviews: { now: 2, before: 1 }, views: { now: 40, before: 30 }, posts: { now: 1, before: 3 } }

  it('Free: reviews in the strip, posts outside it, no views', () => {
    const out = weekVsLast({ ...counts, views: null }, 'none')
    expect(out.week.map((s) => s.label)).toEqual(['New Reviews'])
    expect(JSON.stringify(out)).not.toContain('Views')
    expect(out.posts).toEqual({ label: 'Posts This Month', value: 1, change: '2 Fewer' })
  })

  it('Starter: this week of views, no comparison', () => {
    const out = weekVsLast({ ...counts, views: { now: 40, before: null } }, 'this_week')
    expect(out.week[0]).toEqual({ key: 'views', label: 'Page Views', value: 40, change: null })
    expect(out.week[1]).toMatchObject({ label: 'New Reviews', change: '1 More' })
  })

  it('Growth: views vs last week', () => {
    expect(weekVsLast(counts, 'compare').week[0]).toMatchObject({ value: 40, change: '10 More' })
  })

  it('posts off: nothing about posts', () => {
    expect(weekVsLast({ ...counts, posts: null }, 'compare').posts).toBeNull()
  })
})

describe('the windows', () => {
  it('this 7 days and the 7 before, back to back', () => {
    const w = weekWindows(NOW)
    expect(w.thisWeek).toEqual({ from: '2026-12-13T15:00:00.000Z', to: '2026-12-20T15:00:00.000Z' })
    expect(w.lastWeek.to).toBe(w.thisWeek.from)
    expect(w.lastWeek.from).toBe('2026-12-06T15:00:00.000Z')
  })

  it('this month so far and all of last month, across a year end', () => {
    const m = monthWindows(new Date('2027-01-05T10:00:00Z'))
    expect(m.thisMonth.from).toBe('2027-01-01T00:00:00.000Z')
    expect(m.lastMonth).toEqual({ from: '2026-12-01T00:00:00.000Z', to: '2027-01-01T00:00:00.000Z' })
  })
})

describe('One Thing Today on My Account', () => {
  const todos = (open: PageToDos['open']): PageToDos => ({ open, done: [], doneCount: 0, total: open.length, editHref: '/dashboard/pages/p1/edit' })
  const cover = { id: 'cover', label: 'Add a Cover Photo', done: false, weight: 10, area: 'Photos & Video', href: '/dashboard/pages/p1/edit#photos' }
  const social = { id: 'social', label: 'Add a Social Link', done: false, weight: 3, area: 'Contact & Buttons', href: '/dashboard/pages/p1/edit#social' }
  const reply: NeedsYouItem = { key: 'reviews', label: 'Reply to Reviews', detail: '2 reviews have no reply yet.', href: '/x/business/y#reviews-heading', count: 2 }
  const base: AccountOneThingInput = { pageId: 'p1', needs: [], todos: todos([cover]), canPost: true, hasActivePost: false, now: NOW }

  it('puts a review to answer first when the plan allows replies', () => {
    const one = accountOneThing({ ...base, needs: [reply] })
    expect(one).toMatchObject({ key: 'reply', label: 'Reply to Reviews', href: reply.href })
  })

  it('on Free (no replies) goes to the page step instead', () => {
    const read = { ...reply, label: 'Read New Reviews' }
    expect(accountOneThing({ ...base, needs: [read] }).key).toBe('step')
  })

  it('links the biggest open step to its edit card, with why', () => {
    const one = accountOneThing(base)
    expect(one).toEqual({ key: 'step', label: 'Add a Cover Photo', why: STEP_WHY.cover, href: '/dashboard/pages/p1/edit#photos' })
    expect(accountOneThing({ ...base, todos: todos([social]) }).why).toBe(
      "It's the biggest step left on your page. You'll find it in Contact & Buttons."
    )
  })

  it('with nothing open, the next goal is the first post', () => {
    expect(accountOneThing({ ...base, todos: todos([]) })).toEqual({
      key: 'post',
      label: 'Post an Update',
      why: POST_WHY,
      href: '/dashboard/pages/p1/posts',
    })
  })

  it('then a photo tip, never empty', () => {
    const one = accountOneThing({ ...base, todos: todos([]), hasActivePost: true })
    expect(one.key).toBe('photo')
    expect(one.label).toMatch(/^Photo Tip: /)
    expect(one.href).toBe('/dashboard/pages/p1/media')
    expect(accountOneThing({ ...base, todos: null, canPost: false }).key).toBe('photo')
  })
})

describe('the reads', () => {
  const src = readFileSync(path.join(process.cwd(), 'lib/account/refresh/ownerData.ts'), 'utf8')

  it('reads only their own page, and its plan-aware to-do list', () => {
    expect(src).toContain(".eq('owner_user_id', userId)")
    expect(src).toContain('pageToDos(checklistForPage(finish')
    expect(src).toContain('resolveCoverImage(row.cover_image_path')
  })

  it('reads no page views on Free', () => {
    expect(src).toContain("level === 'none' ? null : views(thisWeek)")
    expect(src).toContain("level === 'compare' ? views(lastWeek)")
  })
})
