import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'

import { loginAsAdmin, loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Ticket 223 (+355): the product review queue, a shopper report and a Proof
 * Photo, end to end.
 *
 *   1. A signed-out shopper reports a live product.
 *   2. The admin approves a new seller's waiting product (it counts toward
 *      trusted) and asks for a Proof Photo on the reported one.
 *   3. The seller sends the photo from the Products page.
 *   4. The admin sees the private photo and approves it; the report closes.
 *   5. The Shop seller emails render on /admin/email-preview.
 *
 * Hermetic: it makes its own Growth page owned by the e2e owner and deletes it
 * after. Proof photo files and queue rows are removed by id. Run with
 * RESEND_API_KEY blank so the seller emails are logged, not sent.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const PAGE_NAME = `E2E Product Review ${RUN_ID}`
const WAITING = `E2E Waiting Candle ${RUN_ID}`
const LIVE = `E2E Live Candle ${RUN_ID}`
const LIVE_SLUG = `e2e-review-live-${RUN_ID}`

let svc: SupabaseClient
let listingId: string
let waitingId: string
let liveId: string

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
      name: PAGE_NAME,
      slug: `e2e-product-review-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
      category_id: (category as { id: string }).id,
      location_type: 'virtual',
      tagline: 'Fixture for the product review spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  await svc.from('seller_accounts').insert({ listing_id: listingId, charges_enabled: true, payouts_enabled: true })
  const { data: profile } = await svc
    .from('shipping_profiles')
    .insert({ listing_id: listingId, name: 'Standard' })
    .select('id')
    .single()
  const shipping_profile_id = (profile as { id: string }).id

  const { data: products, error: productError } = await svc
    .from('marketplace_products')
    .insert([
      {
        listing_id: listingId,
        name: WAITING,
        slug: `e2e-review-waiting-${RUN_ID}`,
        global_slug: `e2e-review-waiting-${RUN_ID}`,
        shipping_profile_id,
        status: 'active',
        review_status: 'pending',
      },
      {
        listing_id: listingId,
        name: LIVE,
        slug: LIVE_SLUG,
        global_slug: LIVE_SLUG,
        shipping_profile_id,
        status: 'active',
        review_status: 'approved',
        approved_at: new Date().toISOString(),
      },
    ])
    .select('id, name')
  expect(productError, `fixture product insert failed: ${productError?.message}`).toBeNull()
  const rows = products as { id: string; name: string }[]
  waitingId = rows.find((r) => r.name === WAITING)!.id
  liveId = rows.find((r) => r.name === LIVE)!.id

  await svc.from('product_variants').insert(
    rows.map((p) => ({ product_id: p.id, price_cents: 2500, stock_mode: 'tracked', quantity: 5 }))
  )
  const realPhoto = { real_confirmed_at: new Date().toISOString(), attest_version: '2026-12-10' }
  await svc.from('product_images').insert(
    rows.flatMap((p) => [
      { product_id: p.id, storage_path: `e2e/${p.id}/main.jpg`, kind: 'main', position: 0, ...realPhoto },
      { product_id: p.id, storage_path: `e2e/${p.id}/real.jpg`, kind: 'real', position: 1, ...realPhoto },
    ])
  )
  const { error: queueError } = await svc.from('moderation_queue').insert({
    entity_id: waitingId,
    entity_type: 'product',
    queue_type: 'product_review',
    status: 'pending',
    priority: 0,
    details: { reason: 'new_seller', resubmitted: false },
  })
  expect(queueError, `fixture queue insert failed: ${queueError?.message}`).toBeNull()
})

test.afterAll(async () => {
  if (!listingId) return
  const ids = [waitingId, liveId].filter(Boolean)
  const { data: proofs } = await svc.from('product_proof_requests').select('storage_path').in('product_id', ids)
  const paths = ((proofs ?? []) as { storage_path: string | null }[]).map((p) => p.storage_path).filter((p): p is string => !!p)
  if (paths.length > 0) await svc.storage.from('product-proofs').remove(paths)
  await svc.from('moderation_queue').delete().eq('entity_type', 'product').in('entity_id', ids)
  await svc.from('seller_status').delete().eq('listing_id', listingId)
  await svc.from('listings').delete().eq('id', listingId)
})

test.describe('product review', () => {
  test.describe.configure({ mode: 'serial' })

  test('a signed-out shopper reports a live product', async ({ page }) => {
    await page.goto(`/marketplace/products/${LIVE_SLUG}`)
    await page.getByRole('button', { name: 'Report This Listing' }).click()
    await page.getByLabel('Doesn’t Match the Item').check()
    await page.getByRole('button', { name: 'Send Report' }).click()
    await expect(page.locator('[data-listing-report="sent"]')).toBeVisible()

    const { data } = await svc
      .from('moderation_queue')
      .select('details, submitted_by')
      .eq('queue_type', 'listing_report')
      .eq('entity_id', liveId)
    expect(data).toHaveLength(1)
    expect(data![0]).toMatchObject({ submitted_by: null, details: { reason: 'doesnt_match', signed_in: false } })
  })

  test('the admin approves the waiting product and asks for a Proof Photo on the report', async ({ page }) => {
    test.setTimeout(90_000)
    await loginAsAdmin(page)
    await page.goto('/admin/marketplace/review')
    await expect(page.getByRole('heading', { name: 'Product Review' })).toBeVisible()

    const waiting = page.locator(`[data-product-id="${waitingId}"]`)
    await expect(waiting).toHaveAttribute('data-review-card', 'new_seller')
    // Piece 5: full-size photos pushed Approve a screen or more below the name.
    await expect(waiting.locator('[data-review-hint]')).toHaveText(
      'One of this seller’s first 3 products. Approve it to put it in the Shop.'
    )
    const thumbs = waiting.locator('[data-review-photo]')
    await expect(thumbs).toHaveCount(2)
    for (const box of await thumbs.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(box).toBeLessThanOrEqual(320)
    }
    await waiting.getByRole('button', { name: 'Approve', exact: true }).click()
    // The answered card leaves the queue; the result shows in the page flash.
    await expect(page.locator('[data-review-flash]')).toContainText('Approved')
    const { data: queueRow } = await svc
      .from('moderation_queue')
      .select('status')
      .eq('entity_id', waitingId)
      .eq('queue_type', 'product_review')
      .single()
    expect(queueRow).toEqual({ status: 'resolved' })
    await expect(waiting).toHaveCount(0, { timeout: 15_000 })
    const { data: approved } = await svc.from('marketplace_products').select('review_status').eq('id', waitingId).single()
    expect(approved).toEqual({ review_status: 'approved' })
    const { data: standing } = await svc.from('seller_status').select('approved_count, trust').eq('listing_id', listingId).single()
    expect(standing).toEqual({ approved_count: 1, trust: 'new' })

    const report = page.locator(`[data-product-id="${liveId}"]`)
    await expect(report).toHaveAttribute('data-review-card', 'listing_report')
    await report.getByRole('button', { name: 'Request Proof Photo' }).click()
    await report.getByLabel('Note to the Seller').fill('A shopper says the color is off.')
    await report.getByRole('button', { name: 'Send Request' }).click()
    await expect(page.locator('[data-review-flash]')).toContainText('Proof Photo')
    await expect(report).toHaveCount(0, { timeout: 15_000 })
    const { data: proof } = await svc.from('product_proof_requests').select('status').eq('product_id', liveId).single()
    expect(proof).toEqual({ status: 'requested' })
  })

  test('the seller sends the Proof Photo from the Products page', async ({ page }) => {
    test.setTimeout(90_000)
    await loginAsOwner(page)
    await page.goto('/dashboard/products')
    const card = page.locator('[data-proof-request]').filter({ hasText: LIVE })
    await expect(card).toHaveAttribute('data-proof-status', 'requested')
    const photo = await sharp({ create: { width: 900, height: 900, channels: 3, background: { r: 180, g: 140, b: 90 } } })
      .jpeg()
      .toBuffer()
    await card.getByLabel('Proof Photo').setInputFiles({ name: 'proof.jpg', mimeType: 'image/jpeg', buffer: photo })
    await card.getByRole('button', { name: 'Send Photo' }).click()
    await expect(card).toHaveAttribute('data-proof-status', 'uploaded')

    const { data: proof } = await svc.from('product_proof_requests').select('status, storage_path').eq('product_id', liveId).single()
    expect(proof).toMatchObject({ status: 'uploaded', storage_path: expect.any(String) })
    // Private: the public bucket URL style does not serve it.
    const { data: pub } = svc.storage.from('product-proofs').getPublicUrl((proof as { storage_path: string }).storage_path)
    expect((await fetch(pub.publicUrl)).ok).toBe(false)
  })

  test('the admin sees the photo, approves it, and the report closes', async ({ page }) => {
    test.setTimeout(90_000)
    await loginAsAdmin(page)
    await page.goto('/admin/marketplace/review')
    const card = page.locator(`[data-product-id="${liveId}"][data-review-card="proof_uploaded"]`)
    await expect(card.getByRole('img', { name: `Proof Photo of ${LIVE}` })).toBeVisible()
    await card.getByRole('button', { name: 'Approve Proof' }).click()
    await expect(page.locator('[data-review-flash]')).toContainText('Proof approved')
    await expect(card).toHaveCount(0, { timeout: 15_000 })

    const { data: proof } = await svc.from('product_proof_requests').select('status').eq('product_id', liveId).single()
    expect(proof).toEqual({ status: 'approved' })
    const { data: open } = await svc
      .from('moderation_queue')
      .select('id')
      .eq('entity_id', liveId)
      .in('status', ['pending', 'assigned'])
    expect(open).toEqual([])
  })

  test('the Shop seller emails render on Email Preview', async ({ page }) => {
    await loginAsAdmin(page)
    await page.goto('/admin/email-preview')
    await expect(page.getByRole('heading', { name: 'Shop Seller Emails' })).toBeVisible()
    // 13 at ticket 223; 226–228 and the sweep added the order, refund and
    // case emails. One <details> per preview in ShopSellerEmailPreviews.tsx.
    await expect(page.locator('[data-shop-email]')).toHaveCount(33)
  })
})
