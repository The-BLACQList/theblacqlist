import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

/**
 * The Shop's off switch (habit plan Part C, flag-off check; rollback plan, Shop
 * section). With FEATURE_CART off, nothing can be bought: the cart page and
 * every cart and checkout endpoint answer 404, and a product that is buyable
 * with the flag on shows no Add to Cart.
 *
 * Runs only against a server started with the cart closed. playwright.config.ts
 * keeps an explicit value, so:
 *
 *   FEATURE_CART=false pnpm exec playwright test e2e/cart-flag-off.spec.ts
 *
 * Against a server with the cart open (CI, the normal local run) every test
 * skips. Read-only: no row is written.
 */

const NIL = '00000000-0000-4000-8000-000000000000'

async function cartClosed(request: import('@playwright/test').APIRequestContext): Promise<boolean> {
  const res = await request.get('/cart', { maxRedirects: 0 })
  return res.status() === 404
}

test.describe('Shop with FEATURE_CART off', () => {
  test.beforeEach(async ({ request }) => {
    test.skip(!(await cartClosed(request)), 'The cart is open on this server')
  })

  test('the cart page is not found', async ({ page }) => {
    const res = await page.goto('/cart')
    expect(res?.status()).toBe(404)
  })

  test('every cart and checkout endpoint is not found', async ({ request }) => {
    const calls: [string, 'get' | 'post' | 'patch' | 'delete', unknown][] = [
      ['/api/cart', 'get', undefined],
      ['/api/cart/items', 'post', { variantId: NIL, quantity: 1 }],
      ['/api/cart/items', 'patch', { variantId: NIL, quantity: 2 }],
      ['/api/cart/items', 'delete', { variantId: NIL }],
      ['/api/cart/quote', 'post', {}],
      ['/api/cart/merge', 'post', {}],
      ['/api/checkout', 'post', {}],
    ]
    for (const [path, method, data] of calls) {
      const res = await request[method](path, { data, maxRedirects: 0 })
      expect(res.status(), `${method.toUpperCase()} ${path}`).toBe(404)
    }
    // Add List to Cart only answers variant ids; the browser then adds each
    // through POST /api/cart/items, which is closed above. It is a Saved Lists
    // route, so signed out it asks for a sign-in like the rest of them, or
    // answers 404 when the Shop pages are closed too (sellers first).
    const list = await request.get(`/api/marketplace/lists/${NIL}/cart`, { maxRedirects: 0 })
    expect([401, 404]).toContain(list.status())
  })

  test('a buyable product shows no Add to Cart', async ({ page }) => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
    const svc = createClient(url, key, { auth: { persistSession: false } })
    // The view ignores env: these are buyable the moment the flag turns on.
    const { data, error } = await svc.from('marketplace_purchasable_products').select('slug').limit(3)
    if (error) throw new Error(`purchasable read failed: ${error.message}`)
    test.skip(!data?.length, 'No buyable product on this database')

    for (const { slug } of data as { slug: string }[]) {
      const res = await page.goto(`/marketplace/products/${encodeURIComponent(slug)}`)
      expect(res?.status(), slug).toBeLessThan(500)
      await expect(page.getByRole('button', { name: 'Add to Cart' })).toHaveCount(0)
    }
    await page.goto('/marketplace')
    await expect(page.getByRole('button', { name: 'Add to Cart' })).toHaveCount(0)
  })
})
