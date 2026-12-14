import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { sendEmail } from '@/lib/email/resend'
import {
  DigitalReadyEmail,
  DownloadLimitEmail,
  digitalReadySubject,
  downloadLimitSubject,
} from '@/lib/email/templates/shop-buyer-protection'
import { PRODUCT_FILE_BUCKET } from '@/lib/marketplace/digitalFileTypes'
import { refundSellerOrder, refundedSoFar } from '@/lib/marketplace/refunds'
import type { Database } from '@/lib/supabase/types'

import { DIGITAL_RELEASE_DAYS } from './constants'
import { buyerMayAct, buyerOrderUrl } from './guestLink'
import { safely } from './notify'
import { emailRefund } from './refundEmails'

// Ticket 228. Digital downloads (digital-products-policy §2–§3):
//
//   * One grant per digital line, made when the order is paid
//     (grant_downloads, from the webhook). 5 downloads each; support can
//     reset the count after a fault.
//   * GET /api/orders/{ref}/download/{item} checks the signed-in shopper owns
//     the order, counts one download (use_download) and redirects to a 15
//     minute signed link to the private product-files bucket.
//   * Before any download, and within 3 days of payment, the shopper can
//     refund a digital item on their own. After the first download, only a
//     case (faulty or not as described) can refund it.

type Service = SupabaseClient<Database>

export const DOWNLOAD_URL_SECONDS = 15 * 60
export const DOWNLOAD_LIMIT_TEXT = "Reached the download limit. Contact us and we'll reset it."
export const FILE_HELD_TEXT = "This file isn't available right now. Ask for help from your order page."

export interface GrantFile {
  id: string
  storage_path: string
  filename: string
  mime: string | null
  bytes: number | null
}

export function grantFiles(files: unknown): GrantFile[] {
  if (!Array.isArray(files)) return []
  return files.filter(
    (f): f is GrantFile => !!f && typeof f === 'object' && typeof f.id === 'string' && typeof f.storage_path === 'string'
  )
}

// ─── After payment ───────────────────────────────────────────────────────────

/** Make the grants (safe to run twice) and, when new ones were made, email the shopper. */
export async function grantDownloads(
  service: Service,
  order: { id: string; public_ref: string; email: string; profile_id: string | null },
  opts: { email: boolean }
): Promise<number> {
  const { data: made, error } = await service.rpc('grant_downloads', { p_order_id: order.id })
  if (error) {
    console.error(`[downloads] grant_downloads ${order.id} failed (${error.code})`)
    return 0
  }
  if (opts.email && (made ?? 0) > 0) await emailDigitalReady(service, order)
  return made ?? 0
}

export async function emailDigitalReady(
  service: Service,
  order: { id: string; public_ref: string; email: string; profile_id: string | null }
) {
  const { data: lines } = await service
    .from('order_items')
    .select('title')
    .eq('order_id', order.id)
    .eq('product_kind', 'digital')
  if (!lines?.length) return
  await safely('digital ready email', () =>
    sendEmail({
      to: order.email,
      subject: digitalReadySubject(order.public_ref),
      react: DigitalReadyEmail({
        publicRef: order.public_ref,
        files: lines.map((l) => l.title),
        maxDownloads: 5,
        orderUrl: buyerOrderUrl(order),
      }),
    })
  )
}

// ─── The download ────────────────────────────────────────────────────────────

export type DownloadResult =
  | { ok: true; url: string }
  | { ok: false; status: 404 | 409 | 410 | 429 | 500; message: string }

const NOT_FOUND = { ok: false, status: 404, message: 'Not found.' } as const

/**
 * One download of one file on an order line. `userId` is the signed-in
 * shopper, or `guestToken` the link token of a guest order; anyone else gets
 * the same 404 as a wrong ref, so refs can't be probed.
 */
