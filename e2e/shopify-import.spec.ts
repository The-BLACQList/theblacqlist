import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Ticket 360 (Shop round 2, 2f): Bring Your Shopify Products, by CSV.
 *
 *   1. The Products page offers the import to a shop with few products.
 *   2. A Shopify CSV fills the checklist: a product already in the shop is
 *      locked, a store draft starts unticked.
 *   3. Import brings the ticked products in as drafts, with the stock the
 *      file had, and the editor says it came from Shopify.
 *   4. Auto-fill (2026-12-18): a product with no Type gets its Department and
 *      Type from its title, shown in the checklist and saved on the draft.
 *   5. Photos the import marked as the likely Main and Real show as one card
 *      in the editor; ticking and moving them fills Main and Real.
 *
 * The CSV has no photo addresses, so nothing is fetched from Shopify. The
 * store link path is covered by tests/shopify-import.test.ts. Hermetic: its
 * own Growth page, deleted after; products cascade on the listing delete.
 * Set IMPORT_SHOTS=<dir> locally to save screenshots.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const SHOTS = process.env.IMPORT_SHOTS

const CSV = [
  'Handle,Title,Body (HTML),Vendor,Type,Tags,Published,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Option3 Name,Option3 Value,Variant SKU,Variant Inventory Qty,Variant Price,Variant Compare At Price,Variant Requires Shipping,Image Src,Image Position,Image Alt Text,Status',
  'shea-butter,Whipped Shea Butter,"<p>Rich, whipped shea.</p><ul><li>4 oz or 8 oz</li><li>Unscented</li></ul>",Glow Co,Skin & Body,"skin, shea",TRUE,Size,4 oz,,,,,SB-4,12,18.00,,TRUE,,,,active',
  'shea-butter,,,,,,,,8 oz,,,,,SB-8,0,28.00,,TRUE,,,,',
  'wall-print,Wall Print,<p>Art print.</p>,Glow Co,Decor & Art,,TRUE,Title,Default Title,,,,,WP-1,,25,,TRUE,,,,draft',
  'recipe-ebook,Recipe Ebook,<p>Download.</p>,Glow Co,,,TRUE,Title,Default Title,,,,,,,9.99,,FALSE,,,,active',
  'kept-candle,Kept Candle,<p>Already here.</p>,Glow Co,,,TRUE,Title,Default Title,,,,,,5,30,,TRUE,,,,active',
  'soy-candle,Lavender Soy Candle,<p>Hand poured.</p>,Glow Co,,,TRUE,Title,Default Title,,,,,LC-1,4,22,,TRUE,,,,active',
].join('\n')

