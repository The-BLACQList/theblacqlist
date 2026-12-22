// =============================================================================
// Ticket 424 (Signed-In Refresh): Insights
// =============================================================================
// The busiest-day card's weekday average, the delta words, the save count that
// never counts an unsave, and the new view in Filled, Thin and Empty. Flag off,
// the page keeps today's markup. vitest runs in node, so views render to
// static markup.
// =============================================================================

import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/dashboard/pages/p1/analytics',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/dashboard/OwnerShareButton', () => ({
  OwnerShareButton: ({ children, className }: { children: unknown; className?: string }) =>
    createElement('button', { type: 'button', className, 'data-share': '' }, children as never),
}))

import { InsightsLocked, InsightsView } from '@/components/signed-in/owner/InsightsView'
import { PageViewsChart, axisTop } from '@/components/signed-in/owner/PageViewsChart'
import { PeriodToggle } from '@/app/dashboard/pages/[entityId]/analytics/_components/PeriodToggle'
import {
  BUSIEST_MIN_VIEWS,
  busiestWeekday,
  dayShort,
  dayTitle,
  deltaWords,
  lastThirtyDays,
  padDaily,
} from '@/lib/analytics/insightsLook'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import type { DailyRow } from '@/lib/analytics/periods'

const read = (p: string) => readFileSync(p, 'utf8')
const PAGE_SRC = 'app/dashboard/pages/[entityId]/analytics/page.tsx'

const row = (date: string, page_views: number): DailyRow => ({
  snapshot_date: date,
  page_views,
  cta_clicks: 0,
  saves: 0,
  shares: 0,
})

/** 30 days from Sun Nov 22 2026 to Mon Dec 21 2026. Saturdays get `sat`, other days `other`. */
function month(sat: number, other: number): DailyRow[] {
  return padDaily([], '2026-11-22', '2026-12-21').map((d) =>
    row(d.snapshot_date, new Date(`${d.snapshot_date}T00:00:00Z`).getUTCDay() === 6 ? sat : other)
  )
}

describe('padDaily and lastThirtyDays', () => {
  it('fills a missing day with a zero row and keeps real rows', () => {
    const out = padDaily([row('2026-12-01', 4), row('2026-12-03', 2)], '2026-12-01', '2026-12-04')
    expect(out.map((d) => [d.snapshot_date, d.page_views])).toEqual([
      ['2026-12-01', 4],
      ['2026-12-02', 0],
      ['2026-12-03', 2],
      ['2026-12-04', 0],
    ])
  })

  it('reads the 30 finished days before today', () => {
    const { from, to } = lastThirtyDays(new Date('2026-12-22T15:00:00Z'))
    expect(from).toBe('2026-11-22')
    expect(to).toBe('2026-12-21')
    expect(padDaily([], from, to)).toHaveLength(30)
  })
})

describe('busiestWeekday', () => {
  it('averages each weekday and every other day over the 30', () => {
    // 4 Saturdays at 10, 26 other days at 2.
    const b = busiestWeekday(month(10, 2))
    expect(b).toEqual({ day: 'Saturday', dayBefore: 'Friday', avg: 10, rest: 2 })
  })

  it('counts a day with no row as a zero, not as missing', () => {
    // Only the Saturdays have rows; padded, the other 26 days are zeros.
    const sats = month(10, 0).filter((d) => d.page_views > 0)
    const b = busiestWeekday(padDaily(sats, '2026-11-22', '2026-12-21'))
    expect(b?.rest).toBe(0)
    // Unpadded, there would be no other days to compare with.
    expect(busiestWeekday(sats)).toBeNull()
  })

  it('wraps the day before Sunday to Saturday', () => {
    const days = padDaily([], '2026-11-22', '2026-12-21').map((d) =>
      row(d.snapshot_date, new Date(`${d.snapshot_date}T00:00:00Z`).getUTCDay() === 0 ? 12 : 1)
    )
    expect(busiestWeekday(days)).toMatchObject({ day: 'Sunday', dayBefore: 'Saturday' })
  })

  it('says nothing under the minimum, or when no day leads', () => {
    expect(busiestWeekday(month(1, 0))).toBeNull()
    expect(BUSIEST_MIN_VIEWS).toBe(30)
    expect(busiestWeekday(month(3, 3))).toBeNull()
  })
})

