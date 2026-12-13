// =============================================================================
// The admin's decisions on the product review queue (ticket 223 + 355)
// =============================================================================
// Each function is one admin button on /admin/marketplace/review. The server
// actions in lib/actions/admin/productReview.ts check the session and the form,
// then call these with the service role. Every decision writes the admin audit
// log and, where the seller should know, sends one of the shop-seller emails.
//
// Rules from lib/marketplace/moderation.ts. Notably:
//   * Approve stamps the product approved. The seller's approved_count only
//     goes up when the product was waiting (not for a spot check of a live
//     product), and the 3rd makes the seller trusted.
//   * Reject takes the product out of the Shop and closes every open queue
//     item and proof request for it. With a strike, the 3rd strike suspends
//     the seller (seller_add_strike) and they get the paused email.
//   * A held photo never cost a strike: it was never public.
//   * Asking for a Proof Photo is not a strike. Approving one brings back a
//     product hidden for a late proof, and answers the case.
// =============================================================================

import { revalidatePath } from 'next/cache'
import type { ReactElement } from 'react'

import { writeAuditLog } from '@/lib/admin/guard'
import { sendEmail } from '@/lib/email/resend'
import {
  PRODUCT_APPROVED_SUBJECT,
  PRODUCT_REJECTED_SUBJECT,
  PROOF_REQUESTED_SUBJECT,
  ProductApprovedEmail,
  ProductRejectedEmail,
  ProofRequestedEmail,
  SELLER_STRIKE_SUBJECT,
  SELLER_SUSPENDED_SUBJECT,
  SellerStrikeEmail,
  SellerSuspendedEmail,
} from '@/lib/email/templates/shop-seller'
import {
  LISTING_REPORT_QUEUE_TYPE,
  PRODUCT_REVIEW_QUEUE_TYPE,
  PROOF_BUCKET,
  STRIKES_TO_SUSPEND,
  appealBy,
  canRequestProof,
  formatNoticeDate,
  proofDueAt,
  rejectReasonPlain,
  reviewItemKind,
  type RejectReason,
  type ReviewItemKind,
} from '@/lib/marketplace/moderation'
import { PRODUCT_IMAGE_BUCKET } from '@/lib/marketplace/productImages'
import { syncProductCover } from '@/lib/marketplace/productCover'
import type { createServiceClient } from '@/lib/supabase/server'

export type Service = ReturnType<typeof createServiceClient>
export type DecisionResult = { ok: true; message: string } | { ok: false; error: string }

const OPEN = ['pending', 'assigned']
const GONE = 'This item was already handled or no longer exists.'
const FAILED = 'Nothing changed. Please try again.'

// supabase-js types only know the generated functions; the 223 counters are
// called through this narrow signature (as lib/security/rate-limit.ts does).
type RpcFn = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>
function rpc(service: Service, fn: string, args: Record<string, unknown>) {
  return (service.rpc as unknown as RpcFn).call(service, fn, args)
}

export interface QueueItem {
  id: string
  queue_type: string
  entity_id: string
  status: string
  details: Record<string, unknown>
  kind: ReviewItemKind
}

interface ProductRow {
  id: string
  name: string
  listing_id: string
  global_slug: string
  status: string
  review_status: string
  hidden_reason: string | null
}

export async function loadOpenItem(service: Service, queueId: string): Promise<QueueItem | null> {
  const { data } = await service
    .from('moderation_queue')
    .select('id, queue_type, entity_id, status, details')
    .eq('id', queueId)
    .in('queue_type', [PRODUCT_REVIEW_QUEUE_TYPE, LISTING_REPORT_QUEUE_TYPE])
    .maybeSingle()
  if (!data || !OPEN.includes(data.status)) return null
  const details = (data.details ?? {}) as Record<string, unknown>
  return { ...data, details, kind: reviewItemKind(data.queue_type, details) }
}

async function loadProduct(service: Service, productId: string): Promise<ProductRow | null> {
  const { data } = await service
    .from('marketplace_products')
    .select('id, name, listing_id, global_slug, status, review_status, hidden_reason')
    .eq('id', productId)
    .maybeSingle()
  return (data as ProductRow | null) ?? null
}