export async function downloadFile(
  service: Service,
  args: { ref: string; orderItemId: string; fileId: string | null; userId: string | null; guestToken?: string | null }
): Promise<DownloadResult> {
  const { data: order } = await service
    .from('orders')
    .select('id, public_ref, email, profile_id, status, needs_review')
    .eq('public_ref', args.ref)
    .maybeSingle()
  if (!order || !buyerMayAct(order, args.userId, args.guestToken)) return NOT_FOUND

  const { data: grant } = await service
    .from('download_grants')
    .select('id, order_id, seller_order_id, order_item_id, files, download_count, max_downloads')
    .eq('order_item_id', args.orderItemId)
    .eq('order_id', order.id)
    .maybeSingle()
  if (!grant) return NOT_FOUND
  const files = grantFiles(grant.files)
  const file = args.fileId ? files.find((f) => f.id === args.fileId) : files[0]
  if (!file) return NOT_FOUND

  if (!['paid', 'partially_refunded'].includes(order.status)) {
    return { ok: false, status: 410, message: 'This order was refunded, so its downloads are closed.' }
  }
  if (order.needs_review) {
    return { ok: false, status: 409, message: 'Your downloads open once our team finishes a quick check of this order.' }
  }
  if (await lineRefunded(service, grant.seller_order_id, grant.order_item_id)) {
    return { ok: false, status: 410, message: 'This item was refunded, so its download is closed.' }
  }
  if (grant.download_count >= grant.max_downloads) {
    return { ok: false, status: 429, message: DOWNLOAD_LIMIT_TEXT }
  }
  // A grant lists clean files (20270106), but a file can be flagged later, and
  // grants from before the scan can list one not checked yet. A removed
  // file's row is gone and its grant copy still opens (M11).
  const { data: scan, error: scanErr } = await service
    .from('product_files')
    .select('scan_status')
    .eq('id', file.id)
    .maybeSingle()
  if (scanErr) {
    console.error(`[downloads] scan read for grant ${grant.id} failed (${scanErr.code})`)
    return { ok: false, status: 500, message: 'Something went wrong. Please try again.' }
  }
  if (scan && scan.scan_status !== 'clean') return { ok: false, status: 409, message: FILE_HELD_TEXT }

  const { data: count, error } = await service.rpc('use_download', { p_grant_id: grant.id })
  if (error) {
    if (error.message?.includes('download_limit')) return { ok: false, status: 429, message: DOWNLOAD_LIMIT_TEXT }
    console.error(`[downloads] use_download ${grant.id} failed (${error.code})`)
    return { ok: false, status: 500, message: 'Something went wrong. Please try again.' }
  }

  const { data: signed } = await service.storage
    .from(PRODUCT_FILE_BUCKET)
    .createSignedUrl(file.storage_path, DOWNLOAD_URL_SECONDS, { download: file.filename })
  if (!signed?.signedUrl) {
    console.error(`[downloads] signed link for grant ${grant.id} failed`)
    return { ok: false, status: 500, message: 'Something went wrong. Please try again.' }
  }

  // The last one: tell the shopper how to get more.
  if (count === grant.max_downloads) {
    const { data: line } = await service.from('order_items').select('title').eq('id', grant.order_item_id).maybeSingle()
    await safely('download limit email', () =>
      sendEmail({
        to: order.email,
        subject: downloadLimitSubject(order.public_ref),
        react: DownloadLimitEmail({
          publicRef: order.public_ref,
          item: line?.title ?? 'your item',
          orderUrl: buyerOrderUrl(order),
        }),
      })
    )
  }
  return { ok: true, url: signed.signedUrl }
}

