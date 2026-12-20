// =============================================================================
// Ticket 411 (My Account round 3, owners; founder 2026-12-19). Pure helpers for
// the owner reads: O2 This Week vs Last, Posts This Month, and One Thing Today
// on /account. The reads are in ownerData.ts. Client-safe.
//
//   * Copy is "{n} More", "Same as Last Week" or "{n} Fewer". Never a percent,
//     never red, never "down".
//   * Free shows reviews and posts only: no page views (founder 12-19).
//   * Starter sees this week's views; Growth and up compare with last week.
//   * D1: only week-on-week numbers sit under This Week vs Last. Posts This
//     Month is monthly, so it sits outside the strip.
// =============================================================================

import type { NeedsYouItem } from '@/lib/dashboard/home'
import { oneThingToday, POST_WHY, STEP_WHY } from '@/lib/dashboard/oneThing'
import type { PageToDos } from '@/lib/listings/pageToDos'

export const DAY_MS = 86_400_000
export const WEEK_MS = 7 * DAY_MS

export type Span = 'Week' | 'Month'

/** "3 More", "Same as Last Week", "2 Fewer". Never a percent and never "down". */
export function compareText(current: number, previous: number, span: Span = 'Week'): string {
  const d = current - previous
  if (d === 0) return `Same as Last ${span}`
  return d > 0 ? `${d} More` : `${-d} Fewer`
}

export interface WeekStat {
  key: 'views' | 'reviews'
  label: string
  value: number
  /** vs last week, or null where the plan shows this week only. */
  change: string | null
}

export interface MonthStat {
  label: string
  value: number
  change: string
}

export interface WeekVsLast {
  /** Under "This Week vs Last". Never empty: New Reviews shows on every plan. */
  week: WeekStat[]
  /** Posts This Month, outside the strip (D1). Null with posts off. */
  posts: MonthStat | null
}

/** What the plan shows of page views on /account (founder 12-19). */
export type ViewsLevel = 'none' | 'this_week' | 'compare'

export function viewsLevel({ analytics, advanced }: { analytics: boolean; advanced: boolean }): ViewsLevel {
  if (!analytics) return 'none'
  return advanced ? 'compare' : 'this_week'
}

/** This 7 days and the 7 before, ending now. */
export function weekWindows(now: Date) {
  const end = now.getTime()
  return {
    thisWeek: { from: new Date(end - WEEK_MS).toISOString(), to: now.toISOString() },
    lastWeek: { from: new Date(end - 2 * WEEK_MS).toISOString(), to: new Date(end - WEEK_MS).toISOString() },
  }
}

/** This calendar month so far and all of last month, UTC (a few hours at the edge is fine for a count). */
export function monthWindows(now: Date) {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const thisStart = new Date(Date.UTC(y, m, 1))
  const lastStart = new Date(Date.UTC(y, m - 1, 1))
  return {
    thisMonth: { from: thisStart.toISOString(), to: now.toISOString() },
    lastMonth: { from: lastStart.toISOString(), to: thisStart.toISOString() },
  }
}

export interface WeekCounts {
  reviews: { now: number; before: number }
  views: { now: number; before: number | null } | null
  posts: { now: number; before: number } | null
}

/** O2's numbers, worded one way everywhere (D1). */
export function weekVsLast(counts: WeekCounts, level: ViewsLevel): WeekVsLast {
  const week: WeekStat[] = []
  if (level !== 'none' && counts.views) {
    week.push({
      key: 'views',
      label: 'Page Views',
      value: counts.views.now,
      change: level === 'compare' && counts.views.before !== null ? compareText(counts.views.now, counts.views.before) : null,
    })
  }
  week.push({
    key: 'reviews',
    label: 'New Reviews',
    value: counts.reviews.now,
    change: compareText(counts.reviews.now, counts.reviews.before),
  })
  return {
    week,
    posts: counts.posts
      ? { label: 'Posts This Month', value: counts.posts.now, change: compareText(counts.posts.now, counts.posts.before, 'Month') }
      : null,
  }
}

// ---------------------------------------------------------------------------
// One Thing Today on /account.
// ---------------------------------------------------------------------------

export interface AccountOneThing {
  key: 'reply' | 'step' | 'post' | 'photo'
  label: string
  /** Why This Tip? */
  why: string
  href: string
}

export interface AccountOneThingInput {
  pageId: string
  needs: readonly NeedsYouItem[]
  todos: PageToDos | null
  canPost: boolean
  hasActivePost: boolean
  now: Date
}

/**
 * One suggestion, never empty:
 *   1. a review to answer, when the plan allows replies;
 *   2. else the biggest step left on the page, linked to its edit card;
 *   3. else (the page is complete) the first post, then the daily rotation.
 */
export function accountOneThing(input: AccountOneThingInput): AccountOneThing {
  const reply = input.needs.find((n) => n.key === 'reviews' && n.label === 'Reply to Reviews')
  if (reply) {
    return {
      key: 'reply',
      label: reply.label,
      why: `${reply.detail} A reply shows everyone who reads it that you're listening.`,
      href: reply.href,
    }
  }
  const step = input.todos?.open[0]
  if (step) {
    return {
      key: 'step',
      label: step.label,
      why: (STEP_WHY as Record<string, string | undefined>)[step.id] ?? `It's the biggest step left on your page. You'll find it in ${step.area}.`,
      href: step.href,
    }
  }
  // Nothing open: the next goal is the first post (411), when they can post.
  if (input.canPost && !input.hasActivePost) {
    return { key: 'post', label: 'Post an Update', why: POST_WHY, href: `/dashboard/pages/${input.pageId}/posts` }
  }
  // Else the daily photo tip (the rotation with no step and no post is the tip).
  const tip = oneThingToday({ pageId: input.pageId, checklist: [], canPost: false, hasActivePost: true, now: input.now })
  return { key: 'photo', label: tip.label, why: tip.detail, href: tip.href }
}
