import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsAdmin } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * Admin Shop cases: deciding a case leaves a notice on the page.
 *
 * The decided card leaves the To Decide list as soon as the page revalidates,
 * so the notice is the only sign the decision went through.
 *
 * Hermetic: its own page owned by the e2e owner, one paid and shipped order
 * written straight to the tables (no Stripe), and a Not Received case sent to
 * us. No Refund never touches Stripe. The case goes first in the cleanup, then
 * the order, then the page.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const REF = `BQ-${Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * 32)]).join('')}`
const DAY = 86_400_000

let svc: SupabaseClient
let listingId = ''
let orderId = ''
let caseId = ''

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
      name: `E2E Case Decide ${RUN_ID}`,
      slug: `e2e-case-decide-${RUN_ID}`,
      entity_type: 'business',
      tier: 'growth',
      status: 'published',
      owner_user_id: (owned as { owner_user_id: string }).owner_user_id,
      category_id: (category as { id: string } | null)?.id ?? null,
      location_type: 'virtual',
      tagline: 'Fixture for the admin case spec',
    })
    .select('id')
    .single()
  expect(listingError, `fixture listing insert failed: ${listingError?.message}`).toBeNull()
  listingId = (listing as { id: string }).id

  const { data: order, error: orderError } = await svc
    .from('orders')
    .insert({
      public_ref: REF,
      email: 'shopper@resend.dev',
      transfer_group: `e2e-${RUN_ID}-case`,
      items_cents: 2000,
      shipping_cents: 500,
      total_cents: 2500,
      terms_version: 'e2e',
      status: 'paid',
      paid_at: new Date(Date.now() - 9 * DAY).toISOString(),
      shipping_name: 'Ada Fixture',
      shipping_address: { line1: '12 Oak St', city: 'Atlanta', state: 'GA', postal_code: '30303', country: 'US' },
    })
    .select('id')
    .single()
  expect(orderError, `fixture order insert failed: ${orderError?.message}`).toBeNull()
  orderId = (order as { id: string }).id

  const { data: part, error: partError } = await svc
    .from('seller_orders')
    .insert({
      order_id: orderId,
      listing_id: listingId,
      items_cents: 2000,
      shipping_cents: 500,
      fee_bps: 800,
      fee_cents: 200,
      transfer_amount_cents: 2300,
      fulfillment_status: 'shipped',
      shipped_at: new Date(Date.now() - 8 * DAY).toISOString(),
      carrier: 'usps',
      tracking_number: '9400111899223197428490',
    })
    .select('id')
    .single()
  expect(partError, `fixture seller order insert failed: ${partError?.message}`).toBeNull()
  const partId = (part as { id: string }).id

  const { error: itemError } = await svc.from('order_items').insert({
    order_id: orderId,
    seller_order_id: partId,
    title: `Clay Bowl ${RUN_ID}`,
    unit_price_cents: 2000,
    quantity: 1,
    product_kind: 'physical',
  })
  expect(itemError, `fixture order item insert failed: ${itemError?.message}`).toBeNull()

  const opened = new Date(Date.now() - 4 * DAY)
  const { data: newCase, error: caseError } = await svc.rpc('open_order_case', {
    p_seller_order_id: partId,
    p_kind: 'not_received',
    p_note: 'Tracking has not moved in a week. Fixture case.',
    p_photos: [],
    p_respond_by: new Date(opened.getTime() + 2 * DAY).toISOString(),
  })
  expect(caseError, `fixture case failed: ${caseError?.message}`).toBeNull()
  caseId = newCase as string
  const { error: escalateError } = await svc
    .from('order_cases')
    .update({ created_at: opened.toISOString(), escalated_at: new Date().toISOString() })
    .eq('id', caseId)
  expect(escalateError, `fixture escalate failed: ${escalateError?.message}`).toBeNull()
})

test.afterAll(async () => {
  if (caseId) {
    await svc.from('moderation_queue').delete().eq('entity_type', 'order_case').eq('entity_id', caseId)
    await svc.from('order_cases').delete().eq('id', caseId)
  }
  if (orderId) await svc.from('orders').delete().eq('id', orderId)
  if (listingId) await svc.from('listings').delete().eq('id', listingId)
})

test('deciding a case shows a notice after the card leaves', async ({ page }) => {
  await loginAsAdmin(page)
  page.on('dialog', (d) => d.accept())
  await page.goto('/admin/marketplace/cases')

  const card = page.locator(`#case-${caseId}`)
  await expect(card).toContainText(REF)
  const form = card.getByTestId('decide-case-form')
  await form.getByLabel('No Refund').check()
  await form.locator('textarea[name=note]').fill('Tracking shows delivered to the address on the order. Fixture decision.')
  await form.getByRole('button', { name: 'Close Without a Refund' }).click()

  await expect(page.getByTestId('case-flash')).toHaveText('Closed. Both Sides Were Emailed.')
  await expect(card).toHaveCount(0)

  const { data: after } = await svc.from('order_cases').select('status').eq('id', caseId).single()
  expect((after as { status: string }).status).toBe('resolved_no_refund')
})