/** Whether the part was refunded in full, or this line's units were. */
async function lineRefunded(service: Service, partId: string, orderItemId: string): Promise<boolean> {
  const [{ data: part }, { data: rows }, { data: line }] = await Promise.all([
    service.from('seller_orders').select('refunded_cents, items_cents, shipping_cents, tax_cents, fulfillment_status').eq('id', partId).maybeSingle(),
    service.from('refunds').select('goods_cents, tax_cents, items, status').eq('seller_order_id', partId),
    service.from('order_items').select('quantity').eq('id', orderItemId).maybeSingle(),
  ])
  if (!part) return true
  if (part.fulfillment_status === 'canceled') return true
  if (part.refunded_cents >= part.items_cents + part.shipping_cents + part.tax_cents) return true
  const done = refundedSoFar((rows ?? []).filter((r) => r.status === 'succeeded'))
  return (done.units.get(orderItemId) ?? 0) >= (line?.quantity ?? 1)
}

// ─── Change of mind (digital policy §3) ─────────────────────────────────────

export interface DigitalLine {
  id: string
  quantity: number
  first_download_at: string | null
}

/**
 * The digital lines the shopper can still refund on their own: not
 * downloaded, not refunded, and within 3 days of payment.
 */
export function selfRefundable(
  lines: DigitalLine[],
  refundedUnits: Map<string, number>,
  paidAt: string | null,
  now: Date
): { orderItemId: string; quantity: number }[] {
  if (!paidAt) return []
  if (now.getTime() > new Date(paidAt).getTime() + DIGITAL_RELEASE_DAYS * 86_400_000) return []
  return lines
    .filter((l) => !l.first_download_at)
    .map((l) => ({ orderItemId: l.id, quantity: l.quantity - (refundedUnits.get(l.id) ?? 0) }))
    .filter((l) => l.quantity > 0)
}

export async function refundDigital(
  service: Service,
  args: { partId: string; userId: string | null; guestToken?: string | null; now: Date }
): Promise<{ ok: true; refundCents: number } | { ok: false; error: string }> {
  const { data: part } = await service
    .from('seller_orders')
    .select('id, listing_id, orders!inner(id, public_ref, email, profile_id, paid_at, status)')
    .eq('id', args.partId)
    .maybeSingle()
  const order = part?.orders as unknown as
    | { id: string; public_ref: string; email: string; profile_id: string | null; paid_at: string | null; status: string }
    | undefined
  if (!part || !order || !buyerMayAct(order, args.userId, args.guestToken)) return { ok: false, error: 'Order not found.' }

  const [{ data: lines }, { data: grants }, { data: rows }] = await Promise.all([
    service.from('order_items').select('id, quantity').eq('seller_order_id', part.id).eq('product_kind', 'digital'),
    service.from('download_grants').select('order_item_id, first_download_at').eq('seller_order_id', part.id),
    service.from('refunds').select('goods_cents, tax_cents, items, status').eq('seller_order_id', part.id),
  ])
  const firstBy = new Map((grants ?? []).map((g) => [g.order_item_id, g.first_download_at]))
  const done = refundedSoFar((rows ?? []).filter((r) => r.status !== 'failed'))
  const items = selfRefundable(
    (lines ?? []).map((l) => ({ id: l.id, quantity: l.quantity, first_download_at: firstBy.get(l.id) ?? null })),
    done.units,
    order.paid_at,
    args.now
  )
  if (items.length === 0) {
    return {
      ok: false,
      error: 'This can no longer be refunded here. If a file is faulty or not as described, ask for help below.',
    }
  }

  const r = await refundSellerOrder(service, {
    partId: part.id,
    scope: { kind: 'items', items },
    source: 'buyer_digital',
    reason: 'digital change of mind',
    createdBy: args.userId,
    requestKey: `digital:${part.id}:${items.map((i) => `${i.orderItemId}x${i.quantity}`).join(',')}`,
  })
  if (!r.ok) return { ok: false, error: r.error }

  if (r.changed) {
    await emailRefund(service, {
      partId: part.id,
      listingId: part.listing_id,
      order,
      amountCents: r.amountCents,
      owedCents: r.owedCents,
    })
  }
  return { ok: true, refundCents: r.amountCents }
}
