import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import Stripe from 'stripe'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Ticket 224: Sell in the Shop (/dashboard/sell).
 *
 *   1. A Growth page signs the Seller Agreement, saves shipping and a return
 *      policy, and Set Up Payouts With Stripe lands on Stripe's hosted
 *      onboarding with a test-mode account paid weekly on Monday.
 *   2. A Starter page gets the upgrade card, not the steps.
 *
 * Stripe's hosted forms are not driven here: finishing them (charges and
 * payouts on) is a manual test-mode check in the ticket.
 *
 * Hermetic: it makes its own pages owned by the e2e owner and deletes them
 * after (seller_accounts and shipping profiles cascade), and deletes the
 * test-mode Stripe account it made. Test mode only: it skips on a live key.
 *
 * playwright.config.ts turns FEATURE_CART and FEATURE_MARKETPLACE_OPEN on.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY ?? ''
const TEST_KEY = /^(sk|rk)_test_/.test(STRIPE_KEY)
const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

let svc: SupabaseClient
const listingIds: { growth?: string; starter?: string } = {}

test.beforeAll(async () => {
  svc = serviceClient()
  const { data: owned, error: ownedError } = await svc.from('listings').select('owner_user_id').eq('id', FIXTURE_OWNED_ID).single()
  expect(ownedError, 'global-setup must provision the owned fixture listing').toBeNull()
  const ownerId = (owned as { owner_user_id: string }).owner_user_id

  const { data: category } = await svc
    .from('categories')
    .select('id')
    .not('parent_id', 'is', null)
    .eq('is_active', true)
    .order('slug')
    .limit(1)
    .single()

  for (const tier of ['growth', 'starter'] as const) {
    const { data, error } = await svc
      .from('listings')
      .insert({
        name: `E2E Sell ${tier} ${RUN_ID}`,
        slug: `e2e-sell-${tier}-${RUN_ID}`,
        entity_type: 'business',
        tier,
        status: 'published',
        owner_user_id: ownerId,
        category_id: (category as { id: string }).id,
        location_type: 'virtual',
        tagline: 'Fixture for the seller onboarding spec',
      })
      .select('id')
      .single()
    expect(error, `fixture listing insert failed: ${error?.message}`).toBeNull()
    listingIds[tier] = (data as { id: string }).id
  }
})

test.afterAll(async () => {
  const ids = Object.values(listingIds).filter((x): x is string => !!x)
  if (ids.length === 0) return
  const { data: accounts } = await svc.from('seller_accounts').select('stripe_account_id').in('listing_id', ids)
  if (TEST_KEY) {
    const stripe = new Stripe(STRIPE_KEY)
    for (const a of (accounts ?? []) as { stripe_account_id: string | null }[]) {
      if (a.stripe_account_id) await stripe.accounts.del(a.stripe_account_id).catch(() => {})
    }
  }
  await svc.from('listings').delete().in('id', ids)
})

test.describe('sell in the shop', () => {
  test.describe.configure({ mode: 'serial' })

  test('a Growth page signs, sets shipping and returns, and goes to Stripe', async ({ page }) => {
    test.skip(!TEST_KEY, 'needs a Stripe test key')
    test.setTimeout(120_000)
    await loginAsOwner(page)
    await page.goto(`/dashboard/sell?listing=${listingIds.growth}`)
    expect(page.url(), 'the cart and marketplace flags must be on').toContain('/dashboard/sell')

    await expect(page.getByTestId('sell-progress')).toHaveText('0 of 5 Done')
    await expect(page.getByTestId('seller-agreement-text')).toContainText('BLACQList, LLC')
    await expect(page.getByTestId('sell-agreement-draft')).toBeVisible()
    const step = (key: string) => page.locator(`[data-sell-step="${key}"]`)

    // 1. Agreement.
    const agreement = page.getByTestId('sell-agreement-form')
    await agreement.getByRole('checkbox').check()
    await agreement.getByRole('button', { name: 'Accept and Continue' }).click()
    await expect(step('agreement')).toHaveAttribute('data-sell-state', 'done')
    await expect(page.getByTestId('sell-progress')).toHaveText('1 of 5 Done')

    // 3. Shipping. Payouts is the open step now, so the later ones are folded.
    await expect(step('shipping').locator('details')).not.toHaveAttribute('open', '')
    await page.getByTestId('sell-step-toggle-shipping').click()
    const shipping = page.getByTestId('sell-shipping-form')
    await shipping.locator('input[name="base"]').fill('6')
    await shipping.getByRole('button', { name: 'Save Shipping' }).click()
    await expect(step('shipping')).toHaveAttribute('data-sell-state', 'done')

    // 4. Returns.
    await page.getByTestId('sell-step-toggle-returns').click()
    const returns = page.getByTestId('sell-returns-form')
    await returns.locator('input[value="30_days"]').check()
    await returns.getByRole('button', { name: 'Save Return Policy' }).click()
    await expect(step('returns')).toHaveAttribute('data-sell-state', 'done')
    await expect(page.getByTestId('sell-progress')).toHaveText('3 of 5 Done')

    const { data: row } = await svc
      .from('seller_accounts')
      .select('agreement_version, agreement_accepted_at, return_policy, stripe_account_id')
      .eq('listing_id', listingIds.growth!)
      .single()
    expect(row).toMatchObject({ return_policy: '30_days', stripe_account_id: null })
    expect((row as { agreement_version: string }).agreement_version).toMatch(/^draft-/)

    // The done steps fold; payouts stays open.
    await expect(step('shipping').locator('details')).not.toHaveAttribute('open', '')
    await expect(step('payouts').locator('details')).toHaveAttribute('open', '')

    // 2. Payouts with Stripe: the hosted onboarding opens.
    await page.getByTestId('sell-payouts-form').getByRole('button', { name: 'Set Up Payouts With Stripe' }).click()
    await page.waitForURL(/^https:\/\/connect\.stripe\.com\//, { timeout: 45_000 })

    const { data: after } = await svc.from('seller_accounts').select('stripe_account_id').eq('listing_id', listingIds.growth!).single()
    const accountId = (after as { stripe_account_id: string | null }).stripe_account_id
    expect(accountId).toMatch(/^acct_/)
    const account = await new Stripe(STRIPE_KEY).accounts.retrieve(accountId!)
    expect(account.settings?.payouts?.schedule).toMatchObject({ interval: 'weekly', weekly_anchor: 'monday' })
    expect(account.controller?.stripe_dashboard?.type).toBe('express')
    expect(account.metadata?.listing_id).toBe(listingIds.growth)
  })

  test('a Starter page gets the upgrade card', async ({ page }) => {
    await loginAsOwner(page)
    await page.goto(`/dashboard/sell?listing=${listingIds.starter}`)
    const card = page.getByTestId('sell-upgrade')
    await expect(card).toContainText('Selling in the Shop Starts on Growth')
    await expect(card.getByRole('link', { name: 'See Plans' })).toHaveAttribute('href', `/dashboard/upgrade?page=${listingIds.starter}`)
    await expect(page.locator('[data-sell-step]')).toHaveCount(0)
  })
})