describe('deltaWords (U20, rule 9)', () => {
  it('is short on the tile and a full sentence for screen readers', () => {
    expect(deltaWords({ direction: 'up', percent: 12 }, 30)).toEqual({
      dir: 'up',
      text: '12% More',
      label: '12% more than the 30 days before',
    })
    expect(deltaWords({ direction: 'down', percent: 4 }, 365)).toMatchObject({
      text: '4% Fewer',
      label: '4% fewer than the 12 months before',
    })
    expect(deltaWords({ direction: 'same', percent: 0 }, 7)).toMatchObject({
      dir: 'same',
      text: 'About the Same',
    })
    expect(deltaWords(null, 30)).toBeNull()
  })
})

describe('New Saves never counts an unsave', () => {
  it('filters save_toggled to action = save', async () => {
    const calls: string[][] = []
    function chain(trail: string[]): unknown {
      const q = {
        then: (resolve: (v: { count: number }) => void) => {
          calls.push(trail)
          resolve({ count: 1 })
        },
      }
      return new Proxy(q, {
        get(target, prop: string) {
          if (prop === 'then') return target.then
          return (...args: unknown[]) => chain([...trail, `${prop}(${args.map(String).join(',')})`])
        },
      })
    }
    const supabase = { from: (t: string) => chain([`from(${t})`]) }
    const counts = await pagePeriodCounts(supabase as never, 'p1', 'a', 'b')
    expect(counts).toEqual({ views: 1, taps: 1, shares: 1, saves: 1 })
    const saves = calls.find((c) => c.includes('eq(event_name,save_toggled)'))
    expect(saves).toBeDefined()
    expect(saves).toContain('eq(properties->>action,save)')
  })
})

describe('PageViewsChart (rule 22, rule 21)', () => {
  const points = padDaily([row('2026-12-19', 9), row('2026-12-20', 3)], '2026-12-18', '2026-12-21').map(
    (d) => ({
      key: d.snapshot_date,
      title: dayTitle(d.snapshot_date),
      short: dayShort(d.snapshot_date),
      value: d.page_views,
      mark: d.snapshot_date === '2026-12-19',
    })
  )
  const html = renderToStaticMarkup(
    createElement(PageViewsChart, {
      points,
      caption: 'Page Views per Day, Dec 18 to Dec 21',
      markNote: 'Saturdays are the dark bars.',
    })
  )

  it('sets axis text in HTML at 13px, never in the SVG', () => {
    expect(html).toContain('text-[13px]')
    expect(html.match(/<svg[\s\S]*?<\/svg>/)![0]).not.toContain('<text')
    expect(axisTop(9)).toBe(10)
    expect(axisTop(45)).toBe(60)
  })

  it('puts the values in a hidden table inside a hidden div that names the weekday', () => {
    expect(html).toMatch(/<div class="sr-only" data-kit="visually-hidden"><table>/)
    expect(html).toContain('<caption>Page Views per Day, Dec 18 to Dec 21</caption>')
    expect(html).toContain('<th scope="row">Saturday, Dec 19</th><td>9</td>')
    expect(html).not.toMatch(/<table[^>]*sr-only/)
  })

  it('draws the marked weekday in ink, the rest in Edge grey, and names the high and low', () => {
    expect(html).toContain('fill="#1D1C1D"')
    expect(html).toContain('fill="#85838A"')
    expect(html).toContain('Highest: 9 on Dec 19. Lowest: 0 on Dec 18. Saturdays are the dark bars.')
  })
})

type ViewProps = ComponentProps<typeof InsightsView>

