// =============================================================================
// Ticket 418 (Signed-In Refresh): the shell.
//   * the frame sets data-look="new" and the cool ground only with the flag on
//   * the phone bar's title is the page's menu name, or where you are
//   * the site's links join the drawer as a closed group
//   * with oneBar the rail draws ONE fixed bar (mark, title, Search, Menu);
//     without it the old second bar is unchanged (admin, flag off)
//   * globals.css hides the site header below lg only while that bar is there
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ usePathname: () => '/account/saved' }))
vi.mock('@/lib/actions/auth/signOut', () => ({ signOutAction: async () => {} }))

import { NavRail, RailTitle } from '@/components/nav/NavRail'
import {
  SITE_GROUP_SLUG,
  barPageName,
  buildShellGroups,
  siteGroup,
  type ShellCounts,
  type ShellFlags,
} from '@/lib/account/shellNav'

const ROOT = path.resolve(__dirname, '..')
const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8')

const counts: ShellCounts = {
  saved: 4,
  reviews: 2,
  claims: 1,
  claimsPending: 1,
  receipts: 0,
  messagesUnread: 3,
  receiptsToVerify: 0,
}
const flags: ShellFlags = {
  ownerReceipts: true,
  posts: true,
  bookings: true,
  shop: true,
  collectiveSoon: true,
}
const member = buildShellGroups({ isOwner: false, isAdmin: false, pageId: null, counts, flags })
const owner = buildShellGroups({ isOwner: true, isAdmin: false, pageId: 'p1', counts, flags })

describe('barPageName', () => {
  it('names the page from the menu', () => {
    expect(barPageName('/account/saved', member, 'My Account')).toBe('Saved')
    expect(barPageName('/account/claims/123', member, 'My Account')).toBe('Claims')
    expect(barPageName('/dashboard/pages/p1/analytics', owner, 'My Business')).toBe('Insights')
    expect(barPageName('/dashboard/pages/p1/events/new', owner, 'My Business')).toBe('Events')
  })

  it('says where you are on Overview, Home and unlisted pages', () => {
    expect(barPageName('/account', member, 'My Account')).toBe('My Account')
    expect(barPageName('/dashboard', owner, 'My Business')).toBe('My Business')
    expect(barPageName('/account/look-preview', member, 'My Account')).toBe('My Account')
  })
})

describe('siteGroup', () => {
  it('carries the site header links, with Soon on The Collective while covered', () => {
    const g = siteGroup(true)
    expect(g.slug).toBe(SITE_GROUP_SLUG)
    expect(g.label).toBe('The BLACQList')
    expect(g.items.map((i) => i.label)).toEqual([
      'Home',
      'Discover',
      'Map',
      'The Collective',
      'For Business',
    ])
    expect(g.items.find((i) => i.href === '/flow-map')?.soon).toBe(true)
    expect(siteGroup(false).items.find((i) => i.href === '/flow-map')?.soon).toBeUndefined()
    expect(g.items[0]).toMatchObject({ href: '/', exact: true })
  })
})

const base = {
  navLabel: 'Account Navigation',
  testIdPrefix: 'account-nav',
  groups: member,
  storageKey: 'test-nav',
  defaultOpen: ['you'],
  brand: createElement(RailTitle, { children: 'My Account' }),
  barTitle: createElement(RailTitle, { mark: false, children: 'My Account' }),
  drawerTitle: 'My Account Menu',
  drawerDescription: 'Your pages.',
}

describe('NavRail phone bar', () => {
  it('keeps the old second bar when oneBar is not set', () => {
    const out = renderToStaticMarkup(createElement(NavRail, base))
    expect(out).toContain('sticky top-14 z-40 flex h-15')
    expect(out).not.toContain('data-one-bar')
    expect(out).not.toContain('account-nav-bar-title')
    expect(out).toContain('data-testid="account-nav-menu"')
  })

  it('draws one fixed bar with the mark, the page name, Search and Menu', () => {
    const out = renderToStaticMarkup(
      createElement(NavRail, {
        ...base,
        oneBar: {
          title: 'Saved',
          search: createElement('a', { href: '/search', 'aria-label': 'Search' }),
          siteGroup: siteGroup(true),
        },
      })
    )
    expect(out).toContain('data-one-bar=""')
    expect(out).toMatch(/fixed inset-x-0 top-0 z-50 flex h-14 [^"]*md:h-16 lg:hidden/)
    expect(out).toContain('aria-label="The BLACQList Home"')
    expect(out).toMatch(/data-testid="account-nav-bar-title"[^>]*>Saved</)
    expect(out).toMatch(/truncate/)
    expect(out).toContain('aria-label="Search"')
    expect(out).toContain('data-testid="account-nav-menu"')
    expect(out).not.toContain('sticky top-14 z-40')
    // Closed drawer: the site group is not drawn in the desktop rail.
    expect(out).not.toContain('account-nav-group-site')
  })

  it('the bar title is not a heading (the page keeps its own h1)', () => {
    const src = read('components/nav/NavRail.tsx')
    const bar = src.slice(src.indexOf('props.oneBar ? ('), src.indexOf(') : (', src.indexOf('props.oneBar ? (')))
    expect(bar).not.toMatch(/<h[1-6]/)
  })

  it('the site group only joins the drawer', () => {
    const src = read('components/nav/NavRail.tsx')
    expect(src).toContain('const extra = inDrawer ? props.oneBar?.siteGroup : undefined')
    expect(src).toContain('<RailPanel {...props} inDrawer onReport={onReport} />')
    expect(src).toContain('activeHref(pathname, allItems(groups, lead))')
  })
})

describe('frame and CSS', () => {
  it('the frame sets the look and the cool ground only with the flag', () => {
    const src = read('components/account/SignedInFrame.tsx')
    expect(src).toContain("const newLook = isFeatureEnabled('signedInRefresh')")
    expect(src).toContain("data-look={newLook ? 'new' : undefined}")
    expect(src).toContain('bg-pale-lavender look-new:bg-[#F4F4F7]')
    expect(src).toMatch(/newLookSearch=\{\s*newLook \?/)
  })

  it('admin keeps its own rail bar (426 moves admin)', () => {
    expect(read('app/admin/layout.tsx')).not.toContain('oneBar')
  })

  it('the site header carries the marker, and hides below lg only beside the one bar', () => {
    expect(read('components/nav/public-header.tsx')).toContain('data-site-header=""')
    const css = read('app/globals.css')
    expect(css).toMatch(
      /@media \(width < 64rem\) \{\s*body:has\(\[data-one-bar\]\) \[data-site-header\] \{\s*display: none;/
    )
    expect(css).toMatch(/html:has\(\[data-one-bar\]\) \{\s*scroll-padding-top: 4rem;/)
    expect(css).toMatch(/@media \(width >= 48rem\) \{\s*html:has\(\[data-one-bar\]\) \{\s*scroll-padding-top: 4\.5rem;/)
  })
})
