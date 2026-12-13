'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'

import {
  LISTING_REPORT_QUEUE_TYPE,
  REPORT_NOTE_MAX,
  countingReporterKeys,
  isListingReportReason,
  reportCountsToHide,
  reportsHide,
} from '@/lib/marketplace/moderation'
import { PURCHASABLE_PRODUCTS_VIEW, isShopSelling } from '@/lib/marketplace/purchasable'
import { checkRateLimit, getClientIp, hashRateLimitKey } from '@/lib/security/rate-limit'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Report This Listing, on a Shop product (ticket 223)
// =============================================================================
// Any shopper can report a product, signed in or not: a shopper who spots a
// fake should not need an account first. The rate limit (per account, or per
// IP when signed out) stands in for a login.
//
// Each report is a moderation_queue row, queue_type 'listing_report'. The
// reporter is kept only as a salted hash (reporter_key) so the same person
// reporting twice counts once. When 3 different reporters have open reports on
// a product, it is hidden (hidden_reason 'reports') until an admin looks:
// Dismiss Reports brings it back, Uphold Report takes it down with a strike.
//
// Shop sweep M7: only reporters signed in to an account at least 7 days old
// count towards those 3 (details.counts). A signed-out or brand-new report
// still goes in the queue for a person to read; it just can't hide the
// product on its own.
// =============================================================================

export type ReportListingResult = { ok: true } | { ok: false; error: string }

const RATE_LIMIT = 10
const RATE_WINDOW_SECONDS = 60 * 60
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_FOUND = 'That product could not be found.'

export async function reportListingAction(input: {
  productId: string
  reason: string
  note?: string | null
}): Promise<ReportListingResult> {
  if (!isShopSelling()) return { ok: false, error: NOT_FOUND }

  const productId = String(input?.productId ?? '').trim()
  if (!UUID.test(productId)) return { ok: false, error: NOT_FOUND }
  if (!isListingReportReason(input.reason)) return { ok: false, error: 'Pick a reason.' }
  const note = input.note?.toString().trim() || null
  if (note && note.length > REPORT_NOTE_MAX) {
    return { ok: false, error: `Keep the note to ${REPORT_NOTE_MAX} characters or fewer.` }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const identifier = user ? `user:${user.id}` : `ip:${getClientIp(await headers())}`

  const allowed = await checkRateLimit({
    bucket: 'listing_report',
    identifier,
    limit: RATE_LIMIT,
    windowSeconds: RATE_WINDOW_SECONDS,
  })
  if (!allowed) return { ok: false, error: 'You have sent a few reports already. Give it a while and try again.' }

  const service = createServiceClient()
  // Only a product a shopper can see can be reported.
  const { data: product } = await service
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select('id, global_slug')
    .eq('id', productId)
    .maybeSingle()
  if (!product?.id) return { ok: false, error: NOT_FOUND }

  const reporterKey = hashRateLimitKey(identifier)
  const { data: open } = await service
    .from('moderation_queue')
    .select('id, details')
    .eq('queue_type', LISTING_REPORT_QUEUE_TYPE)
    .eq('entity_id', productId)
    .in('status', ['pending', 'assigned'])
  const openRows = open ?? []
  const reporters = new Set(
    openRows.map((r) => (r.details as { reporter_key?: unknown } | null)?.reporter_key).filter(Boolean)
  )
  // One open report per person per product: a second tap says thanks again.
  if (reporters.has(reporterKey)) return { ok: true }
  const counts = Boolean(user) && reportCountsToHide(user?.created_at, new Date())

  const { error } = await service.from('moderation_queue').insert({
    entity_id: productId,
    entity_type: 'product',
    queue_type: LISTING_REPORT_QUEUE_TYPE,
    status: 'pending',
    priority: 1,
    details: { reason: input.reason, note, reporter_key: reporterKey, signed_in: Boolean(user), counts },
    submitted_by: user?.id ?? null,
  })
  if (error) return { ok: false, error: 'We could not send your report. Please try again.' }

  if (!counts) return { ok: true }
  const counting = countingReporterKeys(openRows.map((r) => r.details))
  counting.add(reporterKey)
  if (reportsHide(counting.size)) {
    // Only hides a product that isn't hidden already (the pair CHECK keeps
    // hidden_at and hidden_reason together).
    await service
      .from('marketplace_products')
      .update({ hidden_at: new Date().toISOString(), hidden_reason: 'reports' })
      .eq('id', productId)
      .is('hidden_at', null)
    if (product.global_slug) revalidatePath(`/marketplace/products/${product.global_slug}`)
    revalidatePath('/marketplace/products')
    revalidatePath('/marketplace', 'layout')
  }
  return { ok: true }
}
