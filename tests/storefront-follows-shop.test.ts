// =============================================================================
// Ticket 308: storefront lines and owner shop pages follow the Shop switch
// =============================================================================
// The Shop (Marketplace) is parked until after launch, so FEATURE_MARKETPLACE_OPEN
// is off and the public Shop is covered. Founder 2026-12-02: "yes 4". With the
// switch off, no plan card, compare row, /pricing line or Cue plan answer may
// sell a storefront, the owner's Products and Services tools are hidden and
// covered, and the four product and service actions refuse before they touch a
// table. With the switch on, everything is exactly as before. Modelled on
// tests/plan-job-lines.test.ts (ticket 289).
// =============================================================================

import { beforeEach, describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const h = vi.hoisted(() => ({
  flags: {} as Record<string, boolean>,
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
}))

vi.mock('@/lib/env', () => ({ APP_ENV: 'preview', isFeatureEnabled: (f: string) => h.flags[f] ?? false }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: h.createClient,
  createServiceClient: h.createServiceClient,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: vi.fn() }))

import { PLANS, planFeatures } from '@/lib/stripe/plans'
import { planCompareGroups, visibleCompareGroups } from '@/lib/stripe/planCompare'
import { buildShellGroups, type ShellFlags } from '@/lib/account/shellNav'
import { matchSoonFeature } from '@/lib/features/opening-soon'
import { QuickActions } from '@/components/dashboard/home/QuickActions'
import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { createProductAction } from '@/lib/actions/marketplace/createProduct'
import { createServiceAction } from '@/lib/actions/marketplace/createService'
import { updateProductAction } from '@/lib/actions/marketplace/updateProduct'
import { updateServiceAction } from '@/lib/actions/marketplace/updateService'

const read = (f: string) => readFileSync(path.resolve(process.cwd(), f), 'utf8')
const ALL_OPEN = { free: true, starter: true, growth: true, premium: true }
// Plural only: Growth's AI line ("product, service, event ... descriptions") is
// about the Offerings list on the page, which stays open, not the Shop.
const SHOP_WORDS = /storefront|\bproducts\b/i
const growth = PLANS.find((p) => p.slug === 'growth')!
const premium = PLANS.find((p) => p.slug === 'premium')!

describe('plan lines with the Shop closed (ticket 308)', () => {
  it('no plan line sells a storefront or products', () => {
    for (const jobsOpen of [true, false]) {
      for (const p of PLANS) {
        for (const line of planFeatures(p, { jobsOpen, marketplaceOpen: false })) {
          expect(line, `${p.slug}: ${line}`).not.toMatch(SHOP_WORDS)
        }
      }
    }
  })

  it('Growth drops its storefront line and Premium keeps only events', () => {
    const g = planFeatures(growth, { jobsOpen: true, marketplaceOpen: false })
    expect(g).not.toContain('A storefront for up to 25 products and services')
    expect(g).toHaveLength(growth.features.length - 1)

    const p = planFeatures(premium, { jobsOpen: true, marketplaceOpen: false })
    expect(p).not.toContain('Unlimited products, services, and events (Growth has 25 and 3)')
    expect(p).toContain('Unlimited events (Growth has 3)')
    expect(p).toHaveLength(premium.features.length)
  })

  it('keeps every other line, in order', () => {
    for (const p of PLANS) {
      const closed = planFeatures(p, { jobsOpen: true, marketplaceOpen: false })
      const kept = p.features.filter((l) => !SHOP_WORDS.test(l))
      expect(
        closed.filter((l) => l !== 'Unlimited events (Growth has 3)'),
        p.slug
      ).toEqual(kept)
    }
  })

  it('with jobs closed too, neither jobs nor a storefront is sold', () => {
    for (const p of PLANS) {
      for (const line of planFeatures(p, { jobsOpen: false, marketplaceOpen: false })) {
        expect(line, `${p.slug}: ${line}`).not.toMatch(/\bjobs?\b|storefront|\bproducts\b/i)
      }
    }
  })

  it('with the Shop open, the lines are exactly as written', () => {
    for (const p of PLANS) {
      expect(planFeatures(p, { jobsOpen: true, marketplaceOpen: true })).toEqual(p.features)
    }
    // Non-vacuity: Growth and Premium do sell the storefront when open.
    expect(growth.features).toContain('A storefront for up to 25 products and services')
    expect(premium.features).toContain(
      'Unlimited products, services, and events (Growth has 25 and 3)'
    )
  })

  it('the compare grid has no storefront row while closed', () => {
    for (const jobsOpen of [true, false]) {
      for (const groups of [
        planCompareGroups({ jobsOpen, marketplaceOpen: false }),
        visibleCompareGroups(ALL_OPEN, { jobsOpen, marketplaceOpen: false }),
      ]) {
        for (const g of groups) {
          for (const r of g.rows) {
            expect(r.label).not.toMatch(SHOP_WORDS)
            expect(r.note ?? '').not.toMatch(SHOP_WORDS)
          }
        }
      }
    }
    const open = planCompareGroups().flatMap((g) => g.rows.map((r) => r.label))
    expect(open).toContain('Storefront products and services')
  })

  it('every page that prints plans reads the Shop switch', () => {
    for (const f of [
      'app/(public)/pricing/page.tsx',
      'app/(public)/for-business/page.tsx',
      'app/dashboard/upgrade/page.tsx',
    ]) {
      expect(read(f), f).toMatch(/isFeatureEnabled\('marketplaceOpen'\)/)
    }
    // Every /pricing sentence that names the storefront is behind the switch.
    const pricing = read('app/(public)/pricing/page.tsx')
    for (const m of pricing.matchAll(/^.*storefront.*$/gim)) {
      if (/marketplaceOpen|isFeatureEnabled|^\s*(\/\/|\*)/.test(m[0])) continue
      throw new Error(`/pricing names the storefront outside the switch: ${m[0].trim()}`)
    }
    expect(read('lib/ai/cue/owner/help.ts')).toMatch(
      /planFeatures\(p, \{ jobsOpen, marketplaceOpen \}\)/
    )
    // /for-vendors pitches a storefront only while Growth is on sale AND the Shop is open.
    expect(read('app/(public)/for-vendors/page.tsx')).toMatch(
      /growthOpen && isFeatureEnabled\('marketplaceOpen'\) \? <SellingOpen \/> : <SellingClosed \/>/
    )
    for (const f of [
      'app/(public)/pricing/PricingPlans.tsx',
      'app/dashboard/upgrade/UpgradePlans.tsx',
    ]) {
      expect(read(f), f).toMatch(/planFeatures\(plan, \{ jobsOpen, marketplaceOpen \}\)/)
    }
  })
})

