import { test, expect } from '@playwright/test'
import { loginAsOwner } from './helpers/auth'

/**
 * Ticket 412 (My Account round 3, owners, Blend 1). Needs FEATURE_ACCOUNT_REFRESH
 * on the server; skipped where the old owner page shows. The card shows the page
 * picked in the menu (the owner may run several), so names come from the page.
 * Walks whichever cover state that page has (photo or none): the unit tests
 * render both.
 */
test.describe('owner page, Blend 1 (412)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/account')
    test.skip((await page.getByTestId('account-refresh-owner').count()) === 0, 'FEATURE_ACCOUNT_REFRESH is off')
  })

  test('greeting, cover card, Then, When You Have Time, rows', async ({ page }) => {
    await expect(page.getByTestId('owner-note')).toBeVisible()

    const card = page.getByTestId('owner-cover-card')
    const name = (await card.getByRole('heading', { level: 2 }).first().innerText()).trim()
    expect(name.length).toBeGreaterThan(0)
    if ((await card.getAttribute('data-cover')) === 'none') {
      await expect(card.getByText('No Cover Photo Yet')).toBeVisible()
      await expect(card.getByRole('progressbar', { name: 'Your Page' })).toBeVisible()
      await expect(card.getByRole('link', { name: `Add a Cover Photo, ${name}` })).toHaveAttribute(
        'href',
        /^\/dashboard\/pages\/[0-9a-f-]+\/edit#photos$/
      )
    } else {
      await expect(card.locator('img').first()).toBeVisible()
    }

    const one = page.getByTestId('one-thing-today')
    await expect(one.getByText(`One Thing Today · ${name}`)).toBeVisible()
    await one.getByText('Why This Tip?').click()
    await expect(one.getByText(/We pick one thing a day/)).toBeVisible()

    const then = page.getByTestId('then-when')
    await expect(then.getByRole('heading', { level: 2, name: 'Then, When You Have Time' })).toBeVisible()
    await expect(then.getByText("That's everything for today.")).toBeVisible()
    // Every open to-do is a link into the editor (founder 12-19).
    const todos = then.getByTestId('page-todos-open').getByRole('link')
    // Not overwhelming (founder 12-20): at most 3 out, the rest fold away.
    expect(await todos.count()).toBeLessThanOrEqual(3)
    for (const href of await todos.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      expect(href).toMatch(/^\/dashboard\/pages\/[0-9a-f-]+\/edit/)
    }

    const rows = page.getByTestId('account-rows')
    await expect(rows.getByRole('link').first()).toContainText('Business Home')
  })

  test('This Week vs Last hides and comes back', async ({ page }) => {
    const card = page.getByTestId('owner-cover-card')
    await expect(card.getByTestId('week-vs-last')).toBeVisible()
    await card.getByRole('button', { name: 'Hide These Numbers' }).click()
    await expect(card.getByTestId('week-vs-last')).toHaveCount(0)
    await expect(page.getByTestId('owner-note')).not.toContainText('Good Week')
    await card.getByRole('button', { name: 'Show This Week vs Last' }).click()
    await expect(card.getByTestId('week-vs-last')).toBeVisible()
  })
})
