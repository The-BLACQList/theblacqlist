import { test, expect, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

/**
 * Ticket 406: the product map and store sheet, on a product page.
 *
 *   1. Phone: the map shows under the store rows, a pin opens the bottom
 *      sheet, × closes it and focus goes back to the pin.
 *   2. Desktop: the pin opens the card under the map; Escape closes it and
 *      focus goes back to the pin.
 *   3. Neither width scrolls sideways.
 *
 * Reads only: it opens the first product whose approved stockists include
 * two or more active physical stores with a point, and skips when there is
 * none.
 */

let slug: string | null = null

test.beforeAll(async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return
  const svc = createClient(url, key, { auth: { persistSession: false } })
  const { data } = await svc
    .from('stockists')
    .select('directory_product_id, stores!inner(id, kind, status, lat)')
    .eq('status', 'approved')
    .eq('stores.status', 'active')
    .eq('stores.kind', 'physical')
    .not('stores.lat', 'is', null)
    .not('directory_product_id', 'is', null)
    .limit(500)
  const counts = new Map<string, number>()
  for (const r of (data ?? []) as Array<{ directory_product_id: string }>) {
    counts.set(r.directory_product_id, (counts.get(r.directory_product_id) ?? 0) + 1)
  }
  const id = [...counts].find(([, n]) => n >= 2)?.[0]
  if (!id) return
  const { data: product } = await svc
    .from('directory_products')
    .select('global_slug')
    .eq('id', id)
    .eq('status', 'listed')
    .maybeSingle()
  slug = (product as { global_slug: string } | null)?.global_slug ?? null
})

async function openMap(page: Page) {
  test.skip(!slug, 'no listed directory product with two mapped stores')
  await page.goto(`/marketplace/products/${slug}`)
  const map = page.getByTestId('where-map')
  await map.scrollIntoViewIfNeeded()
  await expect(map).toBeVisible()
  const pin = map.getByTestId('store-pin').first()
  await expect(pin).toBeVisible({ timeout: 15_000 })
  return { map, pin }
}

async function noSideScroll(page: Page) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(wide).toBeLessThanOrEqual(0)
}

test.describe('product map (406)', () => {
  test('phone: pin opens the bottom sheet, × returns focus', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { pin } = await openMap(page)
    await expect(page.getByText('Map rule: your stores first, then the fewest stops nearby.')).toBeVisible()
    const name = await pin.getAttribute('aria-label')

    await pin.click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    await expect(sheet.getByTestId('store-sheet')).toContainText(name ?? '')
    await expect(sheet.getByText(/Listed on The BLACQList/)).toBeVisible()
    await expect(sheet).not.toContainText(/in stock/i)
    await expect(pin).toHaveAttribute('aria-pressed', 'true')
    await noSideScroll(page)

    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toBeHidden()
    await expect(pin).toBeFocused()
    await expect(pin).toHaveAttribute('aria-pressed', 'false')
  })

  test('desktop: pin opens the card under the map, Escape returns focus', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const { pin } = await openMap(page)

    await pin.click()
    // The product page's map column is narrow, so the card sits under the map.
    const card = page.getByTestId('product-map').getByRole('dialog')
    await expect(card).toBeVisible()
    await expect(card.getByRole('link', { name: 'Directions' })).toBeVisible()
    await noSideScroll(page)

    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()
    await expect(pin).toBeFocused()
  })
})