describe('owner Shop tools follow the switch (ticket 308)', () => {
  const flags: ShellFlags = {
    ownerReceipts: true,
    posts: true,
    bookings: true,
    shop: true,
    collectiveSoon: true,
  }
  const offer = (shop: boolean) =>
    buildShellGroups({
      isOwner: true,
      isAdmin: false,
      pageId: 'p1',
      counts: {
        saved: 0,
        reviews: 0,
        claims: 0,
        claimsPending: 0,
        receipts: 0,
        receiptsToVerify: 0,
      },
      flags: { ...flags, shop },
    })
      .find((g) => g.slug === 'offer')!
      .items.map((i) => i.label)

  it('hides Products and Services in the menu while closed', () => {
    expect(offer(false)).toEqual(['Offerings', 'Events', 'Bookings'])
    expect(offer(true)).toEqual(['Products', 'Services', 'Offerings', 'Events', 'Bookings'])
  })

  it('hides the Products and Services quick action while closed', () => {
    const html = (shop: boolean) =>
      renderToStaticMarkup(createElement(QuickActions, { pageId: 'p1', posts: true, shop }))
    expect(html(false)).not.toContain('/dashboard/products')
    expect(html(false)).not.toContain('Products and Services')
    expect(html(true)).toContain('/dashboard/products')
  })

  it.each([
    '/dashboard/products',
    '/dashboard/products/new',
    '/dashboard/products/abc/edit',
    '/dashboard/services',
    '/dashboard/services/new',
    '/dashboard/services/abc/edit',
  ])('covers %s with the Marketplace cover', (p) => {
    expect(matchSoonFeature(p)).toEqual({ feature: 'marketplace', kind: 'page' })
  })

  it('reads the switch where the menu and Home are built', () => {
    expect(read('lib/account/shellData.ts')).toMatch(/shop: isFeatureEnabled\('marketplaceOpen'\)/)
    // Sellers first (2026-12-15): Home also shows the Shop tools while only seller setup is open.
    expect(read('app/dashboard/page.tsx')).toMatch(/shop=\{isFeatureEnabled\('marketplaceOpen'\) \|\| sellingOpen\(\)\}/)
  })
})

describe('product and service actions follow the switch (ticket 308)', () => {
  const actions = [
    ['createProductAction', () => createProductAction(null, new FormData())],
    ['createServiceAction', () => createServiceAction(null, new FormData())],
    ['updateProductAction', () => updateProductAction(null, new FormData())],
    ['updateServiceAction', () => updateServiceAction(null, new FormData())],
  ] as const

  beforeEach(() => {
    vi.clearAllMocks()
    h.flags = { marketplaceOpen: false }
    h.createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null } }) },
    })
  })

  it.each(actions)('%s refuses before any table is touched while closed', async (_name, run) => {
    expect(await run()).toEqual({ error: SHOP_CLOSED_MESSAGE })
    expect(h.createClient).not.toHaveBeenCalled()
    expect(h.createServiceClient).not.toHaveBeenCalled()
  })

  it.each(actions)('%s runs as before while open', async (_name, run) => {
    h.flags.marketplaceOpen = true
    // Products also need the cart since sellers first (sellingOpen); services don't.
    h.flags.cart = true
    const result = await run()
    expect(result).not.toEqual({ error: SHOP_CLOSED_MESSAGE })
    // Signed out, so it stops at the sign-in check, which means it got past the switch.
    expect(h.createClient).toHaveBeenCalledTimes(1)
    expect(result && 'error' in result ? result.error : '').toMatch(/signed in/)
  })

  it('the refusal says plainly that nothing was saved', () => {
    expect(SHOP_CLOSED_MESSAGE).toMatch(/isn't open yet/)
    expect(SHOP_CLOSED_MESSAGE).toMatch(/Nothing was saved/)
  })
})
