import { test, expect, type Page } from '@playwright/test'
import { loginAsOwner } from './helpers/auth'

/**
 * Ticket 414 (My Account round 3, G0; founder picks 12-20): Plan Your Day.
 * Needs FEATURE_ACCOUNT_REFRESH and the day_plans migration; skipped where the
 * planner can't build (flag off, nowhere to plan from) and on any date the
 * account already planned, so a real plan is never touched. Each test clears
 * the plan it made.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()
/** "6:30 PM" → minutes past midnight. */
const minutes = (t: string) => {
  const m = /^(\d{1,2}):(\d\d) ([AP]M)$/.exec(t.trim())
  if (!m) return NaN
  return ((Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0)) * 60 + Number(m[2])
}

async function day(page: Page): Promise<{ ids: string[]; times: string[] }> {
  const ids: string[] = []
  for (const s of await page.getByTestId('plan-stop').all()) ids.push((await s.getAttribute('data-place')) ?? '')
  const times = (await page.getByTestId('plan-stop-time').allTextContents()).map((t) => t.trim())
  return { ids, times }
}

/** Today in the member's zone, as the planner's month grid marks it. */
async function today(page: Page): Promise<string> {
  await page.goto('/account/plan')
  test.skip((await page.getByTestId('plan-from').count()) === 0, 'FEATURE_ACCOUNT_REFRESH is off or the planner did not load')
  return (await page.locator('[data-testid="plan-date-cell"][aria-current="date"]').getAttribute('data-date'))!
}

/** Opens a date; skips the test if the account already has a plan there. */
async function openFresh(page: Page, date: string) {
  await page.goto(`/account/plan?date=${date}`)
  test.skip((await page.getByTestId('plan-clear').count()) > 0, `this account already has a plan on ${date}`)
}

async function clearPlan(page: Page, date: string) {
  await page.goto(`/account/plan?date=${date}`)
  if ((await page.getByTestId('plan-clear').count()) === 0) return
  await page.getByTestId('plan-clear').click()
  await page.getByRole('button', { name: 'Yes, Clear It' }).click()
  await expect(page.getByTestId('plan-note')).toHaveText('Plan cleared.')
}

test.describe('Plan Your Day (414)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
  })

  test('a weekday evening is built from 5 PM, saved, kept on reload, with a calendar file and a route', async ({ page }) => {
    const t = await today(page)
    // A Tuesday to Thursday 3 to 9 days out: a weeknight, never this test's Saturday.
    const date = [3, 4, 5, 6, 7, 8, 9].map((n) => addDays(t, n)).find((d) => [2, 3, 4].includes(weekday(d)))!
    await openFresh(page, date)
    try {
      await page.locator('[data-testid="plan-window"][data-window="evening"]').click()
      await expect(page.getByTestId('plan-status')).toBeVisible()
      const build = page.getByTestId('plan-build')
      test.skip((await build.count()) === 0, 'nothing to plan from on this account')
      await build.click()

      const built = await day(page)
      test.skip(built.ids.length === 0, 'nothing open that evening')
      for (const time of built.times) {
        expect(minutes(time)).toBeGreaterThanOrEqual(17 * 60)
        expect(minutes(time)).toBeLessThan(22 * 60)
      }
      await expect(page.getByTestId('plan-unsaved')).toBeVisible()

      await page.getByTestId('plan-save').click()
      await expect(page.getByTestId('plan-save')).toHaveText('Saved')

      // Saved, not just on screen: the same stops at the same times.
      await page.reload()
      expect(await day(page)).toEqual(built)

      const ics = await page.request.get((await page.getByTestId('plan-calendar').getAttribute('href'))!)
      expect(ics.status()).toBe(200)
      expect(ics.headers()['content-type']).toContain('text/calendar')
      expect(await ics.text()).toContain('BEGIN:VEVENT')

      const route = page.getByTestId('plan-route').first()
      if ((await route.count()) > 0) await expect(route).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\//)

      // The card on My Account shows a plan.
      await page.goto('/account')
      const card = page.getByTestId('plan-day')
      if ((await card.count()) > 0) await expect(card).toHaveAttribute('data-state', 'planned')
    } finally {
      await clearPlan(page, date)
    }
  })

  test('a Saturday with a Busy time plans around it, and the calendar file says only "Busy"', async ({ page }) => {
    const t = await today(page)
    const date = [2, 3, 4, 5, 6, 7, 8].map((n) => addDays(t, n)).find((d) => weekday(d) === 6)!
    await openFresh(page, date)
    try {
      await page.locator('[data-testid="plan-window"][data-window="daytime"]').click()
      await page.getByTestId('plan-busy-add').click()
      await expect(page.getByTestId('plan-busy-row')).toHaveCount(1)
      // Focus moves to the new row's From.
      await expect(page.getByTestId('plan-busy-from').first()).toBeFocused()

      const build = page.getByTestId('plan-build')
      test.skip((await build.count()) === 0, 'nothing to plan from on this account')
      await build.click()
      const built = await day(page)
      test.skip(built.ids.length === 0, 'nothing open that Saturday')

      const band = page.getByTestId('plan-busy-band')
      await expect(band).toHaveCount(1)
      const label = (await band.getAttribute('aria-label'))!
      const [from, until] = label.replace(/, Busy$/, '').split(' to ').map(minutes) as [number, number]
      // No stop starts inside the Busy time.
      for (const time of built.times) expect(minutes(time) >= from && minutes(time) < until).toBe(false)

      await page.getByTestId('plan-save').click()
      await expect(page.getByTestId('plan-save')).toHaveText('Saved')
      await page.getByLabel('Include Busy Times').check()
      const href = (await page.getByTestId('plan-calendar').getAttribute('href'))!
      expect(href).toContain('busy=1')
      const ics = await (await page.request.get(href)).text()
      expect(ics).toContain('SUMMARY:Busy')
    } finally {
      await clearPlan(page, date)
    }
  })

  test('the card offers a day, Plan This Day builds it, and Hide This Card has an Undo', async ({ page }) => {
    await page.goto('/account')
    const card = page.getByTestId('plan-day')
    test.skip((await card.count()) === 0, 'no Plan Your Day card on this account')
    test.skip((await card.getAttribute('data-state')) !== 'start', 'this account already has a plan')

    const chip = page.getByTestId('plan-day-chip').first()
    await chip.click()
    const date = (await chip.getAttribute('data-date'))!
    await expect(page.getByTestId('plan-day-start')).toHaveAttribute('href', `/account/plan?date=${date}&build=1`)

    await page.getByTestId('plan-day-hide').click()
    await expect(card).toHaveAttribute('data-state', 'hidden')
    await expect(card.getByText(/^Hidden Until After /)).toBeVisible()
    await card.getByRole('button', { name: 'Undo' }).click()
    await expect(card).toHaveAttribute('data-state', 'start')
    await page.reload()
    await expect(page.getByTestId('plan-day')).toHaveAttribute('data-state', 'start')

    await page.getByTestId('plan-day-start').click()
    await expect(page).toHaveURL(new RegExp(`/account/plan\\?date=${date}&build=1$`))
    await expect(page.getByTestId('plan-from')).toBeVisible()
    // Built on arrival, nothing saved.
    if ((await page.getByTestId('plan-stop').count()) > 0) await expect(page.getByTestId('plan-unsaved')).toBeVisible()
  })

  test('the old Saturday address goes to Plan Your Day', async ({ page }) => {
    await page.goto('/account/saturday')
    await expect(page).toHaveURL(/\/account\/plan$/)
  })
})
