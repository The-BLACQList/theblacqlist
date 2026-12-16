import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Sellers first (founder 2026-12-15; Shop launch runbook Section 4a). With
 * FEATURE_SELLER_SETUP on and the cart and Shop pages off, an owner can set up
 * selling while shoppers see and buy nothing:
 *
 *   1. /marketplace shows the Opening Soon cover; /cart, the cart API and
 *      checkout answer 404.
 *   2. A Growth owner sees Your Shop (Shop Home, Products, Orders, Shop
 *      Setup), but not Services, and no live product link (the public page
 *      would 404). Shop Home shows its tiles and the setup card.
 *   3. The owner signs the Seller Agreement and opens the product editor.
 *
 * Runs only against a server started in that mode. playwright.config.ts keeps
 * an explicit value, so:
 *
 *   FEATURE_SELLER_SETUP=true FEATURE_CART=false FEATURE_MARKETPLACE_OPEN=false \
 *     pnpm exec playwright test e2e/seller-setup-only.spec.ts
 *
 * In any other mode (CI, the normal local run) every test skips. The agreement
 * step needs a non-production deployment or the final agreement version.
 * Hermetic: it makes its own Growth page and deletes it after.
 */

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const SELLER_SETUP = process.env.FEATURE_SELLER_SETUP === 'true'

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

// Closed = the cart answers 404 and /marketplace shows the Opening Soon cover
// (ticket 122: a proxy rewrite, so it answers 200, not 404).
async function shopClosed(request: import('@playwright/test').APIRequestContext): Promise<boolean> {
  const [cart, shop] = await Promise.all([
    request.get('/cart', { maxRedirects: 0 }),
    request.get('/marketplace', { maxRedirects: 0 }),
  ])
  return cart.status() === 404 && (await shop.text()).includes('The Shop Is Opening Soon')
}

let svc: SupabaseClient
let listingId: string | undefined

test.describe('sellers first: seller setup open, Shop closed', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    if (!SELLER_SETUP || !(await shopClosed(request))) return
    svc = serviceClient()
    const { data: owned, error: ownedError } = await svc
      .from('listings')
      .select('owner_user_id')
      .eq('id', FIXTURE_OWNED_ID)
      .single()
    expect(ownedError, 'global-setup must provision the owned fixture listing').toBeNull()
    const { data: category } = await svc
      .from('categories')
      .select('id')
      .not('parent_id', 'is', null)
      .eq('is_active', true)
      .order('slug')
      .limit(1)
      .single()
    const { data, error } = await svc
      .from('listings')
      .insert({
        name: `E2E Sellers First ${RUN_ID}`,
        slug: `e2e-sellers-first-${RUN_ID}`,
        entity_type: 'business',
        tier: 'growth',
        status: 'published',
        owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
        category_id: (category as { id: string }).id,
        location_type: 'virtual',
        tagline: 'Fixture for the sellers first spec',
      })
      .select('id')
      .single()
    expect(error, `fixture listing insert failed: ${error?.message}`).toBeNull()
    listingId = (data as { id: string }).id
  })

  test.afterAll(async () => {
    if (listingId) await svc.from('listings').delete().eq('id', listingId)
  })

  test.beforeEach(async ({ request }) => {
    test.skip(!SELLER_SETUP, 'FEATURE_SELLER_SETUP is not on for this run')
    test.skip(!(await shopClosed(request)), 'The Shop is open on this server')
  })

  test('shoppers find no Shop, cart or checkout', async ({ request }) => {
    for (const path of ['/marketplace', '/marketplace/products']) {
      const res = await request.get(path, { maxRedirects: 0 })
      expect(await res.text(), `${path} shows the Opening Soon cover`).toContain('The Shop Is Opening Soon')
    }
    for (const path of ['/cart', '/api/cart']) {
      const res = await request.get(path, { maxRedirects: 0 })
      expect(res.status(), path).toBe(404)
    }
    const res = await request.post('/api/checkout', { data: {}, maxRedirects: 0 })
    expect(res.status(), 'POST /api/checkout').toBe(404)
  })

  test('the owner sees the seller tools, not the Shop-only ones', async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/dashboard/products')
    expect(page.url(), 'the products page must not redirect').toContain('/dashboard/products')
    for (const href of ['/dashboard/shop', '/dashboard/products', '/dashboard/sell', '/dashboard/orders']) {
      await expect(page.locator(`a[href="${href}"]`).first(), href).toBeAttached()
    }
    await expect(page.locator('a[href="/dashboard/services"]')).toHaveCount(0)
    await expect(page.getByLabel('View public product page')).toHaveCount(0)
  })

  test('Shop Home shows the tiles and what is left to set up', async ({ page }) => {
    await loginAsOwner(page)
    await page.goto(`/dashboard/shop?listing=${listingId}`)
    await expect(page.getByRole('heading', { name: 'Shop Home', level: 1 })).toBeVisible()
    await expect(page.getByTestId('shop-tile-to-ship')).toContainText('Orders to Ship')
    await expect(page.getByTestId('shop-tile-sales')).toContainText('Sales This Week')
    await expect(page.getByTestId('shop-tile-payouts')).toHaveAttribute('data-payout-state', 'not_set_up')
    await expect(page.getByTestId('shop-setup-card')).toContainText('0 of 5 Done')
    await expect(page.getByTestId('shop-attention')).toContainText('Nothing Needs You Right Now')
    // The storefront waits for the Shop to open.
    await expect(page.getByTestId('shop-view-storefront')).toHaveCount(0)
    await page.getByRole('link', { name: 'Continue Setup' }).click()
    await expect(page).toHaveURL(new RegExp(`/dashboard/sell\\?listing=${listingId}`))
  })

  test('the owner signs the Seller Agreement and opens the product editor', async ({ page }) => {
    test.setTimeout(120_000)
    await loginAsOwner(page)
    await page.goto(`/dashboard/sell?listing=${listingId}`)
    expect(page.url(), 'seller setup must open /dashboard/sell').toContain('/dashboard/sell')
    const agreement = page.getByTestId('sell-agreement-form')
    await agreement.getByRole('checkbox').check()
    await agreement.getByRole('button', { name: 'Accept and Continue' }).click()
    await expect(page.locator('[data-sell-step="agreement"]')).toHaveAttribute('data-sell-state', 'done')

    // Add Your First Product opens the editor with this page already picked.
    await page.getByTestId('sell-step-toggle-product').click()
    await page.getByRole('link', { name: 'Add Your First Product' }).click()
    await page.waitForURL(/\/dashboard\/products\/new\?listing=/)
    expect(page.url(), 'seller setup must open the editor').toContain('/dashboard/products/new')
    await expect(page.getByRole('combobox', { name: 'Page', exact: true })).toHaveValue(listingId!)
  })
})
