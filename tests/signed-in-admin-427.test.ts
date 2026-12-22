// =============================================================================
// Ticket 427 (Signed-In Refresh): Admin Overview and Analytics.
//   * one dark card, a link and a count per queue, white at zero
//   * recent activity names who decided and why
//   * every metric label says what it counts, and the city counts are whole
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: vi.fn() }))

import { AnalyticsNew, type AnalyticsData } from '@/components/admin/refresh/AnalyticsNew'
import { OverviewNew } from '@/components/admin/refresh/OverviewNew'
import { WAITING, WaitingCard, waitingLine } from '@/components/admin/refresh/WaitingCard'
import { countByCity, readAll, topQueries } from '@/lib/admin/analyticsCounts'
import { agoWords } from '@/lib/admin/ago'
import type { PendingCounts } from '@/lib/admin/pendingCounts'
import type { RecentDecision } from '@/lib/admin/recentDecisions'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
const text = (h: string) =>
  h
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const zero: PendingCounts = {
  entities: 0,
  claims: 0,
  verifications: 0,
  reports: 0,
  receipts: 0,
  reviews: 0,
  reflections: 0,
  feedback: 0,
  categoryRequests: 0,
}

beforeEach(() => vi.stubEnv('FEATURE_SIGNED_IN_REFRESH', 'true'))
afterEach(() => vi.unstubAllEnvs())

