import 'server-only'

import type { createServiceClient } from '@/lib/supabase/server'
import { LIVE_STATUSES } from '@/lib/tour/trial'

// =============================================================================
// Put a decided claim or review back to pending (ticket 428)
// =============================================================================
// Undo and Move Back to Pending both end here. Each write is guarded with the
// status the admin saw, and everything the decision changed is put back: the
// owner and the badge on a claim, the photos and the certification on a review,
// the moderation queue row on both. What it was before comes from the audit
// log, which the decision writes. Receipts are in lib/spend.
//
// Server only: takes the service client.
// =============================================================================

type ServiceClient = ReturnType<typeof createServiceClient>

export type MoveBackResult = { ok: true } | { ok: false; error: string }

export const MOVED_ON = 'Someone changed this one since. Open it again to see where it is now.'
const FAILED = "That didn't go through. Please try again."
const PAID_PLAN =
  'This page has a paid plan, so it stays with its owner. Cancel the plan first, then move the claim back.'
const NEW_BADGE =
  "This page's badge changed after the approval. Change the badge and the owner on the page itself."
const OTHER_OWNER = 'This page has a different owner now, so the claim stays as it is.'
const NO_RECORD =
  'There is no record of who had this page before the approval. Change the owner on the page itself.'

/** The state the latest `action` on this row found, or null when it wasn't logged. */
async function stateBefore(
  serviceClient: ServiceClient,
  action: string,
  targetId: string
): Promise<Record<string, unknown> | null> {
  const { data } = await serviceClient
    .from('admin_audit_log')
    .select('before_state')
    .eq('action', action)
    .eq('target_id', targetId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const state = data?.before_state
  return state && typeof state === 'object' && !Array.isArray(state) ? state : null
}

async function reopenQueue(
  serviceClient: ServiceClient,
  entityId: string,
  kind: { column: 'entity_type' | 'queue_type'; value: string },
  reviewedAt: string | null
): Promise<void> {
  // Only the row this decision closed: they share one timestamp.
  if (!reviewedAt) return
  await serviceClient
    .from('moderation_queue')
    .update({ status: 'pending', resolved_at: null })
    .eq('entity_id', entityId)
    .eq(kind.column, kind.value)
    .eq('status', 'resolved')
    .eq('resolved_at', reviewedAt)
}

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], otherwise: T): T =>
  allowed.includes(value as T) ? (value as T) : otherwise

export async function moveClaimBack(
  serviceClient: ServiceClient,
  claimId: string,
  from: 'approved' | 'rejected'
): Promise<MoveBackResult> {
  const { data: claim } = await serviceClient
    .from('claims')
    .select('id, listing_id, claimant_user_id, reviewed_at')
    .eq('id', claimId)
    .eq('status', from)
    .maybeSingle()
  if (!claim) return { ok: false, error: MOVED_ON }

  const before = await stateBefore(
    serviceClient,
    from === 'approved' ? 'approve_claim' : 'reject_claim',
    claimId
  )
  const status = oneOf(
    from === 'approved' ? before?.claim_status : before?.status,
    ['pending', 'under_review'],
    'pending'
  )

  let handBack = async () => {}
  if (from === 'approved') {
    if (!before || !claim.claimant_user_id) return { ok: false, error: NO_RECORD }
    const { data: listing } = await serviceClient
      .from('listings')
      .select('trust_tier, owner_user_id')
      .eq('id', claim.listing_id)
      .maybeSingle()
    if (!listing || listing.owner_user_id !== claim.claimant_user_id) {
      return { ok: false, error: OTHER_OWNER }
    }
    if (listing.trust_tier !== 'claimed') return { ok: false, error: NEW_BADGE }

    const ownerBefore = (before.listing_owner_user_id as string | null | undefined) ?? null
    if (!ownerBefore) {
      const { data: plans, error } = await serviceClient
        .from('subscriptions')
        .select('id')
        .eq('listing_id', claim.listing_id)
        .in('status', LIVE_STATUSES)
        .limit(1)
      if (error) return { ok: false, error: FAILED }
      if (plans?.length) return { ok: false, error: PAID_PLAN }
    }

    // The page first: a claim must never read as pending while its page is
    // still handed over.
    const { data: given, error } = await serviceClient
      .from('listings')
      .update({
        owner_user_id: ownerBefore,
        trust_tier: (before.listing_trust_tier as string | undefined) ?? 'unclaimed',
        last_admin_updated_at: new Date().toISOString(),
      })
      .eq('id', claim.listing_id)
      .eq('owner_user_id', claim.claimant_user_id)
      .eq('trust_tier', 'claimed')
      .select('id')
    if (error || !given?.length) return { ok: false, error: error ? FAILED : MOVED_ON }

    if (!ownerBefore) {
      await serviceClient
        .from('user_roles')
        .delete()
        .eq('user_id', claim.claimant_user_id)
        .eq('role', 'owner')
        .eq('listing_id', claim.listing_id)
    }
    const owner = claim.claimant_user_id
    handBack = async () => {
      await serviceClient
        .from('listings')
        .update({ owner_user_id: owner, trust_tier: 'claimed' })
        .eq('id', claim.listing_id)
      if (!ownerBefore) {
        await serviceClient
          .from('user_roles')
          .insert({ user_id: owner, role: 'owner', listing_id: claim.listing_id })
      }
    }
  }

  const { data: moved, error } = await serviceClient
    .from('claims')
    .update({ status, rejection_reason: null, reviewed_by: null, reviewed_at: null })
    .eq('id', claimId)
    .eq('status', from)
    .select('id')
  if (error || !moved?.length) {
    await handBack()
    return { ok: false, error: error ? FAILED : MOVED_ON }
  }

  await reopenQueue(
    serviceClient,
    claimId,
    { column: 'entity_type', value: 'claim' },
    claim.reviewed_at
  )
  return { ok: true }
}