const BASE: ViewProps = {
  page: {
    id: 'p1',
    name: 'Sweet Hands Bakery',
    status: 'published',
    publicPath: '/atlanta/business/sweet-hands-bakery',
    slug: 'sweet-hands-bakery',
    categoryName: 'Bakery',
    cityName: 'Atlanta',
  },
  periodToggle: createElement(PeriodToggle, {
    fresh: true,
    period: '30d',
    options: [
      { key: '7d', label: '7 days' },
      { key: '30d', label: '30 days' },
    ],
  }),
  heading: 'Last 30 Days',
  span: '30 days',
  state: 'filled',
  stats: [
    { label: 'Page Views', value: 120, delta: { dir: 'up', text: '12% More', label: '12% more than the 30 days before' } },
    { label: 'Taps on Your Page', value: 14, sub: '3 from your storefront' },
    { label: 'New Saves', value: 5 },
    { label: 'Shares', value: 0 },
  ],
  compareLater: null,
  busiest: { day: 'Saturday', dayBefore: 'Friday', avg: 10, rest: 2 },
  happeningNow: true,
  chart: {
    title: 'Page Views by Day',
    points: [{ key: 'a', title: 'Saturday, Dec 19', short: 'Dec 19', value: 9, mark: true }],
    caption: 'Page Views per Day, Nov 22 to Dec 21',
    markNote: 'Saturdays are the dark bars.',
  },
  allTime: { saves: 31, reviews: 4 },
  storefront: {
    views: 40,
    clicks: 3,
    top: [{ kind: 'product', id: 'i1', name: 'Sweet Potato Pie', views: 22, clicks: 2, rate: 9 }],
    clicksNote: null,
  },
  postings: [],
  insightsFailed: false,
  posts: null,
  locked: null,
  explain: null,
}

const render = (over: Partial<ViewProps> = {}) =>
  renderToStaticMarkup(createElement(InsightsView, { ...BASE, ...over }))

describe('InsightsView', () => {
  it('Filled: the busiest-day card, the tiles, the chart, All Time and Storefront', () => {
    const html = render()
    expect(html).toContain('data-state="filled"')
    expect(html).toContain('My Business · Sweet Hands Bakery')
    expect(html).toMatch(/<h1[^>]*>Insights<\/h1>/)
    expect(html).toContain('Saturdays Have the Most Page Views')
    expect(html).toContain(
      'Over the last 30 days, Saturdays averaged 10 page views. Other days averaged 2. Post a new photo or a Happening Now update on Friday so it is up for Saturday.'
    )
    expect(html).toContain('href="/dashboard/pages/p1/posts"')
    expect(html).toMatch(/<h2[^>]*>Last 30 Days<\/h2>/)
    for (const label of ['Page Views', 'Taps on Your Page', 'New Saves', 'Shares']) {
      expect(html).toContain(`>${label}<`)
    }
    expect(html).toContain('3 from your storefront')
    expect(html).toContain('<span aria-hidden="true">12% More</span>')
    expect(html).toContain('<span class="sr-only">12% more than the 30 days before</span>')
    expect(html).toContain('Saves is how many saves the page has now. It drops when someone unsaves.')
    expect(html).toContain('1. Sweet Potato Pie')
    expect(html).toContain('22 views')
    expect(html).not.toContain('Total Views')
  })

  it('names only a photo when Happening Now is off', () => {
    const html = render({ happeningNow: false })
    expect(html).toContain('Post a new photo on Friday so it is up for Saturday.')
    expect(html).toContain('href="/dashboard/pages/p1/media"')
  })

  it('Thin: no busiest-day card, and says when changes will show', () => {
    const html = render({
      state: 'thin',
      busiest: null,
      compareLater: 'Your first visits. Changes show once there is a month to compare.',
    })
    expect(html).toContain('data-state="thin"')
    expect(html).not.toContain('Have the Most Page Views')
    expect(html).toContain('Your first visits. Changes show once there is a month to compare.')
  })

  it('Storefront: waits for the first clicks, and notes the clicks never recorded', () => {
    const html = render({
      storefront: {
        views: 4,
        clicks: 0,
        top: [],
        clicksNote: 'Item clicks before Nov 21, 2026 were never recorded.',
      },
    })
    expect(html).toContain('Top items show after your first clicks.')
    expect(html).toContain('Item clicks before Nov 21, 2026 were never recorded.')
  })

  it('Empty and live: one card with Share Your Page and Add Photos, no tiles (rule 40)', () => {
    const html = render({ state: 'empty', busiest: null, allTime: { saves: 0, reviews: 0 } })
    expect(html).toContain('data-state="empty"')
    expect(html).toContain('Your Numbers Start with Your First Visit')
    expect(html).toContain('Share Your Page')
    expect(html).toContain('Add Photos to Your Page')
    expect(html).not.toContain('data-kit="stat-grid"')
    expect(html).not.toContain('page-views-chart')
    expect(html).not.toContain('All Time')
    expect(html).not.toContain('Storefront')
  })

  it('Empty keeps the period heading the chips name (TA-16), with the card under it', () => {
    const html = render({ state: 'empty', busiest: null, heading: 'Last 7 Days' })
    expect(html).toMatch(/<h2[^>]*id="insights-period"[^>]*>Last 7 Days<\/h2>/)
    expect(html).toMatch(/<h3[^>]*>Your Numbers Start with Your First Visit<\/h3>/)
  })

  it('Empty after earlier visits: says the period was quiet, never "no one has opened it"', () => {
    const html = render({ state: 'empty', busiest: null, heading: 'Last 7 Days', seenBefore: true })
    expect(html).toContain('No Page Views in the Last 7 Days')
    expect(html).toContain('Try a longer range')
    expect(html).not.toContain('no one has opened it yet')
    expect(html).toContain('Share Your Page')
  })

  it('Empty but not live: says why, and links to finish the page', () => {
    const html = render({
      state: 'empty',
      busiest: null,
      page: { ...BASE.page, status: 'draft', publicPath: null },
    })
    expect(html).toContain('Your Numbers Start Once Your Page Is Live')
    expect(html).toContain('href="/dashboard/pages/p1/edit"')
    expect(html).not.toContain('data-share')
  })

  it('Starter: the Growth card has no gold', () => {
    const html = render({ locked: { lines: ['Compare with the period before'], href: '/dashboard/upgrade?page=p1' } })
    expect(html).toContain('Advanced Analytics Comes with Growth')
    expect(html).toContain('See Plans')
    expect(html).not.toMatch(/amber-gold|light-gold/)
  })

  it('Free: the lock page in the new look', () => {
    const html = renderToStaticMarkup(
      createElement(InsightsLocked, { page: { name: 'Sweet Hands Bakery' }, href: '/dashboard/upgrade?page=p1' })
    )
    expect(html).toMatch(/<h1[^>]*>Insights<\/h1>/)
    expect(html).toContain('Analytics Is a Paid Feature')
    expect(html).toContain('View Upgrade Options')
    expect(html).not.toMatch(/amber-gold|light-gold/)
  })

  it('period chips are 44px, in ink when chosen, and still named "7 days"', () => {
    const html = render()
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*min-h-11[^>]*>7 Days<\/button>/)
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*bg-ground[^>]*>30 Days<\/button>/)
    // Small text only where the kit overrides it for the new look.
    const small = [...html.matchAll(/class="([^"]*)"/g)]
      .map((m) => m[1]!)
      .filter((c) => /(^|\s)(text-xs|text-\[(\d|1[01])px\])(\s|$)/.test(c) && !/look-new:text-/.test(c))
    expect(small).toEqual([])
  })
})

