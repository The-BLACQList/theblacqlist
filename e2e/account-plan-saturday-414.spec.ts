import { test, expect, type Page } from '@playwright/test'
import { loginAsOwner } from './helpers/auth'

/**
 * Ticket 414 (My Account round 3, G0): Plan Your Saturday. Needs
 * FEATURE_ACCOUNT_REFRESH and the saturday_plans migration; skipped where the
 * card doesn't show (flag off, or no saved or picked place to go this Saturday). The owner page
 * carries the card too. A plan that was there at the start is put back.
 */

async function toPick(page: Page): Promise<string | null> {
  const card = page.getByTestId('plan-saturday')
  if ((await card.getAttribute('data-state')) !== 'planned') return null
  const heading = (await card.getByRole('heading', { level: 2 }).textContent()) ?? ''
  await card.getByRole('button', { name: 'Change Plan' }).click()
  await expect(card).toHaveAttribute('data-state', 'pick')
  return heading.replace(/^Saturday at /, '')
}

async function putBack(page: Page, name: string | null) {
  if (!name) return
  const card = page.getByTestId('plan-saturday')
  const option = card.getByTestId('plan-saturday-option').filter({ hasText: name })
  if ((await option.count()) === 0) return
  await option.getByRole('radio').check()
  await card.getByRole('button', { name: 'Add to Saturday' }).click()
  await expect(card).toHaveAttribute('data-state', 'planned')
}

test.describe('Plan Your Saturday (414)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/account')
    test.skip((await page.getByTestId('account-refresh-owner').count()) === 0, 'FEATURE_ACCOUNT_REFRESH is off')
    test.skip((await page.getByTestId('plan-saturday').count()) === 0, 'no Plan Your Saturday card on this account')
  })

  test('a plan is saved, kept on reload and changed', async ({ page }) => {
    const before = await toPick(page)
    const card = page.getByTestId('plan-saturday')
    await expect(card.getByText(/^Plan Your Saturday · [A-Z][a-z]{2} \d{1,2}$/)).toBeVisible()
    const options = card.getByTestId('plan-saturday-option')
    expect(await options.count()).toBeGreaterThan(0)
    expect(await options.count()).toBeLessThanOrEqual(3)
    await expect(options.first()).toContainText(/Open (All Day|\d{1,2}(:\d\d)? [AP]M to \d{1,2}(:\d\d)? [AP]M)|Hours Not Listed · Check Before You Go/)

    const target = options.last()
    const name = (await target.locator('span.truncate').textContent())!.trim()
    await target.getByRole('radio').check()
    await card.getByRole('button', { name: 'Add to Saturday' }).click()
    await expect(card).toHaveAttribute('data-state', 'planned')
    await expect(card.getByRole('heading', { level: 2 })).toHaveText(`Saturday at ${name}`)
    await expect(card.getByTestId('plan-saturday-fine')).toContainText('Your plan stays private.')

    // Saved, not just on screen.
    await page.reload()
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'planned')
    await expect(page.getByTestId('plan-saturday').getByRole('heading', { level: 2 })).toHaveText(`Saturday at ${name}`)

    await page.getByTestId('plan-saturday').getByRole('button', { name: 'Change Plan' }).click()
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'pick')
    await page.reload()
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'pick')

    await putBack(page, before)
  })

  test('Not This Week hides the card, Undo brings it back', async ({ page }) => {
    const before = await toPick(page)
    const card = page.getByTestId('plan-saturday')
    await card.getByRole('button', { name: 'Not This Week' }).click()
    await expect(card).toHaveAttribute('data-state', 'hidden')
    await expect(card.getByText('Hidden Until Next Week.')).toBeVisible()

    // Saved: a fresh visit shows no card. This tab keeps its Undo.
    const other = await page.context().newPage()
    await other.goto('/account')
    await expect(other.getByTestId('account-refresh-owner')).toBeVisible()
    await expect(other.getByTestId('plan-saturday')).toHaveCount(0)
    await other.close()

    await card.getByRole('button', { name: 'Undo' }).click()
    await expect(card).toHaveAttribute('data-state', 'pick')
    await page.reload()
    await expect(page.getByTestId('plan-saturday')).toHaveAttribute('data-state', 'pick')

    await putBack(page, before)
  })
})
