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

// ---------------------------------------------------------------------------
// Ticket 412: the owner page, Blend 1.
// ---------------------------------------------------------------------------

/** The to-do One Thing Today names (its biggest open step), if it names one. */
export function oneThingStepId(oneThing: AccountOneThing, todos: PageToDos | null): string | undefined {
  if (oneThing.key !== 'step') return undefined
  return todos?.open.find((t) => t.href === oneThing.href && t.label === oneThing.label)?.id
}

/** True when a compareText change is up on last time. */
export function isUp(change: string | null): boolean {
  return Boolean(change?.endsWith(' More'))
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

const NOTE_PARTS: Record<NeedsYouItem['key'], (n: NeedsYouItem) => string> = {
  review: () => 'Your Page Is in Review',
  // Free can't reply, so its item reads "Read New Reviews" (487).
  reviews: (n) =>
    n.label === 'Reply to Reviews'
      ? `${many(n.count ?? 1, 'Review', 'Reviews')} to Answer`
      : many(n.count ?? 1, 'New Review', 'New Reviews'),
  messages: (n) => `${many(n.count ?? 1, 'Message', 'Messages')} Waiting`,
  receipts: (n) => `${many(n.count ?? 1, 'Receipt', 'Receipts')} to Verify`,
}

/**
 * The greeting's one line from their data: what's waiting (two at most), then
 * a good week when a number is up. Never a "0", never a slow-week line here.
 * With O2 hidden it says nothing about the week (D3).
 */
export function ownerNote({ needs, week }: { needs: readonly NeedsYouItem[]; week: WeekVsLast | null }): string {
  const parts = needs.slice(0, 2).map((n) => NOTE_PARTS[n.key](n))
  if (week && [...week.week.map((s) => s.change), week.posts?.change ?? null].some(isUp)) {
    parts.push('Your Page Had a Good Week')
  }
  return parts.length > 0 ? `${parts.join(' · ')}.` : 'All Caught Up.'
}

/**
 * O2 guard: a slow week says what to try next. Shown under the numbers when
 * nothing is up and something is fewer. Never red, never "down".
 */
export function slowWeekLine(week: WeekVsLast): string | null {
  const changes = [...week.week.map((s) => s.change), week.posts?.change ?? null]
  if (changes.some(isUp)) return null
  if (!changes.some((c) => c?.endsWith(' Fewer'))) return null
  return 'A quiet week. A new post or a fresh photo gives people a reason to look again.'
}

/** Needs You items under Then, When You Have Time: all but the one in One Thing Today. */
export function thenItems(needs: readonly NeedsYouItem[], oneThing: AccountOneThing): NeedsYouItem[] {
  return oneThing.key === 'reply' ? needs.filter((n) => n.key !== 'reviews') : [...needs]
}

/** The One Thing Today button. */
export const ONE_THING_BUTTON: Record<AccountOneThing['key'], string> = {
  reply: 'Reply Now',
  step: 'Start Now',
  post: 'Write a Post',
  photo: 'Add Photos',
}

/** Why This Tip?: how the one thing is picked, on plans that can reply to reviews. */
export const ONE_THING_HOW =
  'We pick one thing a day: reviews waiting for a reply first, then the biggest step left on your page, then a post or a photo idea.'

/** The same on Free, where a review reply is never the one thing (487). */
export const ONE_THING_HOW_FREE =
  'We pick one thing a day: the biggest step left on your page first, then a post or a photo idea.'

// Off switches on /account (412). The named switches (Hide Setup Checklist,
// Weekly Snapshot) don't exist yet, so each block carries its own Hide and
// Show, kept in a cookie: no migration.

export type OwnerBlock = 'o1' | 'o2'
export const OWNER_HIDE_COOKIE = 'blacq-account-hide'
const BLOCKS: readonly OwnerBlock[] = ['o1', 'o2']

export function isOwnerBlock(v: unknown): v is OwnerBlock {
  return typeof v === 'string' && (BLOCKS as readonly string[]).includes(v)
}

export function parseHidden(raw: string | null | undefined): Set<OwnerBlock> {
  return new Set((raw ?? '').split(',').filter(isOwnerBlock))
}

export function serializeHidden(hidden: ReadonlySet<OwnerBlock>): string {
  return BLOCKS.filter((b) => hidden.has(b)).join(',')
}
