import { test, expect, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Ticket 222 (amended by 355): the product editor.
 *
 *   1. A seller types a name and the draft saves on its own (redesign B), then
 *      makes 2 sizes, adds a clean Main and a clean Real photo with the tick,
 *      sends it from the checklist rail, and the product shows In Review.
 *   2. An AI-edited photo in a Real slot asks to move to Styled. Yes lands it
 *      as Styled. No keeps it Real but held, hidden until a person looks at it.
 *   3. On a phone, the sizes table scrolls inside its box instead of widening
 *      the page, and Report a problem sits above the review bar.
 *
 * Founder walk 2026-12-17: the option fields open below Add Sizes or Colours,
 * a comma or Enter in Choices makes the rows, and the draft's quiet URL change
 * keeps the editor in place, with no seller Loading screen.
 * Founder walk 2026-12-18: the item comes first. Its price field stays on top
 * with no lone Default row, and the size rows take its place above the form.
 *
 * Hermetic, like e2e/vendor-storefront.spec.ts: it makes its own Growth page
 * owned by the e2e owner and deletes it after. Products, variants, images,
 * shipping profiles cascade on the listing delete. The stored photo files and
 * any review queue rows are removed by id.
 *
 * playwright.config.ts turns FEATURE_CART and FEATURE_MARKETPLACE_OPEN on.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const PAGE_NAME = `E2E Product Editor ${RUN_ID}`

let svc: SupabaseClient
let listingId: string
const productIds: string[] = []

/** A plain 1200px photo, past the 600px gallery floor, with no AI marks. */
async function cleanJpeg(hue: number): Promise<Buffer> {
  return sharp({
    create: { width: 1200, height: 1200, channels: 3, background: { r: hue, g: 120, b: 200 - (hue % 100) } },
  })
    .composite([
      {
        input: await sharp({
          create: { width: 400, height: 400, channels: 3, background: { r: 30, g: 30, b: 30 } },
        })
          .png()
          .toBuffer(),
        top: 400,
        left: 400,
      },
    ])
    .jpeg({ quality: 85 })
    .toBuffer()
}

/** The same kind of photo, tagged as edited with an AI tool in its XMP. */
async function editedJpeg(): Promise<Buffer> {
  const xmp =
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Adobe Firefly"></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
  return sharp(await cleanJpeg(90))
    .withXmp(xmp)
    .jpeg({ quality: 85 })
    .toBuffer()
}

async function uploadPhoto(page: Page, name: string, buffer: Buffer, opts: { tick: boolean }) {
  const box = page.locator('[data-photo-upload]')
  if (opts.tick) await box.getByRole('checkbox').check()
  await box.getByLabel('Choose a Photo').setInputFiles({ name, mimeType: 'image/jpeg', buffer })
}

test.beforeAll(async () => {
  svc = serviceClient()

  const { data: owned, error: ownedError } = await svc
    .from('listings')
    .select('owner_user_id, category_id')
    .eq('id', FIXTURE_OWNED_ID)
    .single()
  expect(ownedError, 'global-setup must provision the owned fixture listing').toBeNull()
  const { owner_user_id: ownerId } = owned as { owner_user_id: string; category_id: string | null }

  const { data: category, error: catError } = await svc
    .from('categories')
    .select('id')
    .not('parent_id', 'is', null)
    .eq('is_active', true)
    .order('slug')
    .limit(1)
    .single()
  expect(catError, 'a category must exist to hang a fixture listing off').toBeNull()

  // Storefronts are Growth and up, so the editor offers this page.
  const { data: listing, error: listingError } = await svc
    .from('listings')
    .insert({
      name: PAGE_NAME,
      slug: `e2e-product-editor-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: ownerId,
      category_id: (category as { id: string }).id,
      location_type: 'virtual',
      tagline: 'Fixture for the product editor spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id
})

test.afterAll(async () => {
  if (!listingId) return
  const { data: products } = await svc.from('marketplace_products').select('id').eq('listing_id', listingId)
  const ids = [...new Set([...productIds, ...((products ?? []) as { id: string }[]).map((p) => p.id)])]
  if (ids.length > 0) {
    const { data: images } = await svc.from('product_images').select('storage_path').in('product_id', ids)
    const paths = ((images ?? []) as { storage_path: string | null }[])
      .map((i) => i.storage_path)
      .filter((p): p is string => !!p)
    if (paths.length > 0) await svc.storage.from('listing-media').remove(paths)
    await svc.from('moderation_queue').delete().eq('entity_type', 'product').in('entity_id', ids)
  }
  await svc.from('listings').delete().eq('id', listingId)
})

test.describe('product editor', () => {
  test.describe.configure({ mode: 'serial' })

  test('a seller makes a 2-size product, adds real photos and sends it to review', async ({ page }) => {
    test.setTimeout(120_000)
    await loginAsOwner(page)
    await page.goto('/dashboard/products/new')
    expect(page.url(), 'the cart flag must be on for the editor').toContain('/dashboard/products/new')

    await page.getByRole('combobox', { name: /^(Page|Sold By)$/ }).selectOption(listingId)
    await page.getByLabel('A Physical Product').check()
    // Redesign B: a name saves the draft on its own, and photos open in place.
    await expect(page.locator('[data-photos-waiting]')).toBeVisible()
    // The seller Loading screen (app/dashboard/loading.tsx) must not flash on
    // the draft's ?draft= replace, or the editor would remount.
    await page.evaluate(() => {
      const w = window as unknown as { __sawLoading?: boolean }
      w.__sawLoading = false
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="dashboard-loading"]')) w.__sawLoading = true
      }).observe(document.body, { childList: true, subtree: true })
    })
    await page.getByLabel('Product Name').fill(`E2E Candle ${RUN_ID}`)
    await page.getByLabel('Product Name').press('Tab')
    await page.waitForURL(/\/dashboard\/products\/new\?draft=[0-9a-f-]{36}/, { timeout: 30_000 })
    const productId = page.url().match(/draft=([0-9a-f-]{36})/)![1]!
    productIds.push(productId)
    await expect(page.locator('[data-product-stage]')).toHaveText('Draft')
    await expect(page.locator('[data-save-status]')).toContainText('Saved Just Now')
    await expect(page.locator('[data-photo-upload]')).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { __sawLoading?: boolean }).__sawLoading)).toBe(false)

    await page.getByLabel('Description').fill('Hand poured soy candle in a glass jar.')
    // Shop round 2: fresh food can't be picked.
    await expect(page.locator('#department option[value="produce_meat_seafood"]')).toHaveCount(0)
    await page.locator('#department').selectOption('home_kitchen')
    await page.locator('#product_type').selectOption('Candles & Home Fragrance')

    await page.locator('#variant-0-price').fill('18.00')
    const addOption = page.getByRole('button', { name: 'Add Sizes or Colours' })
    await addOption.click()
    // The new fields open below the button and take focus. The item's own price
    // stays put above them until real choices exist.
    await expect(page.locator('#option-name-0')).toBeFocused()
    await expect(page.locator('#variant-0-price')).toHaveValue('18.00')
    await expect(page.getByRole('cell', { name: 'Default', exact: true })).toHaveCount(0)
    expect((await page.locator('#variant-0-price').boundingBox())!.y).toBeLessThan(
      (await page.locator('#option-name-0').boundingBox())!.y
    )
    const buttonBox = (await page.getByRole('button', { name: 'Add an Option' }).boundingBox())!
    const nameBox = (await page.locator('#option-name-0').boundingBox())!
    expect(nameBox.y).toBeGreaterThan(buttonBox.y)
    await page.locator('#option-name-0').fill('Size')
    // A comma makes the row for each finished choice; Enter makes the rest.
    await page.locator('#option-values-0').pressSequentially('S, ')
    await expect(page.getByLabel('Price for S', { exact: true })).toBeVisible()
    await page.locator('#option-values-0').pressSequentially('L')
    await page.locator('#option-values-0').press('Enter')
    await expect(page.locator('#option-values-0')).toBeFocused()
    await expect(page.getByLabel('Price for L', { exact: true })).toBeVisible()
    // The rows take the price field's place, above the option form, and carry
    // the price already typed.
    await expect(page.getByLabel('Price for S', { exact: true })).toHaveValue('18.00')
    expect((await page.getByLabel('Price for L', { exact: true }).boundingBox())!.y).toBeLessThan(
      (await page.locator('#option-name-0').boundingBox())!.y
    )
    for (const size of ['S', 'L']) {
      await page.getByLabel(`Price for ${size}`, { exact: true }).fill(size === 'S' ? '18.00' : '28.00')
      await page.getByLabel(`Quantity for ${size}`, { exact: true }).fill('5')
    }
    await expect(page.locator('[data-check="price"]')).toHaveAttribute('data-check-done', 'true')

    // A new page has no shipping profile, so the editor opens the inline form.
    await expect(page.locator('#shipping_profile_id')).toHaveValue('new')
    await page.locator('#new_profile_name').fill('Standard Shipping')
    await page.locator('#new_profile_base').fill('6.00')
    await expect(page.locator('[data-check="shipping"]')).toHaveAttribute('data-check-done', 'true')

    // Main first, then 1 more Real photo, each with the tick.
    await uploadPhoto(page, 'main.jpg', await cleanJpeg(200), { tick: true })
    await page.getByRole('button', { name: 'Upload Photo' }).click()
    await expect(page.locator('li[data-photo-kind="main"]')).toHaveCount(1, { timeout: 30_000 })

    await expect(page.locator('#photo-slot')).toHaveValue('real')
    await uploadPhoto(page, 'real.jpg', await cleanJpeg(40), { tick: true })
    await page.getByRole('button', { name: 'Upload Photo' }).click()
    await expect(page.locator('li[data-photo-kind="real"]')).toHaveCount(1, { timeout: 30_000 })
    await expect(page.locator('li[data-photo-status="held"]')).toHaveCount(0)
    await expect(page.getByLabel('Still Needed')).toHaveCount(0)
    await expect(page.locator('[data-left]')).toHaveAttribute('data-left', '0')

    await page.getByRole('button', { name: 'Send for Review' }).click()
    await expect(page.locator('[data-product-stage]')).toHaveText('In Review', { timeout: 30_000 })

    // The variant rows were written from the 2 sizes.
    const { data: variants } = await svc
      .from('product_variants')
      .select('option1_name, option1_value, price_cents')
      .eq('product_id', productId)
      .order('position')
    expect(variants).toEqual([
      { option1_name: 'Size', option1_value: 'S', price_cents: 1800 },
      { option1_name: 'Size', option1_value: 'L', price_cents: 2800 },
    ])

    // The seller sent it; a person approves it. Nothing the form sent set approval.
    const { data: row } = await svc
      .from('marketplace_products')
      .select('status, review_status, approved_at')
      .eq('id', productId)
      .single()
    expect(row).toMatchObject({ status: 'active', approved_at: null })
    expect((row as { review_status: string }).review_status).not.toBe('approved')
  })

  test('an AI-edited photo in a Real slot: Yes moves it to Styled, No holds it', async ({ page }) => {
    test.setTimeout(120_000)
    const { data: product, error } = await svc
      .from('marketplace_products')
      .insert({
        listing_id: listingId,
        name: `E2E Edited Photo ${RUN_ID}`,
        slug: `e2e-edited-photo-${RUN_ID}`,
        global_slug: `e2e-edited-photo-${RUN_ID}`,
        product_kind: 'physical',
        department: 'home_kitchen',
        product_type: 'Decor & Art',
        status: 'draft',
      })
      .select('id')
      .single()
    expect(error, `fixture product insert failed: ${error?.message}`).toBeNull()
    const productId = (product as { id: string }).id
    productIds.push(productId)
    const { error: variantError } = await svc
      .from('product_variants')
      .insert({ product_id: productId, price_cents: 3000, stock_mode: 'tracked', quantity: 3 })
    expect(variantError, `fixture variant insert failed: ${variantError?.message}`).toBeNull()

    await loginAsOwner(page)
    await page.goto(`/dashboard/products/${productId}/edit`)
    await expect(page.locator('#photo-slot')).toHaveValue('main')

    // Yes: it lands as a Styled image, and Main stays open for a real photo.
    await uploadPhoto(page, 'edited-yes.jpg', await editedJpeg(), { tick: false })
    const ask = page.getByRole('alertdialog')
    await expect(ask).toContainText('This Looks AI-Edited. Move It to Styled Images?')
    await ask.getByRole('button', { name: 'Yes, Move to Styled' }).click()
    await expect(page.locator('li[data-photo-kind="styled"]')).toHaveCount(1, { timeout: 30_000 })
    await expect(page.locator('li[data-photo-kind="styled"]')).toHaveAttribute('data-photo-status', 'ok')

    // No: it stays in the Real slot it was meant for, held for a person.
    await expect(page.locator('#photo-slot')).toHaveValue('main')
    await uploadPhoto(page, 'edited-no.jpg', await editedJpeg(), { tick: true })
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await page.getByRole('alertdialog').getByRole('button', { name: 'No, It Is a Real Photo' }).click()
    const held = page.locator('li[data-photo-kind="main"]')
    await expect(held).toHaveCount(1, { timeout: 30_000 })
    await expect(held).toHaveAttribute('data-photo-status', 'held')
    await expect(held.getByText('Hidden Until a Person Looks at It')).toBeVisible()

    // A held photo doesn't count toward the photos the product needs.
    await expect(page.getByLabel('Still Needed')).toContainText('Add a real Main photo.')

    const { data: rows } = await svc
      .from('product_images')
      .select('kind, review_status')
      .eq('product_id', productId)
      .order('kind')
    expect(rows).toEqual([
      { kind: 'main', review_status: 'held' },
      { kind: 'styled', review_status: 'ok' },
    ])
  })

  test('on a phone the sizes table fits and Report a problem clears the review bar', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 390, height: 664 })
    await loginAsOwner(page)
    await page.goto('/dashboard/products/new')
    await page.getByRole('combobox', { name: /^(Page|Sold By)$/ }).selectOption(listingId)
    await page.getByLabel('A Physical Product').check()
    await page.getByLabel('Product Name').fill(`E2E Phone Mug ${RUN_ID}`)
    await page.getByLabel('Product Name').press('Tab')
    await page.waitForURL(/\/dashboard\/products\/new\?draft=[0-9a-f-]{36}/, { timeout: 30_000 })
    productIds.push(page.url().match(/draft=([0-9a-f-]{36})/)![1]!)

    await page.getByRole('button', { name: 'Add Sizes or Colours' }).click()
    await page.locator('#option-name-0').fill('Size')
    await page.locator('#option-values-0').fill('S, L')
    await page.locator('#option-values-0').press('Enter')
    await expect(page.getByLabel('Price for L', { exact: true })).toBeVisible()

    // A fieldset won't shrink below its content by default: the table once
    // stretched the whole editor past the screen.
    const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: window.innerWidth }))
    expect(widths.page).toBeLessThanOrEqual(widths.screen)

    // The signed-in refresh (ticket 430) has no fixed review bar on a phone, and
    // the report link sits in the menu, so there is nothing to clear.
    if ((await page.locator('[data-review-bar]').count()) === 0) return

    // Signed in, so the pill shows (ReportProblemMount). The lift animates.
    const report = page.getByRole('button', { name: 'Report a problem' })
    await expect(report).toBeVisible()
    await expect
      .poll(async () => {
        const bar = await page.locator('[data-review-bar]').boundingBox()
        const pill = await report.boundingBox()
        return !!bar && !!pill && pill.y + pill.height <= bar.y
      })
      .toBe(true)
  })
})
