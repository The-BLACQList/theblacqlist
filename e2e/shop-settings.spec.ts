import { test, expect, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Shop round 2, 2e: Shop Settings. Shipping profiles (edit, make default,
 * delete with a move), returns, About This Shop and Vacation Mode, and what the
 * storefront and Shop Home show for them.
 *
 * Hermetic: its own Growth page owned by the e2e owner, with a seller account
 * row, two shipping profiles and one draft product on the default profile.
 * Deleting the page cascades to the rest.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const SLUG = `e2e-shop-settings-${RUN_ID}`
const SHOP_NAME = `E2E Shop Settings ${RUN_ID}`
const MUG_SLUG = `e2e-ss-mug-${RUN_ID}`

let svc: SupabaseClient
let listingId: string
let productId: string
const profiles: Record<'standard' | 'express', string> = { standard: '', express: '' }

test.beforeAll(async () => {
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

  const { data: listing, error: listingError } = await svc
    .from('listings')
    .insert({
      name: SHOP_NAME,
      slug: SLUG,
      entity_type: 'vendor',
      tier: 'growth',
      status: 'published',
      owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
      category_id: (category as { id: string } | null)?.id ?? null,
      location_type: 'virtual',
      tagline: 'Fixture for the shop settings spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  const { error: accountError } = await svc.from('seller_accounts').insert({ listing_id: listingId, return_policy: '14_days' })
  expect(accountError, `fixture seller account insert failed: ${accountError?.message}`).toBeNull()

  for (const [key, row] of [
    ['standard', { name: `Standard ${RUN_ID}`, base_cents: 500, additional_item_cents: 100, is_default: true }],
    ['express', { name: `Express ${RUN_ID}`, base_cents: 1500, additional_item_cents: 500, is_default: false }],
  ] as const) {
    const { data, error } = await svc
      .from('shipping_profiles')
      .insert({ listing_id: listingId, processing_days_min: 1, processing_days_max: 3, ...row })
      .select('id')
      .single()
    expect(error, `fixture shipping profile insert failed: ${error?.message}`).toBeNull()
    profiles[key] = (data as { id: string }).id
  }

  const slug = MUG_SLUG
  const { data: product, error: productError } = await svc
    .from('marketplace_products')
    .insert({
      listing_id: listingId,
      name: `Speckled Mug ${RUN_ID}`,
      slug,
      global_slug: slug,
      price_cents: 2500,
      status: 'draft',
      shipping_profile_id: profiles.standard,
    })
    .select('id')
    .single()
  expect(productError, `fixture product insert failed: ${productError?.message}`).toBeNull()
  productId = (product as { id: string }).id
})

test.afterAll(async () => {
  if (listingId) await svc.from('listings').delete().eq('id', listingId)
})

const settingsUrl = () => `/dashboard/shop/settings?listing=${listingId}`
const profileItem = (page: Page, key: 'standard' | 'express') => page.locator(`[data-profile-id="${profiles[key]}"]`)

test.describe('shop settings', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
  })

  test('the page lists profiles with the default first', async ({ page }) => {
    await page.goto(settingsUrl())
    await expect(page.getByTestId('shop-settings')).toBeVisible()
    for (const id of ['vacation', 'look', 'about', 'shipping', 'returns']) {
      await expect(page.getByTestId(`settings-section-${id}`)).toBeVisible()
    }
    await expect(page.getByTestId('settings-profile')).toHaveCount(2)
    await expect(page.getByTestId('settings-profile').first()).toHaveAttribute('data-default', 'true')
    await expect(profileItem(page, 'standard').getByTestId('settings-profile-using')).toHaveText('1 Product')
    await expect(profileItem(page, 'standard').getByTestId('settings-profile-summary')).toHaveText(
      '$5.00 First Item · $1.00 Each Extra Item · Ships in 1 to 3 Days'
    )
  })

  test('edit a profile and make it the default', async ({ page }) => {
    await page.goto(settingsUrl())
    const express = profileItem(page, 'express')
    await express.getByTestId('settings-profile-edit').locator('summary').click()
    const form = express.getByTestId('settings-profile-form')
    await form.locator('input[name="base"]').fill('9')
    await form.locator('input[name="free_over"]').fill('75')
    await form.getByRole('button', { name: 'Save Profile' }).click()
    await expect(form.getByTestId('settings-profile-form-saved')).toHaveText('Shipping Profile Saved')
    await expect(express.getByTestId('settings-profile-summary')).toContainText('$9.00 First Item')
    await expect(express.getByTestId('settings-profile-summary')).toContainText('Free Over $75.00')

    await express.getByRole('button', { name: 'Make Default' }).click()
    await expect(profileItem(page, 'express')).toHaveAttribute('data-default', 'true')
    await expect(profileItem(page, 'standard')).toHaveAttribute('data-default', 'false')
    await expect(page.getByTestId('settings-profile-default-badge')).toHaveCount(1)
  })

  test('delete a profile and move its product', async ({ page }) => {
    await page.goto(settingsUrl())
    const standard = profileItem(page, 'standard')
    await standard.getByTestId('settings-profile-delete').locator('summary').click()
    const form = standard.getByTestId('settings-profile-delete-form')
    await expect(form.locator('select[name="move_to"]')).toHaveValue(profiles.express)
    await form.getByRole('button', { name: 'Delete This Profile' }).click()
    await expect(page.getByTestId('settings-profile')).toHaveCount(1)
    await expect(profileItem(page, 'express').getByTestId('settings-profile-using')).toHaveText('1 Product')

    const { data } = await svc.from('marketplace_products').select('shipping_profile_id').eq('id', productId).single()
    expect(data).toEqual({ shipping_profile_id: profiles.express })
  })

  test('returns and About This Shop save, and the storefront shows About', async ({ page }) => {
    await page.goto(settingsUrl())
    const returns = page.getByTestId('settings-returns')
    await returns.locator('input[name="return_policy"][value="30_days"]').check()
    await returns.locator('textarea[name="return_note"]').fill('Unused items in their box.')
    await returns.getByRole('button', { name: 'Save Returns' }).click()
    await expect(returns.getByTestId('settings-returns-saved')).toHaveText('Returns Saved')

    const about = page.getByTestId('settings-about')
    await about.locator('textarea[name="shop_about"]').fill(`Small-batch mugs thrown by hand. ${RUN_ID}`)
    await about.getByRole('button', { name: 'Save About' }).click()
    await expect(about.getByTestId('settings-about-saved')).toHaveText('About This Shop Saved')

    const { data } = await svc.from('seller_accounts').select('return_policy, return_note, shop_about').eq('listing_id', listingId).single()
    expect(data).toEqual({
      return_policy: '30_days',
      return_note: 'Unused items in their box.',
      shop_about: `Small-batch mugs thrown by hand. ${RUN_ID}`,
    })

    await page.goto(`/vendors/${SLUG}`)
    await expect(page.getByTestId('storefront-about')).toContainText(`Small-batch mugs thrown by hand. ${RUN_ID}`)
    await expect(page.getByTestId('storefront-away')).toHaveCount(0)
  })

  test('a slow link tap on Shop Home shows the gold bar and Loading at once', async ({ page }) => {
    // Founder walk 2026-12-18: Continue Setup showed nothing while the next page
    // loaded. Hold the next page so the tap is slow on purpose, prefetch too.
    await page.goto(`/dashboard/shop?listing=${listingId}`)
    await page.route(/\/dashboard\/products\/new/, async (route) => {
      await new Promise((r) => setTimeout(r, 2_500))
      await route.continue()
    })
    await page.getByTestId('shop-add-product').click()
    const pending = page.locator('[data-nav-pending]')
    await expect(pending).toBeVisible({ timeout: 1_000 })
    await expect(pending.getByRole('status')).toHaveText('Loading')
    await page.waitForURL(/\/dashboard\/products\/new/, { timeout: 30_000 })
    await expect(pending).toHaveCount(0)
    await page.unroute(/\/dashboard\/products\/new/)
  })

  test('Vacation Mode on shows on Shop Home and the storefront, then off', async ({ page }) => {
    await page.goto(settingsUrl())
    const on = page.getByTestId('settings-vacation-on')
    await on.locator('textarea[name="vacation_note"]').fill('Back on January 5.')
    await on.getByRole('button', { name: 'Turn On Vacation Mode' }).click()
    await expect(page.getByTestId('settings-vacation-banner')).toBeVisible()

    await page.goto(`/dashboard/shop?listing=${listingId}`)
    await expect(page.getByTestId('shop-vacation-card')).toBeVisible()
    // Founder walk 2026-12-17: the storefront link leads the page, and the
    // vacation card links to the storefront to see what shoppers see.
    await expect(page.getByTestId('shop-vacation-see-shop')).toHaveAttribute('href', `/vendors/${SLUG}`)
    const viewShop = (await page.getByTestId('shop-view-storefront').boundingBox())!
    const vacationCard = (await page.getByTestId('shop-vacation-card').boundingBox())!
    expect(viewShop.y).toBeLessThan(vacationCard.y)

    await page.goto(`/vendors/${SLUG}`)
    // Founder pick 2026-12-18 (look C): the note as a card from the owner.
    const away = page.getByTestId('storefront-away')
    await expect(away).toHaveAttribute('role', 'status')
    await expect(away).toHaveAttribute('aria-label', 'This Shop Is Away Right Now')
    await expect(away).toContainText(`A Note From ${SHOP_NAME}`)
    await expect(away).toContainText('Back on January 5.')
    await expect(away).toContainText('Away Right Now')

    // The product page's away view uses the same card. Approve the mug for a
    // moment so its page exists, then put it back to draft for later tests.
    const { data: before } = await svc.from('marketplace_products').select('status, review_status, approved_at').eq('id', productId).single()
    const approved = { status: 'active', review_status: 'approved', approved_at: new Date().toISOString() }
    await svc.from('marketplace_products').update(approved).eq('id', productId)
    try {
      await page.goto(`/marketplace/products/${MUG_SLUG}`)
      await expect(page.getByTestId('product-unavailable')).toBeVisible()
      const note = page.getByTestId('product-away')
      await expect(note).toContainText(`A Note From ${SHOP_NAME}`)
      await expect(note).toContainText('Back on January 5.')
    } finally {
      await svc.from('marketplace_products').update(before!).eq('id', productId)
    }

    await page.goto(settingsUrl())
    await page.getByTestId('settings-vacation-off').getByRole('button', { name: 'Turn Off Vacation Mode' }).click()
    await expect(page.getByTestId('settings-vacation-banner')).toHaveCount(0)
    await expect(page.getByTestId('settings-vacation-on')).toBeVisible()

    const { data } = await svc.from('seller_accounts').select('vacation_mode, vacation_started_at').eq('listing_id', listingId).single()
    expect(data).toEqual({ vacation_mode: false, vacation_started_at: null })

    await page.goto(`/dashboard/shop?listing=${listingId}`)
    await expect(page.getByTestId('shop-vacation-card')).toHaveCount(0)
  })
})