/** The seller's email and shop name. Email is null when the page has no owner with one. */
export async function sellerContact(
  service: Service,
  listingId: string
): Promise<{ email: string | null; shopName: string }> {
  const { data: listing } = await service.from('listings').select('name, owner_user_id').eq('id', listingId).maybeSingle()
  const shopName = listing?.name ?? 'your shop'
  if (!listing?.owner_user_id) return { email: null, shopName }
  const { data } = await service.auth.admin.getUserById(listing.owner_user_id)
  return { email: data?.user?.email ?? null, shopName }
}

async function emailSeller(service: Service, listingId: string, subject: string, react: (shopName: string) => ReactElement) {
  const { email, shopName } = await sellerContact(service, listingId)
  if (email) await sendEmail({ to: email, subject, react: react(shopName) })
}

function refresh(product: Pick<ProductRow, 'global_slug'>) {
  revalidatePath('/admin/marketplace/review')
  revalidatePath('/admin/marketplace')
  revalidatePath('/dashboard/products')
  revalidatePath(`/marketplace/products/${product.global_slug}`)
  revalidatePath('/marketplace/products')
  // Shop sweep: a hide or reject leaves the Shop home and departments too.
  revalidatePath('/marketplace', 'layout')
}

/** Closes open queue items for a product. Returns how many. */
async function closeItems(
  service: Service,
  productId: string,
  status: 'resolved' | 'dismissed',
  queueTypes: string[]
): Promise<number> {
  const { data } = await service
    .from('moderation_queue')
    .update({ status, resolved_at: new Date().toISOString() })
    .eq('entity_id', productId)
    .in('queue_type', queueTypes)
    .in('status', OPEN)
    .select('id')
  return data?.length ?? 0
}

async function resolveItem(service: Service, queueId: string): Promise<boolean> {
  const { error } = await service
    .from('moderation_queue')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', queueId)
  return !error
}

async function unhide(service: Service, product: ProductRow, reason: 'reports' | 'proof_overdue'): Promise<boolean> {
  if (product.hidden_reason !== reason) return false
  if (reason === 'reports') {
    // Reports answered, but a Proof Photo is late: it stays hidden for that.
    const { data: late } = await service
      .from('product_proof_requests')
      .select('id')
      .eq('product_id', product.id)
      .eq('status', 'requested')
      .not('overdue_at', 'is', null)
      .limit(1)
    if (late && late.length > 0) {
      await service.from('marketplace_products').update({ hidden_reason: 'proof_overdue' }).eq('id', product.id)
      return false
    }
  }
  const { error } = await service
    .from('marketplace_products')
    .update({ hidden_at: null, hidden_reason: null })
    .eq('id', product.id)
    .eq('hidden_reason', reason)
  return !error
}

// ─── Approve ─────────────────────────────────────────────────────────────────

export async function approveProduct(service: Service, adminId: string, queueId: string): Promise<DecisionResult> {
  const item = await loadOpenItem(service, queueId)
  if (!item || item.queue_type !== PRODUCT_REVIEW_QUEUE_TYPE) return { ok: false, error: GONE }
  if (item.kind === 'held_photo' || item.kind === 'proof_uploaded') return { ok: false, error: GONE }
  const product = await loadProduct(service, item.entity_id)
  if (!product) return { ok: false, error: GONE }

  const wasWaiting = product.review_status !== 'approved'
  if (wasWaiting) {
    const { error } = await service
      .from('marketplace_products')
      .update({ review_status: 'approved', approved_at: new Date().toISOString(), approved_by: adminId })
      .eq('id', product.id)
    if (error) return { ok: false, error: FAILED }
  }

  let trustedNow = false
  if (wasWaiting) {
    const { data } = await rpc(service, 'seller_record_approval', { p_listing_id: product.listing_id })
    const row = (Array.isArray(data) ? data[0] : data) as { approved_count?: number; trust?: string } | null
    trustedNow = row?.trust === 'trusted' && row?.approved_count === 3
  }

  // Held photos and proof cards are their own questions and stay open, and
  // shopper reports keep their own card.
  await service
    .from('moderation_queue')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('entity_id', product.id)
    .eq('queue_type', PRODUCT_REVIEW_QUEUE_TYPE)
    .in('status', OPEN)
    .not('details->>reason', 'in', '(held_photo,proof_uploaded)')

  await writeAuditLog({
    adminUserId: adminId,
    action: 'shop_product_approve',
    targetTable: 'marketplace_products',
    targetId: product.id,
    beforeState: { review_status: product.review_status, queue_item: queueId, kind: item.kind },
    afterState: { review_status: 'approved', trusted_now: trustedNow },
  })

  if (wasWaiting) {
    await emailSeller(service, product.listing_id, PRODUCT_APPROVED_SUBJECT, () =>
      ProductApprovedEmail({ productName: product.name, trustedNow })
    )
  }
  refresh(product)
  return {
    ok: true,
    message: wasWaiting
      ? `Approved${trustedNow ? '. The seller is trusted now' : ''}. We emailed the seller.`
      : 'Approved. It stays live.',
  }
}

