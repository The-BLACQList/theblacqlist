import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Checkpoints 1.7 + 4.4a — vendor storefront resolution.
 *
 * 1.7 (fixed): the listing select asked PostgREST for `cities(name, state_abbr)`,
 * a column that doesn't exist — `cities` joins out to `states.code`. The whole
 * select errored, `listing` came back null, and every storefront 404'd. The
 * vendor-fixture test keeps that regression covered: the city join is the code
 * path, and the `${name}, ${code}` assertion only passes if it resolved.
 *
 * 4.4a (this spec's red/green): the same select had NO entity_type filter, so
 * every published listing on the site resolved as a storefront. The rule the
 * page now enforces — a storefront is a listing that is vendor-typed OR
 * actually sells something (createProduct/createService attach marketplace rows
 * to any owned listing, and product pages link "Sold by" to
 * /vendors/<owner slug> regardless of type):
 *
 *   • vendor-typed, nothing listed yet → 200, empty-storefront state
 *   • non-vendor with an active product → 200 ("Sold by" links must not break)
 *   • non-vendor with nothing to sell   → 404  (RED on main, GREEN on the fix)
 *
 * Ticket 105 (20261028000000): products and services show to the public only on
 * Growth and Premium pages. The seller fixture is on Growth for that reason, and
 * a Starter seller's product is hidden, so its page is not a storefront (404).
 *
 * Ticket 186: the seller's own page shows the same product in its Shop
 * section, with Shop All pointing at the vendor page; the Starter seller's
 * page shows no Shop. playwright.config.ts turns FEATURE_MARKETPLACE_OPEN on.
 *
 * Ticket 221 (20261222000000): public pages show a product only while it can be
 * bought now, and only with FEATURE_CART on (playwright.config.ts turns it on).
 * So each fixture product is set up to sell: approved, a shipping profile, a
 * seller account with charges and payouts on, and a variant in stock. The
 * Starter product gets the same, so its page tier is the one thing hiding it.
 * A second Growth product has its only variant at 0 and must stay hidden.
 *
 * Hermetic by design, matching e2e/analytics-emission.spec.ts: creates and
 * deletes its own listings (the product row cascades on listing delete), so it
 * does not assume a particular database's contents.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const VENDOR_SLUG = `e2e-vendor-${RUN_ID}`
const VENDOR_NAME = `E2E Vendor Fixture ${RUN_ID}`
const SELLER_SLUG = `e2e-seller-${RUN_ID}`
const SELLER_NAME = `E2E Selling Business ${RUN_ID}`
const PLAIN_SLUG = `e2e-plain-${RUN_ID}`
const PLAIN_NAME = `E2E Plain Business ${RUN_ID}`
const STARTER_SELLER_SLUG = `e2e-starter-seller-${RUN_ID}`
const STARTER_SELLER_NAME = `E2E Starter Seller ${RUN_ID}`

let svc: SupabaseClient
const listingIds: string[] = []
let cityName: string
let stateCode: string

async function insertListing(
  fields: { name: string; slug: string; entity_type: string; tier?: string },
  categoryId: string,
  cityId: string
): Promise<string> {
  const { data, error } = await svc
    .from('listings')
    .insert({
      ...fields,
      category_id: categoryId,
      city_id: cityId,
      status: 'published',
      tagline: 'Fixture for the vendor storefront spec',
    })
    .select('id')
    .single()
  expect(error, `fixture listing insert failed: ${error?.message}`).toBeNull()
  const id = (data as { id: string }).id
  listingIds.push(id)
  return id
}

test.beforeAll(async () => {
  svc = serviceClient()

  const { data: category, error: catError } = await svc
    .from('categories')
    .select('id')
    // Ticket 315: a published listing must sit on a subcategory, never a group.
    .not('parent_id', 'is', null)
    .eq('is_active', true)
    .order('slug')
    .limit(1)
    .single()
  expect(catError, 'a category must exist to hang a fixture listing off').toBeNull()
  const categoryId = (category as { id: string }).id

  // The city is the 1.7 code path: PostgREST only rejects the select when it
  // has to resolve the embedded `cities(...)` column list. Pull the state code
  // too so the assertion can check the value actually reached the page, not
  // merely that the page loaded.
  const { data: city, error: cityError } = await svc
    .from('cities')
    .select('id, name, states(code)')
    .eq('is_active', true)
    .limit(1)
    .single()
  expect(cityError, 'an active city must exist to reproduce the join').toBeNull()

  // This client is untyped, so supabase-js widens an embedded to-one relation to
  // an array. Normalize both shapes rather than asserting one and being wrong on
  // a client-library bump.
  const cityRow = city as unknown as {
    id: string
    name: string
    states: { code: string } | { code: string }[] | null
  }
  cityName = cityRow.name
  stateCode = Array.isArray(cityRow.states)
    ? (cityRow.states[0]?.code ?? '')
    : (cityRow.states?.code ?? '')

  const [, sellerId, , starterSellerId] = await Promise.all([
    insertListing(
      { name: VENDOR_NAME, slug: VENDOR_SLUG, entity_type: 'vendor' },
      categoryId,
      cityRow.id
    ),
    insertListing(
      // Storefront items show to the public on Growth and Premium only.
      { name: SELLER_NAME, slug: SELLER_SLUG, entity_type: 'business', tier: 'growth' },
      categoryId,
      cityRow.id
    ),
    insertListing(
      { name: PLAIN_NAME, slug: PLAIN_SLUG, entity_type: 'business' },
      categoryId,
      cityRow.id
    ),
    insertListing(
      {
        name: STARTER_SELLER_NAME,
        slug: STARTER_SELLER_SLUG,
        entity_type: 'business',
        tier: 'starter',
      },
      categoryId,
      cityRow.id
    ),
  ])

  // The seller's product is what makes it a storefront despite not being
  // vendor-typed. It must be purchasable (ticket 221): active and approved,
  // shipped from a profile on its own page, a seller account with charges and
  // payouts on, and a variant in stock. The service role writes the review
  // fields; the review guard only stops sellers.
  const sellers = [sellerId, starterSellerId]
  const { error: accountError } = await svc.from('seller_accounts').insert(
    sellers.map((id) => ({ listing_id: id, charges_enabled: true, payouts_enabled: true }))
  )
  expect(accountError, `fixture seller account insert failed: ${accountError?.message}`).toBeNull()

  const { data: profiles, error: profileError } = await svc
    .from('shipping_profiles')
    .insert(sellers.map((id) => ({ listing_id: id, name: 'Standard' })))
    .select('id, listing_id')
  expect(profileError, `fixture shipping profile insert failed: ${profileError?.message}`).toBeNull()
  const profileFor = (id: string) =>
    (profiles as { id: string; listing_id: string }[]).find((p) => p.listing_id === id)!.id

  const approved = { status: 'active', review_status: 'approved', approved_at: new Date().toISOString() }
  const { data: products, error: productError } = await svc
    .from('marketplace_products')
    .insert([
      {
        listing_id: sellerId,
        name: `E2E Fixture Product ${RUN_ID}`,
        slug: `e2e-product-${RUN_ID}`,
        global_slug: `e2e-product-${RUN_ID}`,
        shipping_profile_id: profileFor(sellerId),
        ...approved,
      },
      {
        listing_id: sellerId,
        name: `E2E Sold Out Product ${RUN_ID}`,
        slug: `e2e-sold-out-${RUN_ID}`,
        global_slug: `e2e-sold-out-${RUN_ID}`,
        shipping_profile_id: profileFor(sellerId),
        ...approved,
      },
      {
        listing_id: starterSellerId,
        name: `E2E Starter Product ${RUN_ID}`,
        slug: `e2e-starter-product-${RUN_ID}`,
        global_slug: `e2e-starter-product-${RUN_ID}`,
        shipping_profile_id: profileFor(starterSellerId),
        ...approved,
      },
    ])
    .select('id, slug')
  expect(productError, `fixture product insert failed: ${productError?.message}`).toBeNull()

  const { error: variantError } = await svc.from('product_variants').insert(
    (products as { id: string; slug: string }[]).map((p) => ({
      product_id: p.id,
      price_cents: 2500,
      stock_mode: 'tracked',
      quantity: p.slug.startsWith('e2e-sold-out') ? 0 : 5,
    }))
  )
  expect(variantError, `fixture variant insert failed: ${variantError?.message}`).toBeNull()

  // Ticket 222/355 (20261223000000): a physical product sells only with a
  // real Main photo and 1 more real photo, each ticked and not held. The rows
  // are enough for the check; the files themselves aren't read here.
  const realPhoto = { real_confirmed_at: new Date().toISOString(), attest_version: '2026-12-10' }
  const { error: imageError } = await svc.from('product_images').insert(
    (products as { id: string; slug: string }[]).flatMap((p) => [
      { product_id: p.id, storage_path: `e2e/${p.slug}/main.jpg`, kind: 'main', position: 0, ...realPhoto },
      { product_id: p.id, storage_path: `e2e/${p.slug}/real.jpg`, kind: 'real', position: 1, ...realPhoto },
    ])
  )
  expect(imageError, `fixture image insert failed: ${imageError?.message}`).toBeNull()
})

test.afterAll(async () => {
  if (listingIds.length === 0) return
  // Products, variants, shipping profiles and seller accounts all cascade on
  // listing delete.
  await svc.from('listings').delete().in('id', listingIds)
})

test.describe('vendor storefront', () => {
  test('a vendor-typed listing renders its storefront, city join intact (1.7)', async ({
    page,
  }) => {
    const response = await page.goto(`/vendors/${VENDOR_SLUG}`)

    // Assert the status before anything else. Playwright renders a 404 body
    // happily, so a content-only assertion would report a confusing "text not
    // found" instead of the real answer, which is the HTTP code.
    expect(response, 'no response for /vendors/<slug>').not.toBeNull()
    expect(
      response!.status(),
      'a vendor-typed listing must resolve even with nothing listed yet'
    ).toBe(200)

    // A COMING_SOON_MODE redirect also answers 200 (at /coming-soon), so pin
    // the final URL. Without this, the gate being on would make the spec pass
    // while never reaching the page under test.
    expect(page.url(), 'expected to land on the vendor route, not a redirect').toContain(
      `/vendors/${VENDOR_SLUG}`
    )

    await expect(page.getByRole('heading', { name: VENDOR_NAME })).toBeVisible()

    // The city line is the 1.7 code path. `${name}, ${code}` is what the page
    // renders, and it is only reachable if the embedded join resolved.
    if (stateCode) {
      await expect(page.getByText(`${cityName}, ${stateCode}`)).toBeVisible()
    }
  })

  test('a non-vendor listing with an active product still resolves — "Sold by" links depend on it (4.4a)', async ({
    page,
  }) => {
    const response = await page.goto(`/vendors/${SELLER_SLUG}`)

    expect(response, 'no response for /vendors/<slug>').not.toBeNull()
    expect(
      response!.status(),
      'a listing that sells must resolve regardless of entity_type — product pages link "Sold by" here'
    ).toBe(200)
    expect(page.url()).toContain(`/vendors/${SELLER_SLUG}`)

    await expect(page.getByRole('heading', { name: SELLER_NAME })).toBeVisible()
    await expect(page.getByText(`E2E Fixture Product ${RUN_ID}`)).toBeVisible()
  })

  test('a sold-out product is hidden on the storefront, and its own address says it is gone (221, 217)', async ({
    page,
  }) => {
    await page.goto(`/vendors/${SELLER_SLUG}`)
    await expect(page.getByText(`E2E Fixture Product ${RUN_ID}`)).toBeVisible()
    await expect(page.getByText(`E2E Sold Out Product ${RUN_ID}`)).toHaveCount(0)

    // Ticket 217: never a 404 for a seller item that can't be bought now. A 200
    // with noindex, "This Item Is No Longer Available" and More from the shop.
    const response = await page.goto(`/marketplace/products/e2e-sold-out-${RUN_ID}`)
    expect(response?.status(), 'a sold-out product page is a 200, not a 404').toBe(200)
    await expect(page.getByTestId('product-unavailable')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'This Item Is No Longer Available' })).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expect(page.getByTestId('buy-box')).toHaveCount(0)
  })

  test('a non-vendor listing with nothing to sell is not a storefront — 404 (4.4a)', async ({
    page,
  }) => {
    const response = await page.goto(`/vendors/${PLAIN_SLUG}`)

    // RED on main (which resolves any published listing), GREEN on the fix.
    expect(response, 'no response for /vendors/<slug>').not.toBeNull()
    expect(
      response!.status(),
      'a published non-vendor listing with no marketplace rows must not resolve as a storefront'
    ).toBe(404)
  })

  test('a Starter page with an active product is not a storefront, its items are hidden (105)', async ({
    page,
  }) => {
    const response = await page.goto(`/vendors/${STARTER_SELLER_SLUG}`)

    // The product row still exists; RLS hides it from the public below Growth,
    // so the page has nothing to sell and does not resolve.
    expect(response, 'no response for /vendors/<slug>').not.toBeNull()
    expect(
      response!.status(),
      'products on a page below Growth are hidden from the public, so it is not a storefront'
    ).toBe(404)
  })

  test('the seller’s own page shows its Shop, linked to the vendor page (186)', async ({
    page,
  }) => {
    // The listing route resolves by slug alone; `online` stands in for the city.
    const response = await page.goto(`/online/business/${SELLER_SLUG}`)
    expect(response?.status(), 'the seller page must render').toBe(200)

    const shop = page.locator('section[aria-labelledby="shop-heading"]')
    await expect(shop).toBeVisible()
    await expect(shop.getByText(`E2E Fixture Product ${RUN_ID}`)).toBeVisible()
    await expect(shop.getByRole('link', { name: /Shop All/ })).toHaveAttribute(
      'href',
      `/vendors/${SELLER_SLUG}`
    )
  })

  test('a Starter page shows no Shop, though it has a product (186)', async ({ page }) => {
    const response = await page.goto(`/online/business/${STARTER_SELLER_SLUG}`)
    expect(response?.status(), 'the Starter page must render').toBe(200)
    await expect(page.getByRole('heading', { name: STARTER_SELLER_NAME })).toBeVisible()
    await expect(page.locator('section[aria-labelledby="shop-heading"]')).toHaveCount(0)
  })
})
