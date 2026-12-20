import { test, expect } from '@playwright/test'
import { loginAsOwner } from './helpers/auth'

/**
 * Ticket 413 (My Account round 3, G1): Your {Month}, Been There and the
 * Progress and Stamps switch. Needs FEATURE_ACCOUNT_REFRESH and the
 * pick_visits migration; skipped where the record doesn't show (flag off, no
 * pick this week, or the switch already off). The owner page carries the same
 * record as the member page. Every change is put back before the test ends.
 */
test.describe('Your Month (413)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/account')
    test.skip((await page.getByTestId('account-refresh-owner').count()) === 0, 'FEATURE_ACCOUNT_REFRESH is off')
    test.skip((await page.getByTestId('your-month').count()) === 0, 'no Your Month record on this account')
  })

  test('private record, a stamp on and off again', async ({ page }) => {
    const month = page.getByTestId('your-month')
    await expect(month.getByRole('heading', { level: 2, name: /^Your [A-Z][a-z]+$/ })).toBeVisible()
    await expect(month.getByText('Private to You')).toBeVisible()
    const rows = month.getByTestId('your-month-row')
    expect(await rows.count()).toBeLessThanOrEqual(5)
    // Founder 12-20: above More Finds.
    const more = page.getByTestId('more-finds')
    if (await more.count()) {
      const [m, f] = [await month.boundingBox(), await more.boundingBox()]
      expect(m!.y).toBeLessThan(f!.y)
    }

    // The newest row is this week's pick.
    const button = rows.last().getByTestId('been-there')
    const was = await button.getAttribute('aria-pressed')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', was === 'true' ? 'false' : 'true')
    if (was === 'false') {
      await expect(button).toContainText(/Been There · [A-Z][a-z]{2} \d{1,2}/)
      // The count line itself is left out 26 Dec to 1 Jan (R3), so it isn't asserted here.
    }
    // Put it back.
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', was ?? 'false')
  })

  test('Progress and Stamps off hides the record, on brings it back', async ({ page }) => {
    await page.goto('/account/settings')
    const toggle = page.getByTestId('progress-switch')
    await expect(toggle).toHaveAttribute('role', 'switch')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText('Saved.')).toBeVisible()
    await page.goto('/account')
    await expect(page.getByTestId('account-refresh-owner')).toBeVisible()
    await expect(page.getByTestId('your-month')).toHaveCount(0)
    await expect(page.getByTestId('been-there')).toHaveCount(0)

    await page.goto('/account/settings')
    await page.getByTestId('progress-switch').click()
    await expect(page.getByTestId('progress-switch')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByText('Saved.')).toBeVisible()
    await page.goto('/account')
    await expect(page.getByTestId('your-month')).toBeVisible()
  })
})
