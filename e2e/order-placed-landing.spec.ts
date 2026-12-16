import { test, expect } from '@playwright/test'

/**
 * Marketplace vetting, piece 1: back from Stripe with no session and no
 * working order link, a shopper gets a thank-you, not a cold Sign In page.
 * Any other signed-out visit to an order still goes to sign in. No data is
 * written: the made-up order number never exists, and the page reads nothing.
 */

const REF = 'BQ-00000000'

test('back from Stripe without a link shows a thank-you, not Sign In', async ({ page }) => {
  await page.goto(`/orders/${REF}?placed=1`)
  await expect(page).toHaveURL(new RegExp(`/orders/${REF}\\?placed=1$`))
  await expect(page.getByTestId('order-placed-no-link')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Thanks for Your Order' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Keep Shopping' })).toHaveAttribute('href', '/marketplace')
  await expect(page.getByRole('link', { name: 'Have an Account? Sign In' })).toHaveAttribute(
    'href',
    `/sign-in?next=${encodeURIComponent(`/orders/${REF}`)}`
  )
})

test('a signed-out visit without placed=1 still goes to sign in', async ({ page }) => {
  await page.goto(`/orders/${REF}`)
  await expect(page).toHaveURL(/\/sign-in\?next=/)
})
