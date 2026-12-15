import { test, expect, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Ticket 225: the cart, end to end. Needs FEATURE_CART and
 * FEATURE_MARKETPLACE_OPEN on.
 *
 *   1. A signed-out shopper adds 2 candles; the header counts them and /cart
 *      prices them in the browser.
 *   2. They sign in to an account whose cart already holds 1 of the same
 *      candle and 3 soaps: the carts merge into one line of 2 candles (larger
 *      wins, no duplicate) and the browser copy is cleared.
 *   3. The candle sells out and the soap drops to 1 left: the next read drops
 *      the candle and lowers the soap, each with a notice.
 *   4. Removing the soap leaves "Your Cart Is Empty".
 *
 * Hermetic: its own Growth page with a seller account, a shipping profile and
 * two approved products, deleted after along with the shopper's cart. The
 * shopper is the e2e owner account.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const SHOP_NAME = `E2E Cart Shop ${RUN_ID}`
const CANDLE = `E2E Cart Candle ${RUN_ID}`
const SOAP = `E2E Cart Soap ${RUN_ID}`
const CANDLE_SLUG = `e2e-cart-candle-${RUN_ID}`
const LOCAL_CART_KEY = 'blacqlist.cart.v1'

let svc: SupabaseClient
let listingId: string
let shopperId: string
let candleVariant: string
let soapVariant: string

const visibleCart = (page: Page) => page.locator('[data-testid="cart-nav-link"]:visible').first()

test.beforeAll(async () => {
  svc = serviceClient()
  const { data: owned, error: ownedError } = await svc
    .from('listings')
    .select('owner_user_id')
    .eq('id', FIXTURE_OWNED_ID)
    .single()
  expect(ownedError, 'global-setup must provision the owned fixture listing').toBeNull()
  shopperId = (owned as { owner_user_id: string }).owner_user_id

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
      slug: `e2e-cart-shop-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: shopperId,
      category_id: (category as { id: string }).id,
      location_type: 'virtual',
      tagline: 'Fixture for the cart spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  await svc.from('seller_accounts').insert({ listing_id: listingId, charges_enabled: true, payouts_enabled: true })
  const { data: profile, error: profileError } = await svc
    .from('shipping_profiles')
    .insert({ listing_id: listingId, name: 'Standard', base_cents: 600, additional_item_cents: 150 })
    .select('id')
    .single()
  expect(profileError, `fixture shipping profile insert failed: ${profileError?.message}`).toBeNull()
  const shipping_profile_id = (profile as { id: string }).id

  const approved = { status: 'active', review_status: 'approved', approved_at: new Date().toISOString() }
  const { data: products, error: productError } = await svc
    .from('marketplace_products')
    .insert([
      { listing_id: listingId, name: CANDLE, slug: CANDLE_SLUG, global_slug: CANDLE_SLUG, shipping_profile_id, ...approved },
      {
        listing_id: listingId,
        name: SOAP,
        slug: `e2e-cart-soap-${RUN_ID}`,
        global_slug: `e2e-cart-soap-${RUN_ID}`,
        shipping_profile_id,
        ...approved,
      },
    ])
    .select('id, name')
  expect(productError, `fixture product insert failed: ${productError?.message}`).toBeNull()
  const rows = products as { id: string; name: string }[]
  const candleId = rows.find((r) => r.name === CANDLE)!.id
  const soapId = rows.find((r) => r.name === SOAP)!.id

  const { data: variants, error: variantError } = await svc
    .from('product_variants')
    .insert([
      { product_id: candleId, price_cents: 2500, stock_mode: 'tracked', quantity: 5 },
      { product_id: soapId, price_cents: 800, stock_mode: 'tracked', quantity: 3 },
    ])
    .select('id, product_id')
  expect(variantError, `fixture variant insert failed: ${variantError?.message}`).toBeNull()
  const vrows = variants as { id: string; product_id: string }[]
  candleVariant = vrows.find((v) => v.product_id === candleId)!.id
  soapVariant = vrows.find((v) => v.product_id === soapId)!.id

  const realPhoto = { real_confirmed_at: new Date().toISOString(), attest_version: '2026-12-10' }
  await svc.from('product_images').insert(
    rows.flatMap((p) => [
      { product_id: p.id, storage_path: `e2e/${p.id}/main.jpg`, kind: 'main', position: 0, ...realPhoto },
      { product_id: p.id, storage_path: `e2e/${p.id}/real.jpg`, kind: 'real', position: 1, ...realPhoto },
    ])
  )

  // The shopper's account cart before they sign in: 1 candle and 3 soaps.
  await svc.from('carts').delete().eq('profile_id', shopperId)
  const { data: cart, error: cartError } = await svc
    .from('carts')
    .insert({ profile_id: shopperId })
    .select('id')
    .single()
  expect(cartError, `fixture cart insert failed: ${cartError?.message}`).toBeNull()
  const { error: itemsError } = await svc.from('cart_items').insert([
    { cart_id: (cart as { id: string }).id, variant_id: candleVariant, quantity: 1 },
    { cart_id: (cart as { id: string }).id, variant_id: soapVariant, quantity: 3 },
  ])
  expect(itemsError, `fixture cart items insert failed: ${itemsError?.message}`).toBeNull()
})

test.afterAll(async () => {
  if (shopperId) await svc.from('carts').delete().eq('profile_id', shopperId)
  if (!listingId) return
  await svc.from('seller_status').delete().eq('listing_id', listingId)
  // Products, variants, images, profiles and the seller account cascade.
  await svc.from('listings').delete().eq('id', listingId)
})

async function cartRows() {
  const { data } = await svc
    .from('cart_items')
    .select('variant_id, quantity, carts!inner(profile_id)')
    .eq('carts.profile_id', shopperId)
  return ((data ?? []) as { variant_id: string; quantity: number }[])
    .map((r) => ({ variant_id: r.variant_id, quantity: r.quantity }))
    .sort((a, b) => a.quantity - b.quantity)
}

test.describe('cart', () => {
  test.describe.configure({ mode: 'serial' })

  test('signed out, add to cart, then sign in and the carts merge', async ({ page }) => {
    test.setTimeout(90_000)

    // 1. Signed out: add 2 candles.
    await page.goto(`/marketplace/products/${CANDLE_SLUG}`)
    // The 217 buy box (BuyBox.tsx, BUY_COPY) replaced the first cart box.
    const box = page.getByTestId('buy-box')
    await box.getByRole('button', { name: 'Increase Quantity' }).click()
    await box.getByRole('button', { name: 'Add to Cart' }).click()
    await expect(box.getByRole('status')).toContainText('Added to your cart.')
    await expect(visibleCart(page)).toHaveAttribute('aria-label', 'Cart, 2 items')

    const local = await page.evaluate((key) => window.localStorage.getItem(key), LOCAL_CART_KEY)
    expect(JSON.parse(local!)).toEqual({ lines: [{ variantId: candleVariant, quantity: 2, savedForLater: false }] })

    await page.goto('/cart')
    await expect(page.getByRole('heading', { name: 'Your Cart', exact: true })).toBeVisible()
    await expect(page.getByText(SHOP_NAME).first()).toBeVisible()
    await expect(page.getByText(CANDLE).first()).toBeVisible()
    await expect(page.getByText('Calculated at Checkout')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign In to Check Out' }).first()).toHaveAttribute(
      'href',
      '/sign-in?next=%2Fcart'
    )

    // 2. Sign in: the account already holds 1 candle and 3 soaps.
    await loginAsOwner(page)
    await expect(visibleCart(page)).toHaveAttribute('aria-label', 'Cart, 5 items')
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), LOCAL_CART_KEY))
      .toBeNull()
    expect(await cartRows()).toEqual([
      { variant_id: candleVariant, quantity: 2 },
      { variant_id: soapVariant, quantity: 3 },
    ])

    // 3. Check Out (226) stays locked until the Terms box is ticked. Not
    // clicked here: that would open a real Stripe test session.
    await page.goto('/cart')
    const checkOut = page.getByRole('button', { name: 'Check Out', exact: true })
    await expect(checkOut).toBeDisabled()
    await page.getByRole('checkbox', { name: /I agree to The BLACQList Terms of Service/ }).check()
    await expect(checkOut).toBeEnabled()
  })

  test('a sold-out item is dropped and a low one lowered, with notices', async ({ page }) => {
    test.setTimeout(90_000)
    await svc.from('product_variants').update({ quantity: 0 }).eq('id', candleVariant)
    await svc.from('product_variants').update({ quantity: 1 }).eq('id', soapVariant)

    await loginAsOwner(page)
    await page.goto('/cart')
    const notices = page.getByRole('status').filter({ hasText: 'removed' })
    await expect(notices).toContainText(`${CANDLE} sold out and was removed.`)
    await expect(notices).toContainText(`${SOAP} now has 1 left.`)
    expect(await cartRows()).toEqual([{ variant_id: soapVariant, quantity: 1 }])

    // 3. Remove the last line.
    await page.getByRole('button', { name: 'Remove' }).first().click()
    await expect(page.getByRole('heading', { name: 'Your Cart Is Empty' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Browse Shop' })).toHaveAttribute('href', '/marketplace')
    expect(await cartRows()).toEqual([])
    await expect(visibleCart(page)).toHaveAttribute('aria-label', 'Cart')
  })
})