// ─── Reject (and strike) ─────────────────────────────────────────────────────

export async function rejectProduct(
  service: Service,
  adminId: string,
  queueId: string,
  input: { reason: RejectReason; note: string | null; strike: boolean }
): Promise<DecisionResult> {
  const item = await loadOpenItem(service, queueId)
  if (!item || item.kind === 'held_photo') return { ok: false, error: GONE }
  const product = await loadProduct(service, item.entity_id)
  if (!product) return { ok: false, error: GONE }

  // Rejected is out of the Shop on its own, so any hide is cleared with it:
  // a resent product starts clean.
  const { error } = await service
    .from('marketplace_products')
    .update({ review_status: 'rejected', approved_at: null, approved_by: null, hidden_at: null, hidden_reason: null })
    .eq('id', product.id)
  if (error) return { ok: false, error: FAILED }

  // The case is closed: product reviews, reports and any proof request.
  await closeItems(service, product.id, 'resolved', [PRODUCT_REVIEW_QUEUE_TYPE, LISTING_REPORT_QUEUE_TYPE])
  const now = new Date().toISOString()
  await service
    .from('product_proof_requests')
    .update({ status: 'declined', closed_at: now, closed_by: adminId })
    .eq('product_id', product.id)
    .eq('status', 'uploaded')
  await service
    .from('product_proof_requests')
    .update({ status: 'withdrawn', closed_at: now, closed_by: adminId })
    .eq('product_id', product.id)
    .eq('status', 'requested')

  let strikes: number | null = null
  let suspendedNow = false
  if (input.strike) {
    const { data, error: strikeError } = await rpc(service, 'seller_add_strike', {
      p_listing_id: product.listing_id,
      p_reason: 'strikes',
    })
    if (strikeError) return { ok: false, error: 'The product is not approved, but the strike did not save. Please add it again.' }
    const row = (Array.isArray(data) ? data[0] : data) as { strikes?: number; suspended_now?: boolean } | null
    strikes = row?.strikes ?? null
    suspendedNow = row?.suspended_now === true
  }

  await writeAuditLog({
    adminUserId: adminId,
    action: input.strike ? 'shop_product_reject_strike' : 'shop_product_reject',
    targetTable: 'marketplace_products',
    targetId: product.id,
    beforeState: { review_status: product.review_status, queue_item: queueId, kind: item.kind },
    afterState: { review_status: 'rejected', reason: input.reason, note: input.note, strikes },
  })
  if (suspendedNow) {
    await writeAuditLog({
      adminUserId: adminId,
      action: 'shop_seller_suspended',
      targetTable: 'seller_status',
      targetId: product.listing_id,
      afterState: { strikes, reason: 'strikes' },
    })
  }

  const appeal = formatNoticeDate(appealBy(new Date()))
  const reasonPlain = rejectReasonPlain(input.reason)
  await emailSeller(service, product.listing_id, PRODUCT_REJECTED_SUBJECT, () =>
    ProductRejectedEmail({ productName: product.name, reasonPlain, note: input.note, appealBy: appeal })
  )
  if (strikes !== null) {
    await emailSeller(service, product.listing_id, SELLER_STRIKE_SUBJECT, () =>
      SellerStrikeEmail({ productName: product.name, reasonPlain, strikes: strikes!, limit: STRIKES_TO_SUSPEND, appealBy: appeal })
    )
  }
  if (suspendedNow) {
    await emailSeller(service, product.listing_id, SELLER_SUSPENDED_SUBJECT, () => SellerSuspendedEmail({ appealBy: appeal }))
    revalidatePath('/marketplace', 'layout')
  }

  refresh(product)
  const parts = ['Not approved']
  if (strikes !== null) parts.push(`strike ${strikes} of ${STRIKES_TO_SUSPEND}`)
  if (suspendedNow) parts.push('the seller is paused')
  return { ok: true, message: `${parts.join(', ')}. We emailed the seller.` }
}

