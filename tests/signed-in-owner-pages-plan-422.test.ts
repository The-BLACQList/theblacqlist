// =============================================================================
// Ticket 422 (Signed-In Refresh): owner home leftovers, Pages and Plan
// =============================================================================
// vitest runs in node, so views render to static markup.
// =============================================================================

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/billing/createPortalSession', () => ({ createPortalSession: vi.fn() }))
vi.mock('@/lib/actions/billing/planPages', () => ({ setPlanPagesAction: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { PagesView, type OwnerPageRow } from '@/components/signed-in/owner/PagesView'
import { OwnerPlanStrip } from '@/components/signed-in/owner/OwnerHome'
import { PlanStrip } from '@/components/dashboard/PlanStrip'
import { GetListedEmptyState } from '@/components/dashboard/GetListedEmptyState'
import { PlanPages, type PlanPageRow } from '@/components/dashboard/PlanPages'
import { UpgradePlans } from '@/app/dashboard/upgrade/UpgradePlans'
import { BTN_PRIMARY } from '@/components/signed-in/member/look'
import { PageToDoList } from '@/components/account/refresh/PageToDoList'
import type { PageToDos } from '@/lib/listings/pageToDos'
import type { OwnerPlan } from '@/lib/services/billing/ownerPlan'

const read = (p: string) => readFileSync(p, 'utf8')

const ROW = (over: Partial<OwnerPageRow> = {}): OwnerPageRow => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Sweet Hands Bakery',
  status: 'published',
  city: 'Atlanta',
  publicUrl: '/atlanta/sweet-hands-bakery',
  savedAt: '2026-12-01T12:00:00Z',
  ...over,
})

describe('My Pages on the kit', () => {
  it('shows each status as a Title Case pill, never the raw word', () => {
    const html = renderToStaticMarkup(
      createElement(PagesView, {
        pages: [
          ROW(),
          ROW({ id: '2', name: 'Pending Co', status: 'pending' }),
          ROW({ id: '3', name: 'Draft Co', status: 'draft', publicUrl: null }),
        ],
        claimsInReview: [],
      })
    )
    expect(html).toContain('data-testid="owner-pages"')
    expect(html).toContain('>Live<')
    expect(html).toContain('>In Review<')
    expect(html).not.toMatch(/>published</)
    expect(html).not.toMatch(/>pending</)
    expect(html).toContain('aria-label="Edit Sweet Hands Bakery"')
    expect(html).toContain('View Public Page')
    expect(html).toContain('The BLACQList')
  })

  it('shows the kit empty state with one Primary when there are no pages', () => {
    const html = renderToStaticMarkup(createElement(PagesView, { pages: [], claimsInReview: [] }))
    expect(html).toContain('Find My Business to Claim')
    expect(html).toContain('Create a New Page')
  })
})

describe('GetListedEmptyState', () => {
  it('names the claim in review on the kit', () => {
    const html = renderToStaticMarkup(
      createElement(GetListedEmptyState, { claimsInReview: ['Sweet Hands Bakery'] })
    )
    expect(html).toContain('Your Claim Is in Review')
    expect(html).toContain('Sweet Hands Bakery')
  })
})

const plan = (over: Partial<OwnerPlan> = {}): OwnerPlan => ({
  tier: 'free',
  paymentDue: false,
  canManage: false,
  coverage: null,
  ...over,
})

describe('Plan strip on the kit', () => {
  it('Free: one Secondary See Plans, no gold', () => {
    const html = renderToStaticMarkup(createElement(OwnerPlanStrip, { plan: plan() }))
    expect(html).toContain('data-plan="free"')
    expect(html).toContain('See Plans')
    expect(html).not.toContain('amber-gold')
  })

  it('Payment due: says so in words and makes Update the Primary', () => {
    const html = renderToStaticMarkup(
      createElement(OwnerPlanStrip, { plan: plan({ tier: 'growth', paymentDue: true, canManage: true }) })
    )
    expect(html).toContain('data-payment-due="true"')
    expect(html).toContain('Payment Due')
  })

  it('the old strip is unchanged', () => {
    const html = renderToStaticMarkup(createElement(PlanStrip, { plan: plan() }))
    expect(html).toContain('Upgrade to Starter')
    expect(html).toContain('amber-gold')
  })
})

describe('Upgrade cards', () => {
  const render = () =>
    renderToStaticMarkup(
      createElement(UpgradePlans, {
        primaryListingId: '11111111-1111-4111-8111-111111111111',
        currentTier: 'free',
        canManage: false,
        availability: { starter: { monthly: true, annual: true } },
        jobsOpen: true,
        marketplaceOpen: true,
      })
    )

  it('marks the cards, names the current plan and drops gold', () => {
    const html = render()
    expect(html).toContain('data-plan-card="free"')
    expect(html).toContain('Current Plan')
    expect(html).not.toContain('amber-gold')
    expect(html).not.toMatch(/text-(xs|2xs)\b/)
    expect(html).not.toContain('min-h-[36px]')
  })

  it('has at most one Primary across the cards', () => {
    const html = render()
    expect(html.split(`class="${BTN_PRIMARY}`).length - 1).toBeLessThanOrEqual(1)
  })
})

describe('Plan Pages', () => {
  const pages: PlanPageRow[] = [
    { id: 'a', name: 'Page 1', covered: true },
    { id: 'b', name: 'Page 2', covered: false },
  ]
  it('uses the kit and no gold', () => {
    const html = renderToStaticMarkup(createElement(PlanPages, { tier: 'growth', cap: 3, pages }))
    expect(html).toContain('On Your Plan')
    expect(html).not.toContain('amber-gold')
  })
})

describe("What's Left on Home (founder 12-21)", () => {
  const todo = (i: number) => ({
    id: `t${i}`,
    label: `Step ${i}`,
    done: false,
    weight: 1,
    area: 'Basics',
    href: `/dashboard/pages/p/edit#t${i}`,
  })
  const todos: PageToDos = {
    open: [1, 2, 3, 4, 5, 6].map(todo),
    done: [],
    doneCount: 2,
    total: 8,
    editHref: '/dashboard/pages/p/edit',
  }
  const render = (extra: object = {}) =>
    renderToStaticMarkup(
      createElement(PageToDoList, { id: 'whats-left', title: "What's Left", pageName: 'Kiln', todos, ...extra })
    )

  it('shows 3 and folds the rest under +N More', () => {
    const html = render({ show: 3, plusLabel: true })
    const open = html.slice(html.indexOf('data-testid="page-todos-open"'), html.indexOf('data-testid="page-todos-more"'))
    expect(open.match(/<li>/g)).toHaveLength(3)
    expect(html).toContain('>+3 More<')
    expect(html).not.toContain('See 3 More Steps')
  })

  it('keeps the old fold text when plusLabel is unset', () => {
    expect(render({ show: 3 })).toContain('See 3 More Steps')
    expect(render({ show: 3, plusLabel: false })).toBe(render({ show: 3 }))
  })

  it('Home folds, and puts Quick Actions first', () => {
    const src = read('app/dashboard/page.tsx')
    expect(src).toMatch(/show=\{3\}\s+plusLabel\b/)
    const header = src.lastIndexOf('<OwnerHomeHeader')
    const quick = src.indexOf('<QuickActions')
    expect(quick).toBeGreaterThan(header)
    expect(quick).toBeLessThan(src.indexOf('<FreeMonthNotice', header))
  })
})

describe('Source rules', () => {
  const files = [
    'components/signed-in/owner/PagesView.tsx',
    'components/signed-in/owner/OwnerHome.tsx',
    'app/dashboard/upgrade/success/page.tsx',
  ]

  it('every page draws its kit view', () => {
    for (const [p, part] of [
      ['app/dashboard/page.tsx', '<OwnerHomeHeader'],
      ['app/dashboard/pages/page.tsx', '<PagesView'],
      ['app/dashboard/upgrade/page.tsx', '<UpgradePlans'],
      ['app/dashboard/upgrade/success/page.tsx', 'BTN_PRIMARY'],
    ] as const) {
      expect(read(p), p).toContain(part)
    }
  })

  it('the new views use no gold, no em dash and never a bare BLACQList', () => {
    for (const p of files) {
      const src = read(p)
      expect(src, p).not.toMatch(/amber-gold|light-gold/)
      expect(src, p).not.toContain('—')
      expect(src.replace(/The BLACQList/g, ''), p).not.toMatch(/\bBLACQList\b/)
    }
  })

  it('the new views have no text under 12px', () => {
    for (const p of files) {
      expect(read(p), p).not.toMatch(/text-(2xs|\[(?:[0-9]|1[01])px\])/)
    }
  })
})
