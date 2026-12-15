import { createHmac } from 'node:crypto'

import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { loginAsOwner } from './helpers/auth'
import { FIXTURE_OWNED_ID } from './helpers/fixtures'

/**
 * The habit features, end to end (habit plan B1 and B6, tickets 361 and 369).
 * Needs FEATURE_HABITS on; playwright.config.ts opens it for the server it starts.
 *
 *   1. The Weekly Edit switch on /account/notifications starts off, saves when
 *      flipped (with the browser's time zone), survives a reload, and turns off.
 *   2. A one-click unsubscribe with a forged token is refused and changes
 *      nothing. A real one turns that switch off; it skips where the test env
 *      has no EMAIL_PREFS_SECRET (CI).
 *   3. A habit email link only lands on a path on this site.
 *
 * Hermetic: the e2e owner's notification_prefs row is saved first and put back
 * after, exactly as it was. No email is sent: the cron is never called.
 */

function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, key, { auth: { persistSession: false } })
}

let svc: SupabaseClient
let ownerId: string
let savedRow: Record<string, unknown> | null = null

async function prefsRow(): Promise<Record<string, unknown> | null> {
  const { data, error } = await svc.from('notification_prefs').select('*').eq('user_id', ownerId).maybeSingle()
  if (error) throw new Error(`notification_prefs read failed: ${error.message}`)
  return data as Record<string, unknown> | null
}

test.beforeAll(async () => {
  svc = serviceClient()
  const { data: owned, error } = await svc
    .from('listings')
    .select('owner_user_id')
    .eq('id', FIXTURE_OWNED_ID)
    .single()
  if (error || !owned) throw new Error(`fixture listing read failed: ${error?.message}`)
  ownerId = (owned as { owner_user_id: string }).owner_user_id

  savedRow = await prefsRow()
  // Start from a member who has never touched a switch.
  const { error: delError } = await svc.from('notification_prefs').delete().eq('user_id', ownerId)
  if (delError) throw new Error(`notification_prefs reset failed: ${delError.message}`)
})

test.afterAll(async () => {
  await svc.from('notification_prefs').delete().eq('user_id', ownerId)
  if (savedRow) {
    const { error } = await svc.from('notification_prefs').insert(savedRow)
    if (error) throw new Error(`notification_prefs restore failed: ${error.message}`)
  }
})

test.describe('habit features', () => {
  test.describe.configure({ mode: 'serial' })

  test('the Weekly Edit switch starts off, saves, and turns off', async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/account/notifications')
    await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible()

    const weekly = page.getByRole('switch', { name: 'The Weekly Edit' })
    await expect(weekly).not.toBeChecked()

    await weekly.check()
    await expect(page.getByText('Saved.')).toBeVisible()
    await expect.poll(async () => (await prefsRow())?.weekly_edit).toBe(true)
    const row = await prefsRow()
    expect(typeof row?.timezone).toBe('string')
    // Every other habit email stays off.
    for (const pref of ['owner_weekly', 'list_alerts', 'back_in_stock', 'business_replied', 'reorder']) {
      expect(row?.[pref]).toBe(false)
    }

    await page.reload()
    await expect(page.getByRole('switch', { name: 'The Weekly Edit' })).toBeChecked()

    await page.getByRole('switch', { name: 'The Weekly Edit' }).uncheck()
    await expect(page.getByText('Saved.')).toBeVisible()
    await expect.poll(async () => (await prefsRow())?.weekly_edit).toBe(false)
  })

  test('a forged one-click unsubscribe is refused and changes nothing', async ({ request }) => {
    await svc.from('notification_prefs').update({ weekly_edit: true }).eq('user_id', ownerId)

    const res = await request.post(`/api/email/unsubscribe?u=${ownerId}&k=weekly_edit&t=forged`, {
      form: { 'List-Unsubscribe': 'One-Click' },
      maxRedirects: 0,
    })
    expect(res.status()).toBe(404)
    expect((await prefsRow())?.weekly_edit).toBe(true)
  })

  test('a real one-click unsubscribe turns that switch off', async ({ request }) => {
    const secret = process.env.EMAIL_PREFS_SECRET?.trim() ?? ''
    test.skip(secret.length < 32, 'EMAIL_PREFS_SECRET is not set for this run')
    await svc.from('notification_prefs').update({ weekly_edit: true, list_alerts: true }).eq('user_id', ownerId)

    // Same token as lib/notify/token.ts, which is server-only.
    const token = createHmac('sha256', secret)
      .update(`bq-email-prefs:v1:${ownerId.toLowerCase()}:weekly_edit`)
      .digest('base64url')
      .slice(0, 32)
    const res = await request.post(`/api/email/unsubscribe?u=${ownerId}&k=weekly_edit&t=${token}`, {
      form: { 'List-Unsubscribe': 'One-Click' },
      maxRedirects: 0,
    })
    expect(res.status()).toBe(200)
    const row = await prefsRow()
    expect(row?.weekly_edit).toBe(false)
    // Only that one switch.
    expect(row?.list_alerts).toBe(true)
  })

  test('a habit email link only lands on this site', async ({ request }) => {
    const onSite = await request.get(`/api/email/go?to=${encodeURIComponent('/account/lists?utm_source=email')}&k=weekly_edit`, {
      maxRedirects: 0,
    })
    expect(onSite.status()).toBe(303)
    expect(new URL(onSite.headers()['location']!).pathname).toBe('/account/lists')

    const offSite = await request.get(`/api/email/go?to=${encodeURIComponent('//evil.example')}&k=weekly_edit`, {
      maxRedirects: 0,
    })
    expect(offSite.status()).toBe(303)
    const landed = new URL(offSite.headers()['location']!)
    expect(landed.host).not.toBe('evil.example')
    expect(landed.pathname).toBe('/')
  })
})
