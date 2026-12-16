import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Shop round 2, 2b: the seller's products list.
 *
 *   1. Tabs show counts, and Shop Home's ?tab=sold_out opens the Sold Out tab.
 *   2. Search narrows the list.
 *   3. Quick Edit sets the price and stock of a one-size product.
 *   4. Duplicate makes a draft copy and opens it in the editor.
 *   5. Bulk Archive, Restore and Set Stock.
 *
 * Hermetic, like e2e/product-editor.spec.ts: its own Growth page owned by the
 * e2e owner, deleted after. Products and variants cascade on the listing
 * delete. ?listing= keeps the view to this page.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

let svc: SupabaseClient
let listingId: string
const ids: Record<'mug' | 'apron' | 'bowl' | 'old', string> = { mug: '', apron: '', bowl: '', old: '' }

const listUrl = (extra = '') => `/dashboard/products?listing=${listingId}${extra}`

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
      name: `E2E Products List ${RUN_ID}`,
      slug: `e2e-products-list-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
      category_id: (category as { id: string } | null)?.id ?? null,
      location_type: 'virtual',
      tagline: 'Fixture for the products list spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  // An active physical product needs a shipping profile (mp_physical_ships).
  const { data: profile, error: profileError } = await svc
    .from('shipping_profiles')
    .insert({ listing_id: listingId, name: 'Standard', base_cents: 500, additional_item_cents: 100, processing_days_min: 1, processing_days_max: 3 })
    .select('id')
    .single()
  expect(profileError, `fixture shipping profile insert failed: ${profileError?.message}`).toBeNull()
  const shipping_profile_id = (profile as { id: string }).id

  const approved = { status: 'active', review_status: 'approved', approved_at: new Date().toISOString() }
  const rows = [
    { key: 'mug', name: `Speckled Mug ${RUN_ID}`, extra: approved, quantity: 6 },
    { key: 'apron', name: `Linen Apron ${RUN_ID}`, extra: { status: 'draft' }, quantity: 3 },
    { key: 'bowl', name: `Clay Bowl ${RUN_ID}`, extra: approved, quantity: 0 },
    { key: 'old', name: `Old Candle ${RUN_ID}`, extra: { status: 'archived' }, quantity: 2 },
  ] as const
  for (const r of rows) {
    const slug = `e2e-pl-${r.key}-${RUN_ID}`
    const { data, error } = await svc
      .from('marketplace_products')
      .insert({ listing_id: listingId, name: r.name, slug, global_slug: slug, price_cents: 2500, shipping_profile_id, ...r.extra })
      .select('id')
      .single()
    expect(error, `fixture product insert failed: ${error?.message}`).toBeNull()
    ids[r.key] = (data as { id: string }).id
    const { error: variantError } = await svc
      .from('product_variants')
      .insert({ product_id: ids[r.key], price_cents: 2500, stock_mode: 'tracked', quantity: r.quantity })
    expect(variantError, `fixture variant insert failed: ${variantError?.message}`).toBeNull()
  }
})

test.afterAll(async () => {
  if (listingId) await svc.from('listings').delete().eq('id', listingId)
})

const row = (page: import('@playwright/test').Page, id: string) => page.locator(`[data-product-id="${id}"]`)
const count = (page: import('@playwright/test').Page, tab: string) =>
  page.getByTestId(`products-tab-${tab}`).locator('[data-count]')

test.describe('products list', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
  })

  test('tabs count, the Sold Out link from Shop Home opens its tab, and search narrows', async ({ page }) => {
    await page.goto(listUrl())
    await expect(page.getByTestId('products-page')).toBeVisible()
    await expect(count(page, 'all')).toHaveText('3')
    await expect(count(page, 'drafts')).toHaveText('1')
    await expect(count(page, 'sold_out')).toHaveText('1')
    await expect(count(page, 'archived')).toHaveText('1')
    await expect(page.getByTestId('product-row')).toHaveCount(3)
    await expect(row(page, ids.old)).toHaveCount(0)

    await page.goto(listUrl('&tab=sold_out'))
    await expect(page.getByTestId('products-tab-sold_out')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('product-row')).toHaveCount(1)
    await expect(row(page, ids.bowl).locator('[data-stock-flag="sold_out"]')).toBeVisible()

    await page.goto(listUrl())
    await page.getByTestId('products-search').fill('linen apron')
    await page.getByTestId('products-search').press('Enter')
    await expect(page).toHaveURL(/q=linen/)
    await expect(page.getByTestId('product-row')).toHaveCount(1)
    await expect(row(page, ids.apron)).toBeVisible()
  })

  test('Quick Edit sets the price and stock of a one-size product', async ({ page }) => {
    await page.goto(listUrl())
    const mug = row(page, ids.mug)
    await expect(mug.getByTestId('product-stock')).toHaveText('6 in Stock')
    await page.setViewportSize({ width: 1280, height: 900 })
    await mug.getByTestId('quick-edit-open').click()
    const form = mug.getByTestId('quick-edit')
    await form.locator('input[name="price"]').fill('18.00')
    await form.locator('input[name="quantity"]').fill('7')
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(mug.getByTestId('product-price')).toHaveText('$18.00')
    await expect(mug.getByTestId('product-stock')).toHaveText('7 in Stock')

    const { data } = await svc.from('product_variants').select('price_cents, quantity').eq('product_id', ids.mug).single()
    expect(data).toEqual({ price_cents: 1800, quantity: 7 })
  })

  test('Duplicate makes a draft copy and opens it', async ({ page }) => {
    await page.goto(listUrl())
    await row(page, ids.mug).getByTestId('product-more').click()
    await row(page, ids.mug).getByTestId('product-duplicate').click()
    await expect(page).toHaveURL(/\/dashboard\/products\/[0-9a-f-]+\/edit\?copied=1/)
    await expect(page.getByTestId('product-copied')).toBeVisible()

    const { data } = await svc
      .from('marketplace_products')
      .select('id, name, status, product_variants(price_cents, quantity)')
      .eq('listing_id', listingId)
      .eq('name', `Speckled Mug ${RUN_ID} Copy`)
      .single()
    expect(data).toMatchObject({ status: 'draft', product_variants: [{ price_cents: 1800, quantity: 7 }] })
  })

  test('bulk Set Stock, Archive and Restore', async ({ page }) => {
    await page.goto(listUrl('&tab=sold_out'))
    await row(page, ids.bowl).getByRole('checkbox').check()
    await page.getByTestId('bulk-stock').fill('5')
    await page.getByRole('button', { name: 'Set Stock' }).click()
    await expect(page.getByTestId('products-notice')).toContainText('Stock Set to 5 on 1 Product')
    await expect(count(page, 'sold_out')).toHaveText('0')

    await page.goto(listUrl())
    await row(page, ids.apron).getByRole('checkbox').check()
    await row(page, ids.bowl).getByRole('checkbox').check()
    await expect(page.getByTestId('products-bulk-bar')).toContainText('2 Selected')
    await page.getByTestId('products-bulk-bar').getByRole('button', { name: 'Archive' }).click()
    await expect(page.getByTestId('products-notice')).toContainText('2 Products Archived')
    await expect(count(page, 'archived')).toHaveText('3')

    await page.goto(listUrl('&tab=archived'))
    await row(page, ids.old).getByRole('checkbox').check()
    await page.getByTestId('products-bulk-bar').getByRole('button', { name: 'Restore' }).click()
    await expect(page.getByTestId('products-notice')).toContainText('1 Product Restored as Drafts')
    const { data } = await svc.from('marketplace_products').select('status').eq('id', ids.old).single()
    expect(data).toEqual({ status: 'draft' })
  })
})
