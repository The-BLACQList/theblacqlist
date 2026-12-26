// Admin pending-work signals: source contracts (F-2, 2026-09-19).
//
// The founder walked the tester path with their own test business sitting in
// the queue and saw nothing on the admin dashboard or the side menu that said
// so. The count already existed on the overview; it was one figure among five
// and appeared nowhere else. The fix is one shared helper, a waiting card
// on the overview, count pills in the sidebar, and revalidation from the
// actions that change the numbers.
//
// The helper, the layout and the page are async server components behind
// `requireAdmin()` and the service client, so vitest (node, no jsdom) cannot
// render them. These tests read the source instead and pin the four places a
// regression would be silent: the count drifting from the queue page's own
// filter, the page growing back its own inline query, the pill rendering a
// "0", and an approve/reject leaving the pill stale.

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { WaitingCard } from '@/components/admin/refresh/WaitingCard'
import type { PendingCounts } from '@/lib/admin/pendingCounts'

const REPO_ROOT = path.resolve(__dirname, '..')
const read = (rel: string) => readFileSync(path.join(REPO_ROOT, rel), 'utf8')

const HELPER = 'lib/admin/pendingCounts.ts'
const LAYOUT = 'app/admin/layout.tsx'
const PAGE = 'app/admin/page.tsx'
const SIDEBAR = 'components/admin/AdminSidebar.tsx'
const NAV_GROUPS = 'lib/admin/navGroups.ts'
const WAITING_CARD = 'components/admin/refresh/WaitingCard.tsx'
const OVERVIEW = 'components/admin/refresh/OverviewNew.tsx'

// Every action that moves a row out of one of the counted "pending" states.
const REVALIDATING_ACTIONS = [
  'lib/actions/admin/approveEntity.ts',
  'lib/actions/admin/rejectEntity.ts',
  'lib/actions/admin/approveClaim.ts',
  'lib/actions/admin/rejectClaim.ts',
  'lib/actions/admin/moderateReview.ts',
  'lib/actions/admin/moderateReviewUpdate.ts',
]

describe('lib/admin/pendingCounts.ts', () => {
  const src = read(HELPER)

  it('is server-only and uses the service client', () => {
    expect(src).toMatch(/^import 'server-only'/m)
    expect(src).toContain('createServiceClient()')
  })

  it('counts pending listings the way /admin/entities lists them (no soft-deleted rows)', () => {
    // The queue page applies `.is('deleted_at', null)`; a count that skips it
    // can say "3" above a page that shows two.
    const listingsQuery = src.slice(
      src.indexOf(".from('listings')"),
      src.indexOf(".from('claims')")
    )
    expect(listingsQuery).toContain(".eq('status', 'pending')")
    expect(listingsQuery).toContain(".is('deleted_at', null)")
  })

  it('uses head-only counts so no rows travel', () => {
    const selects = src.match(/\.select\('id', \{ count: 'exact', head: true \}\)/g) ?? []
    expect(selects.length).toBeGreaterThanOrEqual(6)
    expect(src).not.toMatch(/\.select\('\*'/)
  })

  it('reads community reviews at the status /admin/reviews calls Pending', () => {
    expect(src).toContain(".from('reviews')")
    expect(src).toContain(".eq('status', 'intake')")
  })

  it('maps every count onto a sidebar href that exists in the nav config', () => {
    const sidebar = read(NAV_GROUPS)
    const mapping = src.slice(src.indexOf('export function toSidebarCounts'))
    const hrefs = [...mapping.matchAll(/'(\/admin\/[a-z-]+)':/g)].map((m) => m[1])
    expect(hrefs.length).toBeGreaterThanOrEqual(2)
    for (const href of hrefs) {
      expect(sidebar, `${href} is not a nav config href`).toContain(`href: '${href}'`)
    }
  })
})

describe('app/admin/layout.tsx', () => {
  const src = read(LAYOUT)

  it('fetches the counts once and hands them to the sidebar', () => {
    expect(src).toContain("from '@/lib/admin/pendingCounts'")
    expect(src).toContain('await getPendingCounts()')
    expect(src).toMatch(/<AdminSidebar[^>]*counts=\{toSidebarCounts\(/)
  })
})

describe('app/admin/page.tsx', () => {
  const src = read(PAGE)

  it('no longer owns an inline pending-listings query', () => {
    // If this comes back the overview and the sidebar can disagree again.
    expect(src).not.toContain(".from('listings')")
    expect(src).not.toContain(".eq('status', 'pending'),")
    expect(src).toContain('getPendingCounts()')
  })

  it('hands the counts to the overview, which opens with the waiting card', () => {
    expect(src).toContain('<OverviewNew counts={counts}')
    const view = read(OVERVIEW)
    const cardAt = view.indexOf('<WaitingCard counts={counts} />')
    expect(cardAt).toBeGreaterThan(-1)
    expect(cardAt).toBeLessThan(view.indexOf('title="Recent Queue Activity"'))
  })
})

describe('components/admin/refresh/WaitingCard.tsx', () => {
  const src = read(WAITING_CARD)
  const none: PendingCounts = {
    entities: 0,
    claims: 0,
    verifications: 0,
    reports: 0,
    reviews: 0,
    receipts: 0,
    feedback: 0,
    categoryRequests: 0,
    reflections: 0,
  }

  it('shows no submissions alert at zero', () => {
    const html = renderToStaticMarkup(createElement(WaitingCard, { counts: { ...none, claims: 2 } }))
    expect(html).not.toContain('admin-pending-alert')
    expect(renderToStaticMarkup(createElement(WaitingCard, { counts: none }))).toContain(
      'Nothing Is Waiting'
    )
  })

  it('links straight to the pending queue', () => {
    const html = renderToStaticMarkup(createElement(WaitingCard, { counts: { ...none, entities: 1 } }))
    const alert = html.slice(html.indexOf('admin-pending-alert'))
    expect(alert).toContain('href="/admin/entities?status=pending"')
    expect(alert).toContain('1 page is waiting')
  })

  it('carries no em dash in its copy', () => {
    const withoutComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(withoutComments).not.toContain('—')
  })
})

describe('components/admin/AdminSidebar.tsx', () => {
  const src = read(SIDEBAR)
  const nav = read('lib/admin/navGroups.ts')
  const rail = read('components/nav/NavRail.tsx')

  it('takes counts as an optional prop keyed by href', () => {
    expect(src).toMatch(/counts\?: Record<string, number>/)
    expect(nav).toMatch(/counts\?\.\[it\.href\]/)
  })

  it('renders the pill only above zero, with an accessible label', () => {
    const pill = rail.slice(rail.indexOf('{badge > 0 && ('), rail.indexOf('</Link>'))
    expect(pill.length).toBeGreaterThan(0)
    expect(pill).toContain("aria-label={`${badge} ${item.badgeLabel ?? 'pending'}`}")
    expect(pill).toContain('data-testid={`${testIdPrefix}-count-')
    expect(src).toContain('testIdPrefix="admin-nav"')
  })
})

describe('admin actions revalidate the admin layout', () => {
  for (const rel of REVALIDATING_ACTIONS) {
    it(`${rel} calls revalidatePath('/admin', 'layout')`, () => {
      const src = read(rel)
      expect(src).toContain("import { revalidatePath } from 'next/cache'")
      expect(src).toContain("revalidatePath('/admin', 'layout')")
    })
  }
})