// ─── Held photo ──────────────────────────────────────────────────────────────

export type HeldPhotoChoice = 'approve' | 'styled' | 'remove'

export async function decideHeldPhoto(
  service: Service,
  adminId: string,
  queueId: string,
  choice: HeldPhotoChoice
): Promise<DecisionResult> {
  const item = await loadOpenItem(service, queueId)
  if (!item || item.kind !== 'held_photo') return { ok: false, error: GONE }
  const imageId = typeof item.details.image_id === 'string' ? item.details.image_id : null
  if (!imageId) return { ok: false, error: GONE }

  const { data: image } = await service
    .from('product_images')
    .select('id, product_id, storage_path, kind, review_status')
    .eq('id', imageId)
    .eq('product_id', item.entity_id)
    .maybeSingle()
  const product = await loadProduct(service, item.entity_id)
  if (!product) return { ok: false, error: GONE }
  if (!image || image.review_status !== 'held') {
    // The seller moved or deleted it already. Nothing to decide.
    await resolveItem(service, queueId)
    refresh(product)
    return { ok: true, message: 'The seller already changed this photo. Closed.' }
  }

  const update =
    choice === 'approve'
      ? { review_status: 'ok' }
      : choice === 'styled'
        ? { kind: 'styled', review_status: 'ok', real_confirmed_at: null, real_confirmed_by: null }
        : { review_status: 'removed' }
  const { error } = await service.from('product_images').update(update).eq('id', image.id)
  if (error) return { ok: false, error: FAILED }
  if (choice === 'remove') await service.storage.from(PRODUCT_IMAGE_BUCKET).remove([image.storage_path])
  await syncProductCover(service, image.product_id)

  await resolveItem(service, queueId)
  await writeAuditLog({
    adminUserId: adminId,
    action: `shop_photo_${choice}`,
    targetTable: 'product_images',
    targetId: image.id,
    beforeState: { kind: image.kind, review_status: 'held', queue_item: queueId },
    afterState: update,
  })
  refresh(product)
  return {
    ok: true,
    message:
      choice === 'approve'
        ? 'Photo approved. It shows as real.'
        : choice === 'styled'
          ? 'Moved to Styled Images.'
          : 'Photo removed.',
  }
}

// ─── Proof Photo ─────────────────────────────────────────────────────────────

export async function requestProof(
  service: Service,
  adminId: string,
  queueId: string,
  note: string | null
): Promise<DecisionResult> {
  const item = await loadOpenItem(service, queueId)
  if (!item || !canRequestProof(item.kind)) return { ok: false, error: GONE }
  const product = await loadProduct(service, item.entity_id)
  if (!product) return { ok: false, error: GONE }

  const requestedAt = new Date()
  const dueAt = proofDueAt(requestedAt)
  const { data: request, error } = await service
    .from('product_proof_requests')
    .insert({
      product_id: product.id,
      listing_id: product.listing_id,
      queue_item_id: queueId,
      requested_by: adminId,
      requested_at: requestedAt.toISOString(),
      due_at: dueAt.toISOString(),
      note,
    })
    .select('id')
    .maybeSingle()
  if (error?.code === '23505') return { ok: false, error: 'A Proof Photo is already requested for this product.' }
  if (error || !request) return { ok: false, error: FAILED }

  // The case waits on the seller now. It stays open, marked assigned.
  await service.from('moderation_queue').update({ status: 'assigned', assigned_to: adminId }).eq('id', queueId)
  if (item.kind === 'listing_report') {
    // The product's other reports are the same case and wait with it.
    await service
      .from('moderation_queue')
      .update({ status: 'assigned', assigned_to: adminId })
      .eq('entity_id', product.id)
      .eq('queue_type', LISTING_REPORT_QUEUE_TYPE)
      .eq('status', 'pending')
  }

  await writeAuditLog({
    adminUserId: adminId,
    action: 'shop_proof_request',
    targetTable: 'product_proof_requests',
    targetId: request.id,
    afterState: { product_id: product.id, queue_item: queueId, due_at: dueAt.toISOString(), note },
  })
  const dueBy = formatNoticeDate(dueAt)
  const appeal = formatNoticeDate(appealBy(requestedAt))
  await emailSeller(service, product.listing_id, PROOF_REQUESTED_SUBJECT, (shopName) =>
    ProofRequestedEmail({ productName: product.name, shopName, dueBy, note, appealBy: appeal })
  )
  refresh(product)
  return { ok: true, message: `Proof Photo requested, due ${dueBy}. We emailed the seller.` }
}

