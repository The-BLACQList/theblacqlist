import { test, expect, type Page } from '@playwright/test'

// Ticket 347 rounds 2 and 3 (founder 2026-12-10): one search, two views, one
// top bar. The map filters as you type and writes the words without a Back step per letter; a
// List | Map switch (computers) and a dark pill (phones) carry the search
// between the views. /map is filled with made-up listings so the test doesn't
// lean on seed data.
const names = ['Hair Studio One', 'Hair Loft', 'Soul Food Kitchen', 'Taco Stand', 'Bookshop']
const features = names.map((name, i) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [-84.39 + i * 0.01, 33.75 + i * 0.01] },
  properties: {
    id: `e2e-${i}`,
    name,
    entityType: 'business',
    href: '/example',
    category: 'Restaurants',
    categorySlug: 'restaurants',
    citySlug: 'atlanta-ga',
    cityName: 'Atlanta',
    street: null,
    state: 'GA',
    zip: null,
    trustTier: 'unclaimed',
    logoSrc: null,
    logoPin: false,
    ownershipLabel: 'black_owned',
    avgRating: null,
    reviewCount: 0,
    isFeatured: false,
    isSponsored: false,
    priceRange: null,
    hours: null,
    coverSrc: null,
  },
}))

async function mockMap(page: Page, total = 2) {
  await page.route('**/api/map/listings', (route) =>
    route.fulfill({ json: { type: 'FeatureCollection', features } })
  )
  // The server's answer for "hair": the two hair businesses.
  await page.route('**/api/map/search?**', (route) =>
    route.fulfill({
      json: {
        ids: ['e2e-0', 'e2e-1'],
        total,
        groups: [],
        counts: { attribute: {}, price: {}, openNow: 0 },
        categories: [],
        cities: [],
      },
    })
  )
}

/** Fixed buttons and links the pill's box meets. */
function overlaps(page: Page) {
  return page.evaluate(() => {
    const pill = document.querySelector('[data-view-pill]')!.getBoundingClientRect()
    const hits: string[] = []
    for (const el of document.querySelectorAll('a, button')) {
      if (el.matches('[data-view-pill]') || el.closest('[data-view-pill]')) continue
      if (getComputedStyle(el).position !== 'fixed') continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const meets =
        r.left < pill.right && r.right > pill.left && r.top < pill.bottom && r.bottom > pill.top
      if (meets) hits.push(el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName)
    }
    return hits
  })
}

test('typing filters at each key, then writes q once, without a Back step per letter', async ({
  page,
}) => {
  await mockMap(page)
  await page.goto('/discover')
  await page.goto('/map')
  const box = page.locator('input[type="search"]').first()
  await expect(box).toBeVisible({ timeout: 40_000 })
  await box.pressSequentially('hai', { delay: 40 })
  await box.pressSequentially('r', { delay: 40 })
  await expect(page).toHaveURL(/[?&]q=hair\b/, { timeout: 5000 })

  // One Back leaves the map: the letters were never history steps.
  await page.goBack()
  await expect(page).toHaveURL(/\/discover/)
})

for (const [width, height] of [
  [360, 740],
  [360, 560],
] as const) {
  test(`the phone pill at ${width}x${height} goes to the list and overlaps nothing`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height },
      hasTouch: true,
    })
    const page = await context.newPage()
    await mockMap(page)
    await page.goto('/map?q=hair&city=atlanta-ga')
    const sheet = page.locator('[data-map-sheet]')
    await expect(sheet.locator('h2')).toContainText('in view', { timeout: 40_000 })

    const pill = page.locator('[data-view-pill]')
    await expect(pill).toBeVisible()
    await expect(pill).toHaveAttribute('href', '/discover/atlanta-ga?q=hair')
    expect(await overlaps(page)).toEqual([])
    await context.close()
  })
}

test('on a computer, List | Map on the map goes back to the same search', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mockMap(page)
  await page.goto('/map?q=hair&tab=creators')
  const sw = page.locator('[data-view-switch]')
  await expect(sw).toBeVisible({ timeout: 40_000 })
  await expect(sw.locator('[aria-current="page"]')).toHaveText('Map')
  await expect(sw.getByRole('link', { name: 'List' })).toHaveAttribute(
    'href',
    '/discover?q=hair&tab=creators'
  )
  await expect(page.locator('[data-view-pill]')).toBeHidden()
  // Ticket 348: in the top bar, at the end of the search row, as on Discover.
  await expect(page.locator('[data-map-phonebar] [data-view-switch]')).toBeVisible()
})

test('the Quick Bar on the map writes the address and stays on the map (ticket 348)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mockMap(page)
  const asked: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/map/search')) asked.push(new URL(r.url()).search)
  })
  await page.goto('/map?city=atlanta-ga')
  const openNow = page.locator('[data-map-chips]').getByRole('button', { name: 'Open Now' })
  await expect(openNow).toBeVisible({ timeout: 40_000 })
  // The bare map asked for the Quick Bar alone.
  expect(asked.some((s) => s.includes('only=facets'))).toBe(true)
  await openNow.click()
  await expect(page).toHaveURL(/\/map\?.*open_now=1/)
  await expect(openNow).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => asked.some((s) => s.includes('open_now=1') && !s.includes('only='))).toBe(true)
  // The city stays: it is where the camera is.
  await expect(page).toHaveURL(/city=atlanta-ga/)
})

// Ticket 349: three of the five results have no pin. The map says so: a line
// with See in List on a computer, the count on the sheet heading on a phone
// (the List pill leads on); with every result on the map it says nothing.
test('results with no pin get a line on a computer (ticket 349)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mockMap(page, 5)
  await page.goto('/map?q=hair')
  const line = page.locator('[data-off-map]')
  await expect(line).toBeVisible({ timeout: 40_000 })
  await expect(line).toContainText('2 on the Map · 3 Not on the Map · See in List')
  await expect(line.getByRole('link', { name: 'See in List' })).toHaveAttribute('href', '/discover?q=hair')
})

test('on a phone the count rides on the sheet heading (ticket 349)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockMap(page, 5)
  await page.goto('/map?q=hair')
  const heading = page.locator('[data-map-sheet] h2')
  await expect(heading).toContainText('· 3 Not on the Map', { timeout: 40_000 })
  await expect(page.locator('[data-view-pill]')).toBeVisible()
})

test('no line when every result has a pin (ticket 349)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mockMap(page)
  await page.goto('/map?q=hair')
  await expect(page.getByText('2 in view')).toBeVisible({ timeout: 40_000 })
  await expect(page.locator('[data-off-map]')).toHaveCount(0)
})
