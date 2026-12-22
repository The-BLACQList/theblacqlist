import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Shop round 2, 2d: one order on its own page, order search, and every To
 * Ship packing slip at once.
 *
 * Hermetic: its own Growth page owned by the e2e owner, with two paid orders
 * written straight to the tables (no Stripe). One is To Ship, one shipped two
 * days ago. Orders go first in the cleanup, because seller_orders keeps the
 * page from a hard delete.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const newRef = () => `BQ-${Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * 32)]).join('')}`
const isoDate = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10)

const SHOPPER = `Ada Fixture${RUN_ID.replace(/[^a-z]/g, '')}`

let svc: SupabaseClient
let listingId: string
const orderIds: string[] = []
const parts: Record<'open' | 'sent', { id: string; ref: string }> = {
  open: { id: '', ref: '' },
  sent: { id: '', ref: '' },
}

test.beforeAll(async () => {
  svc = serviceClient()
  const { data: owned, error: ownedError } = await svc
    .from('listings')
    .select('owner_user_id')
    .eq('id', FIXTURE_OWNED_ID)
    .single()
  expect(ownedError, 'global-setup must provision the owned fixture listing').toBeNull()

  const { data: category } = await svc
    .from('categories')
    .select('id')
    .not('parent_id', 'is', null)
    .eq('is_active', true)
    .order('slug')
    .limit(1)
    .single()

  const { data: listing, error: listingError } = await svc
    .from('listings')
    .insert({
      name: `E2E Order Detail ${RUN_ID}`,
      slug: `e2e-order-detail-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
      category_id: (category as { id: string } | null)?.id ?? null,
      location_type: 'virtual',
      tagline: 'Fixture for the order detail spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  const fixtures = [
    { key: 'open', title: `Speckled Mug ${RUN_ID}`, qty: 2, unit: 1250, extra: { ship_by: isoDate(3) } },
    {
      key: 'sent',
      title: `Clay Bowl ${RUN_ID}`,
      qty: 1,
      unit: 3000,
      extra: {
        ship_by: isoDate(-3),
        fulfillment_status: 'shipped',
        shipped_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
        carrier: 'usps',
        tracking_number: '9400111899223197428490',
      },
    },
  ] as const

  for (const f of fixtures) {
    const ref = newRef()
    const items = f.qty * f.unit
    const { data: order, error: orderError } = await svc
      .from('orders')
      .insert({
        public_ref: ref,
        email: 'shopper@resend.dev',
        transfer_group: `e2e-${RUN_ID}-${f.key}`,
        items_cents: items,
        shipping_cents: 500,
        total_cents: items + 500,
        terms_version: 'e2e',
        status: 'paid',
        paid_at: new Date(Date.now() - 4 * 86_400_000).toISOString(),
        shipping_name: SHOPPER,
        shipping_address: { line1: '12 Oak St', city: 'Atlanta', state: 'GA', postal_code: '30303', country: 'US' },
      })
      .select('id')
      .single()
    expect(orderError, `fixture order insert failed: ${orderError?.message}`).toBeNull()
    const orderId = (order as { id: string }).id
    orderIds.push(orderId)

    const fee = Math.round(items * 0.05)
    const { data: part, error: partError } = await svc
      .from('seller_orders')
      .insert({
        order_id: orderId,
        listing_id: listingId,
        items_cents: items,
        shipping_cents: 500,
        fee_bps: 500,
        fee_cents: fee,
        transfer_amount_cents: items + 500 - fee,
        ...f.extra,
      })
      .select('id')
      .single()
    expect(partError, `fixture seller order insert failed: ${partError?.message}`).toBeNull()
    parts[f.key] = { id: (part as { id: string }).id, ref }

    const { error: itemError } = await svc.from('order_items').insert({
      order_id: orderId,
      seller_order_id: parts[f.key].id,
      title: f.title,
      unit_price_cents: f.unit,
      quantity: f.qty,
      product_kind: 'physical',
    })
    expect(itemError, `fixture order item insert failed: ${itemError?.message}`).toBeNull()
  }
})

test.afterAll(async () => {
  if (orderIds.length) await svc.from('orders').delete().in('id', orderIds)
  if (listingId) await svc.from('listings').delete().eq('id', listingId)
})

const ordersUrl = (extra: Record<string, string> = {}) =>
  `/dashboard/orders?${new URLSearchParams({ listing: listingId, ...extra })}`

test.describe('seller order detail', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
  })

  test('an order opens its own page with items, ship-to, steps and money', async ({ page }) => {
    await page.goto(ordersUrl())
    await page.getByTestId('order-open').filter({ hasText: parts.open.ref }).click()
    // The first visit compiles the order page on a dev server, which can pass 5 s.
    await expect(page).toHaveURL(new RegExp(`/dashboard/orders/${parts.open.id}$`), { timeout: 30_000 })

    const detail = page.getByTestId('order-detail')
    await expect(detail.getByRole('heading', { level: 1 })).toHaveText(`Order ${parts.open.ref}`)
    await expect(detail.getByTestId('order-items')).toContainText(`2 × Speckled Mug ${RUN_ID}`)
    await expect(detail.getByTestId('order-items')).toContainText('$25.00')
    await expect(detail.getByTestId('order-ship-to')).toContainText(SHOPPER)
    await expect(detail.getByTestId('order-ship-to')).toContainText('Atlanta, GA 30303')
    // The fee line names its base, items plus shipping, at the order's own rate (vetting piece 4).
    await expect(detail.getByTestId('order-money')).toContainText(/The BLACQList Fee(: 5% of \$30\.00|, 5%)/)
    await expect(detail.getByTestId('order-fee-hint')).toContainText('5% of items and shipping, never tax')
    await expect(detail.locator('[data-step="placed"]')).toHaveAttribute('data-done', 'true')
    await expect(detail.locator('[data-step="shipped"]')).toHaveAttribute('data-done', 'false')
    await expect(detail.getByTestId('mark-shipped-form')).toBeVisible()
    // Piece 4 note 4: the seller sees that Mark Shipped emails the shopper.
    await expect(detail.getByTestId('mark-shipped-form-note')).toHaveText(
      /^(Clicking|Choosing) Mark Shipped emails the shopper your carrier and tracking number\.$/
    )
    await expect(detail.getByTestId('mark-shipped-form-submit')).toHaveAccessibleDescription(
      /Mark Shipped emails the shopper your carrier and tracking number/
    )
    await expect(detail.getByTestId('order-slip')).toHaveAttribute('href', `/packing-slip/${parts.open.id}`)
    await expect(detail.getByTestId('order-no-thread')).toBeVisible()

    await page.goto(`/dashboard/orders/${parts.sent.id}`)
    await expect(page.getByTestId('order-status')).toHaveText('Shipped')
    await expect(page.locator('[data-step="shipped"]')).toHaveAttribute('data-done', 'true')
    await expect(page.getByTestId('order-detail')).toContainText('9400111899223197428490')
    await expect(page.getByTestId('mark-shipped-form')).toHaveCount(0)
  })

  test('search finds an order by number, item or name', async ({ page }) => {
    await page.goto(ordersUrl({ q: parts.open.ref.toLowerCase() }))
    await expect(page.getByTestId('order-part')).toHaveCount(1)
    // In the signed-in refresh (ticket 430) the list opens Mark Shipped in place.
    const openForm = page.getByTestId('order-part').locator('button[aria-expanded="false"]').first()
    if ((await openForm.count()) > 0) await openForm.click()
    await expect(page.getByTestId('mark-shipped-form-note')).toBeVisible()
    await expect(page.getByTestId('orders-search-note')).toContainText('1 Order Matches')

    await page.goto(ordersUrl({ tab: 'shipped' }))
    await page.locator('#orders-q').fill('clay bowl')
    await page.locator('#orders-q').press('Enter')
    await expect(page).toHaveURL(/q=clay/)
    await expect(page.getByTestId('order-part')).toHaveCount(1)
    await expect(page.getByTestId('order-open')).toHaveText(`Order ${parts.sent.ref}`)

    await page.goto(ordersUrl({ q: SHOPPER.toLowerCase() }))
    await expect(page.getByTestId('order-part')).toHaveCount(1)

    await page.goto(ordersUrl({ q: 'no such order zz' }))
    await expect(page.getByTestId('orders-empty')).toContainText('No Orders Match That Search')
  })

  test('To Ship prints every packing slip at once', async ({ page }) => {
    await page.goto(ordersUrl())
    await expect(page.getByTestId('orders-print-slips')).toHaveText('Print 1 Packing Slip')
    await page.goto(`/packing-slip/batch?listing=${listingId}`)
    await expect(page.getByTestId('packing-slips-count')).toContainText('1 Packing Slip')
    await expect(page.getByTestId('packing-slip-one')).toHaveCount(1)
    await expect(page.getByTestId('packing-slip-one')).toContainText(parts.open.ref)
    await expect(page.getByTestId('packing-slip-one')).toContainText(SHOPPER)
    await expect(page.getByTestId('packing-slip-one')).not.toContainText('$')
    // Piece 4: the slip prints bare. No site header, footer or Ask Cue, and
    // a Back link plus Print sit above it on screen.
    await expect(page.locator('footer')).toHaveCount(0)
    await expect(page.locator('header.fixed')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ask Cue' })).toHaveCount(0)
    await expect(page.getByTestId('slip-back')).toHaveAttribute('href', `/dashboard/orders?listing=${listingId}`)

    await page.goto(`/packing-slip/${parts.open.id}`)
    await expect(page.getByTestId('packing-slip')).toContainText(parts.open.ref)
    // Look A, Plain Slip: the shop leads, The BLACQList sits small at the foot.
    await expect(page.getByTestId('slip-sold-on')).toHaveText('Sold on The BLACQList')
    await expect(page.locator('footer')).toHaveCount(0)
    await expect(page.getByTestId('slip-back')).toHaveAttribute('href', `/dashboard/orders/${parts.open.id}`)
    await expect(page.getByRole('button', { name: 'Print' })).toBeVisible()
  })

  // Last: it moves the open order out of To Ship, which the tests above use.
  test('Mark Shipped shows it is working, then a notice once shipped', async ({ page }) => {
    await page.goto(`/dashboard/orders/${parts.open.id}`)
    const form = page.getByTestId('mark-shipped-form')
    await form.locator('select[name="carrier"]').selectOption('usps')
    await form.locator('input[name="tracking"]').fill('9400111899223197428491')

    // Hold the action's POST so the working state is on screen long enough to see.
    let release: () => void = () => {}
    const held = new Promise<void>((r) => (release = r))
    await page.route(`**/dashboard/orders/${parts.open.id}*`, async (route) => {
      if (route.request().method() === 'POST') await held
      await route.continue()
    })

    await page.getByTestId('mark-shipped-form-submit').click()
    await expect(page.getByTestId('mark-shipped-form-submit')).toHaveText('Marking Shipped')
    await expect(page.getByTestId('mark-shipped-form-submit')).toBeDisabled()
    await expect(form.locator('input[name="tracking"]')).toBeDisabled()
    release()

    await expect(page.getByTestId('order-done-notice')).toHaveText(
      'Marked Shipped. We Emailed the Shopper the Tracking Number.'
    )
    await expect(page).toHaveURL(/done=shipped/)
    await expect(page.getByTestId('order-status')).toHaveText('Shipped')
    await expect(page.getByTestId('mark-shipped-form')).toHaveCount(0)

    await page.getByRole('button', { name: 'Dismiss' }).click()
    await expect(page.getByTestId('order-done-notice')).toHaveCount(0)
    await expect(page).not.toHaveURL(/done=/)
  })
})