/** Ticket 478: an update has no photos, badge or queue row to put back. */
export async function moveReviewUpdateBack(
  serviceClient: ServiceClient,
  updateId: string,
  from: 'published' | 'rejected'
): Promise<MoveBackResult & { listingId?: string }> {
  const before = await stateBefore(serviceClient, 'moderate_review_update', updateId)
  const { data: moved, error } = await serviceClient
    .from('review_updates')
    .update({
      status: oneOf(before?.status, ['intake', 'pending_approval'], 'intake'),
      published_at: null,
      rejection_reason: null,
      reviewed_by: null,
      reviewed_at: null,
    })
    .eq('id', updateId)
    .eq('status', from)
    .select('id, reviews(listing_id)')
  if (error) return { ok: false, error: FAILED }
  const row = moved?.[0]
  if (!row) return { ok: false, error: MOVED_ON }
  const review = row.reviews as unknown as { listing_id: string } | null
  return { ok: true, listingId: review?.listing_id }
}

/** How soon after a publish its auto-certification is stamped. */
const CERTIFY_WINDOW_MS = 60_000

export async function moveReviewBack(
  serviceClient: ServiceClient,
  reviewId: string,
  from: 'published' | 'rejected'
): Promise<MoveBackResult & { listingId?: string }> {
  const { data: review } = await serviceClient
    .from('reviews')
    .select('id, listing_id, reviewed_at')
    .eq('id', reviewId)
    .eq('status', from)
    .maybeSingle()
  if (!review) return { ok: false, error: MOVED_ON }

  const before = await stateBefore(serviceClient, 'moderate_review', reviewId)
  const { data: moved, error } = await serviceClient
    .from('reviews')
    .update({
      status: oneOf(before?.status, ['intake', 'pending_approval'], 'intake'),
      published_at: null,
      rejection_reason: null,
      reviewed_by: null,
      reviewed_at: null,
    })
    .eq('id', reviewId)
    .eq('status', from)
    .select('id')
  if (error) return { ok: false, error: FAILED }
  if (!moved?.length) return { ok: false, error: MOVED_ON }

  await reopenQueue(
    serviceClient,
    reviewId,
    { column: 'queue_type', value: 'review' },
    review.reviewed_at
  )

  if (from === 'published') {
    await serviceClient
      .from('media_attachments')
      .update({ is_approved: false })
      .eq('entity_type', 'review')
      .eq('entity_id', reviewId)

    // The fifth review can certify a page. If this one did, take that back too.
    if (review.reviewed_at) {
      const start = new Date(review.reviewed_at).getTime()
      await serviceClient
        .from('listings')
        .update({ trust_tier: 'verified', certification_auto_granted_at: null })
        .eq('id', review.listing_id)
        .eq('trust_tier', 'certified')
        .gte('certification_auto_granted_at', new Date(start).toISOString())
        .lte('certification_auto_granted_at', new Date(start + CERTIFY_WINDOW_MS).toISOString())
    }
  }
  return { ok: true, listingId: review.listing_id }
}
