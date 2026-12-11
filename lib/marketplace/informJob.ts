// Ticket 224: the nightly INFORM job (app/api/cron/inform). For each seller:
//
//   1. Recount its paid sales from seller_orders (ticket 226): the trailing
//      12-month count and revenue, and whether any 12-month window in the
//      last 24 months reached 200 sales and $5,000 (lib/marketplace/inform.ts).
//   2. Take one step: not needed → needed (email), needed for 10 days →
//      paused (email), a year since the last check → needed again (email).
//
// seller_orders arrives with 226. Until then the recount is skipped and the
// time-based steps still run, so a status set by hand still moves on.
//
// A sale is a seller_orders row whose order was paid (refunded ones still
// count: the safer error) and whose fulfillment was not canceled. Its value is
// items plus shipping, before tax. 226 must keep these columns or change this
// loader with them.

import type { ReactElement } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

import { sendEmail } from '@/lib/email/resend'
import {
  INFORM_PAUSED_SUBJECT,
  INFORM_REQUIRED_SUBJECT,
  INFORM_YEARLY_SUBJECT,
  InformPausedEmail,
  InformRequiredEmail,
  InformYearlyEmail,
} from '@/lib/email/templates/shop-seller'
import {
  addMonths,
  informDueAt,
  informWindow,
  nextInformStep,
  type InformNotice,
  type InformSale,
  type InformStatus,
} from '@/lib/marketplace/inform'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import type { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

const PAGE = 1000
const PAID = ['paid', 'partially_refunded', 'refunded']
// Table not there yet (226): Postgres and PostgREST spell it differently.
const MISSING_TABLE = new Set(['42P01', 'PGRST205'])

export interface InformJobResult {
  sellers: number
  recounted: boolean
  required: number
  yearly: number
  suspended: number
  emailed: number
  failed: number
}

interface SaleRow {
  listing_id: string
  items_cents: number
  shipping_cents: number
  created_at: string
}

/** Paid sales per page over the last 24 months, or null before 226. */
export async function loadSales(service: Service, now: Date): Promise<Map<string, InformSale[]> | null> {
  // seller_orders isn't in the generated types until 226.
  const db = service as unknown as SupabaseClient
  const since = addMonths(now, -24).toISOString()
  const byListing = new Map<string, InformSale[]>()
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('seller_orders')
      .select('listing_id, items_cents, shipping_cents, created_at, orders!inner(status)')
      .gte('created_at', since)
      .neq('fulfillment_status', 'canceled')
      .in('orders.status', PAID)
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) {
      if (MISSING_TABLE.has(error.code ?? '')) return null
      throw new Error(`seller_orders read failed: ${error.message}`)
    }
    for (const r of (data ?? []) as unknown as SaleRow[]) {
      const list = byListing.get(r.listing_id) ?? []
      list.push({ at: new Date(r.created_at), cents: (r.items_cents ?? 0) + (r.shipping_cents ?? 0) })
      byListing.set(r.listing_id, list)
    }
    if (!data || data.length < PAGE) break
  }
  return byListing
}

interface AccountRow {
  listing_id: string
  inform_status: InformStatus
  inform_required_at: string | null
  inform_certified_at: string | null
}

async function notify(service: Service, listingId: string, notice: InformNotice, dueAt: Date | null): Promise<boolean> {
  const dueBy = dueAt ? formatNoticeDate(dueAt) : ''
  const pick: Record<InformNotice, [string, (shopName: string) => ReactElement]> = {
    required: [INFORM_REQUIRED_SUBJECT, (shopName) => InformRequiredEmail({ shopName, dueBy })],
    yearly: [INFORM_YEARLY_SUBJECT, (shopName) => InformYearlyEmail({ shopName, dueBy })],
    suspended: [INFORM_PAUSED_SUBJECT, (shopName) => InformPausedEmail({ shopName })],
  }
  const [subject, react] = pick[notice]
  try {
    const { email, shopName } = await sellerContact(service, listingId)
    if (!email) return false
    await sendEmail({ to: email, subject, react: react(shopName) })
    return true
  } catch (err) {
    console.error('[inform] email failed:', subject, err instanceof Error ? err.message : err)
    return false
  }
}

export async function runInformJob(service: Service, now = new Date()): Promise<InformJobResult> {
  const sales = await loadSales(service, now)
  const result: InformJobResult = {
    sellers: 0,
    recounted: sales !== null,
    required: 0,
    yearly: 0,
    suspended: 0,
    emailed: 0,
    failed: 0,
  }

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await service
      .from('seller_accounts')
      .select('listing_id, inform_status, inform_required_at, inform_certified_at')
      .order('listing_id')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(`seller_accounts read failed: ${error.message}`)
    const rows = (data ?? []) as AccountRow[]

    for (const row of rows) {
      result.sellers++
      const window = sales ? informWindow(sales.get(row.listing_id) ?? [], now) : null
      const step = nextInformStep(row, window?.highVolume ?? false, now)
      const { error: upErr } = await service
        .from('seller_accounts')
        .update({
          ...(step.patch ?? {}),
          ...(window ? { sales_12m_count: window.trailingCount, revenue_12m_cents: window.trailingCents } : {}),
          inform_checked_at: now.toISOString(),
        })
        .eq('listing_id', row.listing_id)
      if (upErr) {
        console.error('[inform] update failed:', row.listing_id, upErr.message)
        result.failed++
        continue
      }
      if (!step.notice) continue
      result[step.notice]++
      const dueAt = informDueAt({ ...row, ...step.patch })
      if (await notify(service, row.listing_id, step.notice, dueAt)) result.emailed++
    }
    if (rows.length < PAGE) break
  }
  return result
}