describe('Waiting for You', () => {
  it('has one link and one label for every count', () => {
    expect(WAITING.map((w) => w.key).sort()).toEqual(Object.keys(zero).sort())
    expect(WAITING.map((w) => w.label)).toContain('Category Requests')
  })

  it('says how much is waiting, and in how many queues', () => {
    expect(waitingLine(zero)).toBe('Nothing is waiting for review.')
    expect(waitingLine({ ...zero, claims: 1 })).toBe('1 item is waiting for review across 1 queue.')
    expect(waitingLine({ ...zero, claims: 1200, receipts: 3 })).toBe(
      '1,203 items are waiting for review across 2 queues.'
    )
  })

  it('is dark with gold counts, and greys a zero', () => {
    const h = html(createElement(WaitingCard, { counts: { ...zero, claims: 4 } }))
    expect(h).toContain('bg-[#08080A]')
    expect(h.match(/text-\[#C4A065\]/g)).toHaveLength(1)
    expect(h.match(/<a /g)).toHaveLength(WAITING.length)
    expect(h).not.toContain('admin-pending-alert')
  })

  it('keeps the pending count as the second paragraph of its link', () => {
    const h = html(createElement(WaitingCard, { counts: { ...zero, entities: 2 } }))
    const link = h.match(/<a [^>]*>(?:(?!<\/a>).)*Pending Entities.*?<\/a>/)![0]
    expect([...link.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map((m) => m[1])).toEqual([
      'Pending Entities',
      '2',
    ])
    expect(text(h.slice(h.indexOf('admin-pending-alert')))).toMatch(
      /Review Submissions 2 pages are waiting for review\./
    )
  })

  it('turns white with "Nothing Is Waiting" at zero', () => {
    const h = html(createElement(WaitingCard, { counts: zero }))
    expect(text(h)).toContain('Nothing Is Waiting')
    expect(h).not.toContain('#08080A')
    expect(h).not.toContain('#C4A065')
  })
})

describe('Recent Queue Activity', () => {
  const row: RecentDecision = {
    id: '1',
    status: 'rejected',
    title: 'Receipt From Day 6 Coffee',
    href: '/admin/receipts?status=rejected',
    reason: 'Unreadable',
    by: 'You',
    at: new Date(Date.now() - 2 * 3600_000).toISOString(),
  }

  it('says what was decided, why, by whom and when', () => {
    const t = text(html(createElement(OverviewNew, { counts: zero, decisions: [row] })))
    expect(t).toContain('Rejected Receipt From Day 6 Coffee Reason: Unreadable You · 2 hours ago')
  })

  it('has one plain sentence when nothing was decided', () => {
    const t = text(html(createElement(OverviewNew, { counts: zero, decisions: [] })))
    expect(t).toContain('No decisions yet.')
    expect(t).toContain('Make a Link Email Preview')
  })

  it('writes time in words', () => {
    const now = Date.parse('2026-12-22T12:00:00Z')
    const ago = (ms: number) => agoWords(new Date(now - ms).toISOString(), now)
    const [min, hour, day] = [60_000, 3600_000, 86_400_000]
    expect(ago(0)).toBe('Just now')
    expect(ago(min)).toBe('1 minute ago')
    expect(ago(2 * hour)).toBe('2 hours ago')
    expect(ago(day)).toBe('Yesterday')
    expect(ago(5 * day)).toBe('5 days ago')
    expect(ago(40 * day)).toBe('Nov 12, 2026')
  })
})

describe('Analytics', () => {
  const data: AnalyticsData = {
    members: 1204,
    places: 1097,
    emptySearches7d: 13,
    topEmpty: [{ query: 'locs near downtown', count: 3 }],
    topPages: [{ id: 'a', name: 'Lem', city: 'Chicago', views: 40 }],
    topCities: [{ name: 'Chicago', slug: 'chicago', count: 90 }],
    memberWeeks: [
      { label: 'Dec 15', count: 2 },
      { label: 'Dec 22', count: 5 },
    ],
    placeWeeks: [{ label: 'Dec 22', count: 0 }],
    runs: [],
  }
  const t = () => text(html(createElement(AnalyticsNew, { data })))

  it('labels every number with what it counts and for how long', () => {
    for (const s of [
      'Members · All Time 1,204',
      'Places Listed · All Time 1,097',
      'Searches With No Match · 7 Days 13',
      'Top Empty Searches Last 30 days.',
      'Most Viewed Pages Last 30 days.',
      'Top Cities by Listings All time.',
    ])
      expect(t()).toContain(s)
    expect(t()).not.toMatch(/Top Categories|Aggregation|\(|—/)
  })

  it('reads the weekly charts as weeks', () => {
    expect(t()).toContain('Highest: 5 in the week ending Dec 22.')
    expect(t()).toContain('No new places in the last 13 weeks.')
  })

  it('counts cities past the first 1,000 rows', async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ id: String(i) }))
    const seen: number[] = []
    const all = await readAll((from, to) => {
      seen.push(from)
      return Promise.resolve({ data: rows.slice(from, to + 1), error: null })
    })
    expect(all).toHaveLength(2300)
    expect(seen).toEqual([0, 1000, 2000])
  })

  it('never counts more in cities than there are listings', () => {
    const c = (slug: string) => ({ id: slug, cities: { name: slug, slug } })
    const rows = [c('b'), c('a'), c('a'), { id: 'x', cities: null }]
    const out = countByCity(rows)
    expect(out.map((r) => [r.slug, r.count])).toEqual([
      ['a', 2],
      ['b', 1],
    ])
    expect(out.reduce((n, r) => n + r.count, 0)).toBeLessThanOrEqual(rows.length)
  })

  it('counts one search typed in two cases once', () => {
    expect(topQueries([{ query: 'Locs' }, { query: 'locs' }, { query: 'spa' }], 1)).toEqual([
      { query: 'Locs', count: 2 },
    ])
  })
})

describe('the pages', () => {
  it('counts members past row security', () => {
    const src = readFileSync(path.join(__dirname, '..', 'app/admin/analytics/page.tsx'), 'utf8')
    expect(src).not.toMatch(/\bcreateClient\(/)
    expect(src).toContain('await requireAdmin()')
  })

  it.each(['app/admin/page.tsx', 'app/admin/analytics/page.tsx'])(
    '%s branches on the flag',
    (f) => {
      const src = readFileSync(path.join(__dirname, '..', f), 'utf8')
      expect(src).toContain("if (isFeatureEnabled('signedInRefresh'))")
    }
  )
})
