import { test, expect, type Page } from '@playwright/test'

// Ticket 441: the city on Discover. Asked for only by a tap, workable by
// keyboard, and never a filter on All Businesses.
// Needs FEATURE_DISCOVER_REFRESH and FEATURE_DISCOVER_FOR_YOU on.

const ATLANTA = { latitude: 33.749, longitude: -84.388 }
const SEATTLE = { latitude: 47.6062, longitude: -122.3321 }

const line = (page: Page) => page.locator('[data-place-line]')
const opener = (page: Page) => line(page).getByRole('button', { name: /Pick Your City|Change/ })
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Pick Your City' })

/** Opens Discover with a counter on every way a page can ask where someone is. */
async function openDiscover(page: Page) {
  // Page counts share one limiter in the test database. These runs don't need them.
  await page.route(/\/api\/(analytics|events|track)/, (route) => route.abort())
  await page.addInitScript(() => {
    const w = window as unknown as { __asked: number }
    w.__asked = 0
    const geo = navigator.geolocation
    if (!geo) return
    for (const name of ['getCurrentPosition', 'watchPosition'] as const) {
      const original = geo[name].bind(geo) as (...args: unknown[]) => unknown
      Object.defineProperty(geo, name, {
        value: (...args: unknown[]) => {
          w.__asked++
          return original(...args)
        },
      })
    }
  })
  await page.goto('/discover')
  await page.locator('section[aria-label="Discovery results"] a[href*="/business/"]').first().waitFor()
  test.skip((await line(page).count()) === 0, 'The personalized Discover switch is off here.')
  await opener(page).waitFor()
}
const asked = (page: Page) => page.evaluate(() => (window as unknown as { __asked: number }).__asked)
const list = (page: Page) =>
  page
    .locator('section[aria-label="Discovery results"] a[href*="/business/"]')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')))

test('nothing asks for a location on load or when the sheet opens', async ({ page }) => {
  await openDiscover(page)
  await page.waitForTimeout(1_500)
  await opener(page).click()
  await expect(sheet(page)).toBeVisible()
  expect(await asked(page)).toBe(0)
})

test('a pick changes the city and leaves All Businesses as it was', async ({ page, context }) => {
  await openDiscover(page)
  const before = await list(page)
  await opener(page).click()
  await sheet(page).getByRole('button', { name: 'Atlanta', exact: true }).click()
  await expect(sheet(page)).toBeHidden()
  // At once, not when the rest of the page catches up.
  expect(await opener(page).textContent()).toContain('Atlanta')
  expect(await list(page)).toEqual(before)
  const cookie = (await context.cookies()).find((c) => c.name === 'bl_city')
  expect(cookie).toMatchObject({ expires: -1, httpOnly: true })
  await page.reload()
  await expect(opener(page)).toContainText('Atlanta')
  expect(await list(page)).toEqual(before)
})

test('the sheet works by keyboard', async ({ page }) => {
  await openDiscover(page)
  await opener(page).focus()
  await page.keyboard.press('Enter')
  await expect(sheet(page)).toBeVisible()
  expect(await sheet(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toBeHidden()
  await expect(opener(page)).toBeFocused()
})

test('All Businesses moves focus to the list heading', async ({ page }) => {
  await openDiscover(page)
  await line(page).getByRole('link', { name: 'All Businesses' }).click()
  await expect(page.locator('#all-businesses')).toBeFocused()
})

test.describe('location allowed', () => {
  test.use({ permissions: ['geolocation'], geolocation: ATLANTA })
  test('Use My Location finds the city without sending the point', async ({ page }) => {
    const sent: string[] = []
    page.on('request', (r) => {
      if (/33\.7[45]/.test(r.url() + (r.postData() ?? ''))) sent.push(r.url())
    })
    await openDiscover(page)
    await opener(page).click()
    await sheet(page).getByRole('button', { name: 'Use My Location' }).click()
    await expect(opener(page)).toContainText('Atlanta')
    expect(sent).toEqual([])
  })
})

test.describe('location allowed, far from every city', () => {
  test.use({ permissions: ['geolocation'], geolocation: SEATTLE })
  test('says so and offers the cities and online places', async ({ page }) => {
    await openDiscover(page)
    await opener(page).click()
    await sheet(page).getByRole('button', { name: 'Use My Location' }).click()
    await expect(sheet(page).getByText(/You’re Outside Our \d+ Cities/)).toBeVisible()
    await expect(sheet(page).getByRole('button', { name: 'Atlanta', exact: true })).toBeEnabled()
    await sheet(page).getByRole('link', { name: 'See Online Places' }).click()
    await expect(page).toHaveURL(/location_type=/)
    await expect(sheet(page)).toBeHidden()
  })
})

test.describe('location refused', () => {
  test.use({ permissions: [] })
  test('says so and leaves the city list to pick from', async ({ page }) => {
    await openDiscover(page)
    await opener(page).click()
    await sheet(page).getByRole('button', { name: 'Use My Location' }).click()
    await expect(sheet(page).getByRole('status')).not.toBeEmpty({ timeout: 15_000 })
    await sheet(page).getByRole('button', { name: 'Atlanta', exact: true }).click()
    await expect(opener(page)).toContainText('Atlanta')
  })
})
