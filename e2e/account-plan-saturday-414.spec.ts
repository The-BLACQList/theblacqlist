import { test, expect, type Page } from '@playwright/test'
import { loginAsOwner } from './helpers/auth'

/**
 * Ticket 414 (My Account round 3, G0; the planner, founder 12-20): Plan Your
 * Saturday. Needs FEATURE_ACCOUNT_REFRESH and the saturday_plans migration;
 * skipped where the card doesn't show (flag off, or nowhere to plan from), and
 * where the account already has a plan this week, so a real plan is never
 * touched. Each test leaves the week with no plan, as it found it.
 */

async function day(page: Page): Promise<{ ids: string[]; times: string[] }> {
  const stops = page.getByTestId('saturday-stop')
  const ids: string[] = []
  for (const s of await stops.all()) ids.push((await s.getAttribute('data-place')) ?? '')
  const times = (await page.getByTestId('saturday-stop-time').allTextContents()).map((t) => t.trim())
  return { ids, times }
}

async function clearPlan(page: Page) {
  await page.goto('/account/saturday')
  const clear = page.getByRole('button', { name: 'Clear Plan' })
  if ((await clear.count()) === 0) return
  await clear.click()
  await page.getByRole('button', { name: 'Yes, Clear It' }).click()
  await expect(page.getByTestId('saturday-note')).toHaveText('Plan cleared.')
}

test.describe('Plan Your Saturday (414)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/account')
    test.skip((await page.getByTestId('account-refresh-owner').count()) === 0, 'FEATURE_ACCOUNT_REFRESH is off')
    const card = page.getByTestId('plan-saturday')
    test.skip((await card.count()) === 0, 'no Plan Your Saturday card on this account')
    test.skip((await card.getAttribute('data-state')) !== 'start', 'this account already has a plan this week')
  })

  test('a Half Day is built with times and travel, saved, kept on reload, then edited', async ({ page }) => {
    const card = page.getByTestId('plan-saturday')
    await expect(card.getByText(/^Plan Your Saturday · [A-Z][a-z]{2} \d{1,2}$/)).toBeVisible()
    await card.getByRole('link', { name: 'Half Day' }).click()
    await expect(page).toHaveURL(/\/account\/saturday\?length=half$/)

    const built = await day(page)
    expect(built.ids.length).toBeGreaterThan(0)
    expect(built.ids.length).toBeLessThanOrEqual(3)
    expect(built.times[0]).toBe('10:00 AM')
    await expect(page.getByTestId('saturday-summary')).toContainText(/^10:00 AM to \d{1,2}:\d\d [AP]M · \d Stops?/)
    if (built.ids.length > 1) await expect(page.getByTestId('saturday-travel').first()).toContainText(/About \d+ min drive|Travel Time Unknown|Next Door/)
    await expect(page.getByTestId('saturday-unsaved')).toBeVisible()

    await page.getByTestId('saturday-save').click()
    await expect(page.getByTestId('saturday-save')).toHaveText('Saved')
    await expect(page.getByTestId('saturday-calendar')).toBeVisible()

    // Saved, not just on screen: the same stops at the same times.
    await page.goto('/account/saturday')
    expect(await day(page)).toEqual(built)

    // The card on My Account shows the day.
    await page.goto('/account')
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'planned')
    await expect(page.getByTestId('plan-saturday-rows')).toContainText(built.times[0]!)

    // Remove the first stop: the next one moves up to the start, unsaved.
    await page.goto('/account/saturday')
    if (built.ids.length > 1) {
      await page.getByTestId('saturday-stop').first().getByRole('button', { name: /^Remove, / }).click()
      const after = await day(page)
      expect(after.ids).toEqual(built.ids.slice(1))
      expect(after.times[0]).not.toBe(built.times[1])
      await expect(page.getByTestId('saturday-unsaved')).toBeVisible()
    }

    await clearPlan(page)
    await page.goto('/account')
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'start')
  })

  test('Not This Week hides the card, Undo brings it back', async ({ page }) => {
    const card = page.getByTestId('plan-saturday')
    await card.getByRole('button', { name: /^Not This Week/ }).click()
    await expect(card).toHaveAttribute('data-state', 'hidden')
    await expect(card.getByText('Hidden Until Next Week.')).toBeVisible()

    // Saved: a fresh visit shows no card. This tab keeps its Undo.
    const other = await page.context().newPage()
    await other.goto('/account')
    await expect(other.getByTestId('account-refresh-owner')).toBeVisible()
    await expect(other.getByTestId('plan-saturday')).toHaveCount(0)
    await other.close()

    await card.getByRole('button', { name: 'Undo' }).click()
    await expect(card).toHaveAttribute('data-state', 'start')
    await page.reload()
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'start')
  })
})