export async function approveProof(service: Service, adminId: string, queueId: string): Promise<DecisionResult> {
  const item = await loadOpenItem(service, queueId)
  if (!item || item.kind !== 'proof_uploaded') return { ok: false, error: GONE }
  const requestId = typeof item.details.proof_request_id === 'string' ? item.details.proof_request_id : null
  const product = await loadProduct(service, item.entity_id)
  if (!requestId || !product) return { ok: false, error: GONE }

  const { data: request } = await service
    .from('product_proof_requests')
    .update({ status: 'approved', closed_at: new Date().toISOString(), closed_by: adminId })
    .eq('id', requestId)
    .eq('status', 'uploaded')
    .select('id, queue_item_id')
    .maybeSingle()
  if (!request) return { ok: false, error: GONE }

  const shownAgain = await unhide(service, product, 'proof_overdue')
  // The proof answers the case it was asked on, reports included.
  await resolveItem(service, queueId)
  if (request.queue_item_id) {
    await service
      .from('moderation_queue')
      .update({ status: 'resolved', resolved_at: new Date().toISOString() })
      .eq('id', request.queue_item_id)
      .in('status', OPEN)
  }
  const dismissed = await closeItems(service, product.id, 'dismissed', [LISTING_REPORT_QUEUE_TYPE])
  await unhide(service, product, 'reports')

  await writeAuditLog({
    adminUserId: adminId,
    action: 'shop_proof_approve',
    targetTable: 'product_proof_requests',
    targetId: requestId,
    afterState: { product_id: product.id, shown_again: shownAgain, reports_dismissed: dismissed },
  })
  refresh(product)
  return { ok: true, message: shownAgain ? 'Proof approved. The product is back in the Shop.' : 'Proof approved.' }
}

/** A short-lived link for the admin page. The bucket is private. */
export async function proofPhotoUrl(service: Service, storagePath: string): Promise<string | null> {
  const { data } = await service.storage.from(PROOF_BUCKET).createSignedUrl(storagePath, 10 * 60)
  return data?.signedUrl ?? null
}

// ─── Shopper reports ─────────────────────────────────────────────────────────

/** Not upheld: every open report on the product is dismissed, and it shows again. */
export async function dismissReports(service: Service, adminId: string, queueId: string): Promise<DecisionResult> {
  const item = await loadOpenItem(service, queueId)
  if (!item || item.kind !== 'listing_report') return { ok: false, error: GONE }
  const product = await loadProduct(service, item.entity_id)
  if (!product) return { ok: false, error: GONE }

  const dismissed = await closeItems(service, product.id, 'dismissed', [LISTING_REPORT_QUEUE_TYPE])
  const shownAgain = await unhide(service, product, 'reports')
  await writeAuditLog({
    adminUserId: adminId,
    action: 'shop_reports_dismiss',
    targetTable: 'marketplace_products',
    targetId: product.id,
    afterState: { reports_dismissed: dismissed, shown_again: shownAgain },
  })
  refresh(product)
  return { ok: true, message: shownAgain ? 'Reports dismissed. The product is back in the Shop.' : 'Reports dismissed.' }
}

// ─── Seller standing ─────────────────────────────────────────────────────────

/** The founder's reset: strikes to 0 and any pause lifted. */
export async function clearStrikes(
  service: Service,
  adminId: string,
  listingId: string,
  note: string
): Promise<DecisionResult> {
  const { data, error } = await rpc(service, 'seller_clear_strikes', { p_listing_id: listingId })
  const row = (Array.isArray(data) ? data[0] : data) as { strikes?: number; was_suspended?: boolean } | null
  if (error) return { ok: false, error: FAILED }
  if (!row) return { ok: false, error: 'This seller has no strikes.' }

  await writeAuditLog({
    adminUserId: adminId,
    action: 'shop_strikes_clear',
    targetTable: 'seller_status',
    targetId: listingId,
    beforeState: { strikes: row.strikes, suspended: row.was_suspended },
    afterState: { strikes: 0, suspended: false, note },
  })
  revalidatePath('/admin/marketplace/review')
  revalidatePath('/marketplace', 'layout')
  return { ok: true, message: row.was_suspended ? 'Strikes cleared and the shop is open again.' : 'Strikes cleared.' }
}
