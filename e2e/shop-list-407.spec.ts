import { test, expect, type BrowserContext, type Page } from '@playwright/test'

/**
 * Ticket 407: Shop My List results, mapped.
 *
 *   1. Paste a 6-line list on the Shop home and tap Shop My List.
 *   2. The summary reads "3 of 6 Found · 2 Stops Near You · 1 Can Ship to
 *      You", the groups come in the 407 order, and We Don't Have These Yet
 *      shows 2 rows, then Show 1 More.
 *   3. A pin opens the store sheet.
 *   4. Back from a product page shows the same results with no second check.
 *   5. Neither width scrolls sideways.
 *
 * Cue's stream, the store lookup and the report are mocked, so nothing is
 * written and no model runs. Store and shop names are made up.
 */

const STORE = '00000000-0000-4000-8000-000000000407'
const LINES = ['diner mug', 'honey candle', 'test sauce', 'zebra polish', 'moon boots', 'glass slipper']

function product(id: string, over: Record<string, unknown>) {
  return {
    kind: 'seller',
    id,
    slug: `walk-407-${id}`,
    name: `Walk ${id}`,
    brand: `Walk Brand ${id}`,
    department: 'pantry',
    imageUrl: null,
    how: 'ships',
    priceCents: 900,
    lowCents: null,
    highCents: null,
    variants: [{ id: `${id}-v1`, label: null, priceCents: 900, available: 3 }],
    shop: { id: `shop-${id}`, name: `Walk Shop ${id}`, href: `/vendors/walk-${id}`, hours: null },
    tags: [],
    ...over,
  }
}

const ROWS = [
  {
    index: 0,
    line: LINES[0],
    status: 'matched',
    options: [
      product('mug', {
        kind: 'directory',
        how: 'stores',
        priceCents: null,
        lowCents: 1500,
        highCents: 1800,
        variants: [],
        shop: null,
        tags: [{ kind: 'in_your_stores', storeId: STORE, brandUpdatedAt: '2026-12-10T00:00:00Z', stockistId: 'walk-stockist', reportedAt: null }],
      }),
    ],
  },
  {
    index: 1,
    line: LINES[1],
    status: 'matched',
    options: [product('candle', { how: 'pickup', tags: [{ kind: 'near_you', miles: 1.4, point: { lat: 33.76, lng: -84.37 } }] })],
  },
  { index: 2, line: LINES[2], status: 'matched', options: [product('sauce', { tags: [{ kind: 'ships' }] })] },
  { index: 3, line: LINES[3], status: 'none' },
  { index: 4, line: LINES[4], status: 'none' },
  { index: 5, line: LINES[5], status: 'none' },
]

const STREAM =
  [{ type: 'start', total: 6 }, ...ROWS.map((row) => ({ type: 'row', row })), { type: 'done' }].map((e) => JSON.stringify(e)).join('\n') + '\n'

async function setUp(context: BrowserContext) {
  await context.addInitScript((id) => {
    try {
      if (!sessionStorage.getItem('walk-407-seeded')) {
        localStorage.setItem('blacqlist.myStores.v1', JSON.stringify({ ids: [id] }))
        localStorage.setItem('blacqlist.myStores.notNow.v1', '1')
        sessionStorage.setItem('walk-407-seeded', '1')
      }
    } catch {}
  }, STORE)
  await context.route('**/api/marketplace/stores/lookup', (r) =>
    r.fulfill({
      json: {
        data: {
          stores: [
            { id: STORE, name: 'Walk Corner Market', banner: null, address: '1 Main St', city: 'Decatur', state: 'GA', lat: 33.77, lng: -84.29 },
          ],
        },
      },
    })
  )
  let checks = 0
  await context.route('**/api/cue/list', (r) => {
    checks++
    return r.fulfill({ status: 200, contentType: 'application/x-ndjson; charset=utf-8', body: STREAM })
  })
  await context.route('**/api/marketplace/stockists/*/report', (r) => r.fulfill({ json: { data: { ok: true } } }))
  return { checks: () => checks }
}

async function pasteList(page: Page) {
  await page.goto('/marketplace')
  const shop = page.getByTestId('shop-my-list')
  test.skip((await shop.count()) === 0, 'Cue is off here, so the Shop home has no Shop My List')
  await page.locator('#shop-list').fill(LINES.join('\n'))
  await shop.click()
  await page.waitForURL('**/marketplace/list')
  await expect(page.getByTestId('list-summary')).toBeVisible({ timeout: 20_000 })
}

async function noSideScroll(page: Page) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(wide).toBeLessThanOrEqual(0)
}

for (const [label, size] of [
  ['phone', { width: 390, height: 844 }],
  ['desktop', { width: 1440, height: 900 }],
] as const) {
  test.describe(`Shop My List results (407, ${label})`, () => {
    test('summary, group order, Show More, a pin, and Back', async ({ page, context }) => {
      await page.setViewportSize(size)
      const mocks = await setUp(context)
      await pasteList(page)

      await expect(page.getByTestId('list-summary')).toHaveText('3 of 6 Found · 2 Stops Near You · 1 Can Ship to You')
      await expect(page.getByRole('button', { name: 'Add 1 to Cart' })).toBeVisible()

      const order = await page.locator('[data-testid^="group-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      expect(order).toEqual(['group-stores', 'group-near', 'group-ships', 'group-open'])

      // In Your Stores: the brand's date and Tell Us It's Not There.
      const row = page.getByTestId('store-row').first()
      await expect(row).toContainText('Reported by the Brand')
      await row.getByRole('button', { name: /^Tell Us It’s Not There/ }).click()
      await expect(row.getByRole('status')).toHaveText(/^Thanks\. We’ll check with .+\.$/)

      // Near You by shop.
      await expect(page.getByTestId('near-stop')).toHaveCount(1)
      await expect(page.getByTestId('near-stop')).toContainText('Pickup at the Shop')

      // We Don't Have These Yet: 2, then Show 1 More.
      const open = page.getByTestId('group-open')
      await expect(open.getByTestId('still-open-row')).toHaveCount(2)
      await expect(open.getByRole('button', { name: 'Suggest a Brand' }).first()).toBeVisible()
      await open.getByRole('button', { name: 'Show 1 More' }).click()
      await expect(open.getByTestId('still-open-row')).toHaveCount(3)

      // The map: the store and the shop, and a pin opens the sheet.
      const map = page.getByTestId('product-map')
      await map.scrollIntoViewIfNeeded()
      await expect(map.getByTestId('store-pin').first()).toBeVisible({ timeout: 15_000 })
      await expect(map.getByTestId('store-pin')).toHaveCount(2)
      const pin = map.getByRole('button', { name: 'Walk Corner Market' })
      await pin.click()
      await expect(page.getByTestId('store-sheet')).toBeVisible()
      await expect(page.getByTestId('store-sheet')).toContainText('Walk Corner Market')
      await page.keyboard.press('Escape')
      await noSideScroll(page)

      // Back from a product page: the same results, no second check.
      expect(mocks.checks()).toBe(1)
      await page.getByTestId('group-ships').getByRole('link', { name: 'Walk sauce' }).click()
      await page.waitForURL('**/marketplace/products/**')
      await page.goBack()
      await expect(page.getByTestId('list-summary')).toHaveText('3 of 6 Found · 2 Stops Near You · 1 Can Ship to You')
      await expect(page.getByTestId('group-open').getByTestId('still-open-row')).toHaveCount(2)
      expect(mocks.checks()).toBe(1)
    })
  })
}