let svc: SupabaseClient
let listingId: string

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
      name: `E2E Shopify Import ${RUN_ID}`,
      slug: `e2e-shopify-import-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
      category_id: (category as { id: string } | null)?.id ?? null,
      location_type: 'virtual',
      tagline: 'Fixture for the Shopify import spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  const { data: profile, error: profileError } = await svc
    .from('shipping_profiles')
    .insert({ listing_id: listingId, name: 'Standard', base_cents: 500, additional_item_cents: 100, processing_days_min: 1, processing_days_max: 3 })
    .select('id')
    .single()
  expect(profileError, `fixture shipping profile insert failed: ${profileError?.message}`).toBeNull()

  // Brought in before and live: the checklist locks it.
  const slug = `e2e-si-kept-${RUN_ID}`
  const { data: kept, error: keptError } = await svc
    .from('marketplace_products')
    .insert({
      listing_id: listingId,
      name: `Kept Candle ${RUN_ID}`,
      slug,
      global_slug: slug,
      price_cents: 3000,
      shipping_profile_id: (profile as { id: string }).id,
      status: 'active',
      review_status: 'approved',
      approved_at: new Date().toISOString(),
      source: 'shopify',
      external_id: 'kept-candle',
      external_handle: 'kept-candle',
    })
    .select('id')
    .single()
  expect(keptError, `fixture product insert failed: ${keptError?.message}`).toBeNull()
  const { error: variantError } = await svc
    .from('product_variants')
    .insert({ product_id: (kept as { id: string }).id, price_cents: 3000, stock_mode: 'tracked', quantity: 5 })
  expect(variantError, `fixture variant insert failed: ${variantError?.message}`).toBeNull()
})

test.afterAll(async () => {
  if (listingId) await svc.from('listings').delete().eq('id', listingId)
})

const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (!SHOTS) return
  for (const [w, h, tag] of [
    [1280, 900, 'desktop'],
    [390, 844, 'phone'],
  ] as const) {
    await page.setViewportSize({ width: w, height: h })
    await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1280, height: 900 })
}

test.describe('Shopify import', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
  })

  test('a CSV fills the checklist and the ticked products land as drafts', async ({ page }) => {
    await page.goto(`/dashboard/products?listing=${listingId}`)
    await expect(page.getByTestId('products-import-card')).toBeVisible()
    await shot(page, 'products')
    await page.getByTestId('products-import-card').click()
    await expect(page).toHaveURL(new RegExp(`/dashboard/products/import\\?listing=${listingId}`))
    await expect(page.getByTestId('import-link-card')).toBeVisible()
    await shot(page, 'start')

    await page.getByTestId('import-csv').setInputFiles({ name: 'products_export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
    await expect(page.getByTestId('import-checklist')).toBeVisible()
    await expect(page.getByTestId('import-count')).toContainText('5 Products Found')

    const box = (handle: string) => page.locator(`[data-import-row="${handle}"]`).getByRole('checkbox')
    await expect(box('kept-candle')).toBeDisabled()
    await expect(page.locator('[data-import-row="kept-candle"]')).toContainText('Already in Your Shop')
    await expect(box('wall-print')).not.toBeChecked()
    await expect(page.locator('[data-import-row="wall-print"]')).toContainText('Hidden in Shopify')
    await expect(box('shea-butter')).toBeChecked()
    await expect(box('recipe-ebook')).toBeChecked()
    await expect(page.getByTestId('import-run')).toHaveText('Import 3 Products')
    // No Type in the file: the title places it.
    await expect(page.locator('[data-import-row="soy-candle"] [data-import-department]')).toHaveAttribute(
      'data-import-department',
      'Candles & Home Fragrance'
    )
    await expect(page.getByTestId('import-filled')).toContainText('We Filled Department and Type')
    await shot(page, 'checklist')

    await page.getByTestId('import-run').click()
    await expect(page.getByTestId('import-results')).toHaveAttribute('data-phase', 'done', { timeout: 60_000 })
    await expect(page.locator('[data-import-status="created"]')).toHaveCount(3)
    await expect(page.getByTestId('import-results')).toContainText('3 Drafts Ready')
    await shot(page, 'results')

    const { data: rows } = await svc
      .from('marketplace_products')
      .select('id, name, status, product_kind, source, external_id, description, department, product_type, product_variants(option1_value, quantity, price_cents, stock_mode)')
      .eq('listing_id', listingId)
      .eq('source', 'shopify')
      .neq('external_id', 'kept-candle')
    const byHandle = Object.fromEntries((rows ?? []).map((r) => [r.external_id as string, r]))
    expect(Object.keys(byHandle).sort()).toEqual(['recipe-ebook', 'shea-butter', 'soy-candle'])
    const shea = byHandle['shea-butter']!
    expect(shea.status).toBe('draft')
    expect(shea.description).toContain('• 4 oz or 8 oz')
    const variants = (shea.product_variants as { option1_value: string; quantity: number; price_cents: number }[]).sort((a, b) =>
      a.option1_value.localeCompare(b.option1_value)
    )
    expect(variants.map((v) => [v.option1_value, v.quantity, v.price_cents])).toEqual([
      ['4 oz', 12, 1800],
      ['8 oz', 0, 2800],
    ])
    expect(byHandle['recipe-ebook']!.product_kind).toBe('digital')
    expect([shea.department, shea.product_type]).toEqual(['beauty_hair', 'Skin & Body'])
    expect([byHandle['soy-candle']!.department, byHandle['soy-candle']!.product_type]).toEqual(['home_kitchen', 'Candles & Home Fragrance'])

    await page.locator('[data-import-status="created"]', { hasText: 'Whipped Shea Butter' }).getByRole('link', { name: 'Finish Draft' }).click()
    await expect(page).toHaveURL(new RegExp(`/dashboard/products/${shea.id}/edit`))
    await expect(page.getByTestId('product-imported')).toContainText('Imported From Shopify')
    await shot(page, 'editor')
  })

  test('the same CSV again finds the drafts and updates them in place', async ({ page }) => {
    await page.goto(`/dashboard/products/import?listing=${listingId}`)
    // A direct load can hand over the file before the page is hydrated, so
    // the pick is lost; pick again until the checklist shows.
    await expect(async () => {
      await page.getByTestId('import-csv').setInputFiles({ name: 'products_export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
      await expect(page.getByTestId('import-checklist')).toBeVisible({ timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
    await expect(page.locator('[data-import-row="shea-butter"]')).toContainText('Draft in Your Shop')
    await page.getByTestId('import-run').click()
    await expect(page.getByTestId('import-results')).toHaveAttribute('data-phase', 'done', { timeout: 60_000 })
    await expect(page.locator('[data-import-status="updated"]')).toHaveCount(3)

    const { count } = await svc
      .from('marketplace_products')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listingId)
    expect(count).toBe(4)
  })

  test('the photos the import suggested move to Main and Real with the tick', async ({ page }) => {
    const { data: shea } = await svc
      .from('marketplace_products')
      .select('id')
      .eq('listing_id', listingId)
      .eq('external_id', 'shea-butter')
      .single()
    const productId = (shea as { id: string }).id
    // As the import stores them: Styled, no tick, two marked.
    const { error: imageError } = await svc.from('product_images').insert([
      { product_id: productId, storage_path: `e2e/${productId}/front.jpg`, kind: 'styled', position: 0, suggested_slot: 'main', alt: 'Jar, front' },
      { product_id: productId, storage_path: `e2e/${productId}/side.jpg`, kind: 'styled', position: 1, suggested_slot: 'real', alt: 'Jar, side' },
      { product_id: productId, storage_path: `e2e/${productId}/room.jpg`, kind: 'styled', position: 2, alt: 'Lifestyle' },
    ])
    expect(imageError, `fixture image insert failed: ${imageError?.message}`).toBeNull()

    await page.goto(`/dashboard/products/${productId}/edit`)
    const card = page.getByTestId('photo-suggestion')
    await expect(card).toBeVisible()
    await expect(card.locator('[data-suggested-slot]')).toHaveCount(2)
    await expect(card.getByRole('button', { name: 'Move to Main and Real' })).toBeDisabled()
    await shot(page, 'suggestion')
    for (const box of await card.getByRole('checkbox').all()) await box.check()
    await card.getByRole('button', { name: 'Move to Main and Real' }).click()

    await expect(card).toHaveCount(0, { timeout: 30_000 })
    await expect(page.locator('li[data-photo-kind="main"]')).toHaveCount(1)
    await expect(page.locator('li[data-photo-kind="real"]')).toHaveCount(1)
    await expect(page.getByLabel('Still Needed').getByText('Add a real Main photo.')).toHaveCount(0)

    const { data: rows } = await svc
      .from('product_images')
      .select('alt, kind, suggested_slot, real_confirmed_at')
      .eq('product_id', productId)
      .order('position')
    expect(rows?.map((r) => [r.alt, r.kind, r.suggested_slot, r.real_confirmed_at !== null])).toEqual([
      ['Jar, front', 'main', null, true],
      ['Jar, side', 'real', null, true],
      ['Lifestyle', 'styled', null, false],
    ])
  })
})