describe('the page', () => {
  const src = read(PAGE_SRC)

  it('branches on the refresh flag and keeps today’s view when it is off', () => {
    expect(src).toContain("isFeatureEnabled('signedInRefresh')")
    expect(src).toContain('<InsightsView')
    expect(src).toContain('<InsightsLocked')
    // Today's view still reads the period's own days only.
    expect(src).toContain('dailyAll.filter((r) => r.snapshot_date >= sinceDateStr)')
    expect(src).toContain('label="Total Views"')
  })

  it('reads the busiest day from the 30 finished days, padded', () => {
    expect(src).toContain('busiestWeekday(padDaily(dailyAll, thirty.from, thirty.to))')
  })

  it('labels taps and new saves for what they count (rule 38)', () => {
    expect(src).toContain("label: 'Taps on Your Page'")
    expect(src).toContain("label: 'New Saves'")
  })
})

describe('new files', () => {
  it.each([
    'components/signed-in/owner/InsightsView.tsx',
    'components/signed-in/owner/PageViewsChart.tsx',
    'lib/analytics/insightsLook.ts',
  ])('%s has no gold, em dash, bare BLACQList or text under 12px', (f) => {
    const src = read(f)
    expect(src).not.toMatch(/amber-gold|light-gold/)
    expect(src).not.toContain('—')
    expect(src).not.toMatch(/(?<!The )BLACQList/)
    expect(src).not.toMatch(/text-\[(\d|1[01])px\]|text-xs/)
  })

  it('ExplainNumbers drops gold and small text in the new look', () => {
    const src = read('app/dashboard/pages/[entityId]/analytics/_components/ExplainNumbers.tsx')
    expect(src).toContain('look-new:hover:border-ink')
    expect(src).toContain('look-new:text-[13px]')
  })
})
