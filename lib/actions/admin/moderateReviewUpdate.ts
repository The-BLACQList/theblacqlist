'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'

import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { sendUnlessUndone } from '@/lib/admin/undoEmail'
import { sendReviewUpdateEmail } from '@/lib/email/reviewNotices'
import { buildEntityUrl } from '@/lib/listings/url'
import { isUuid } from '@/lib/messaging/rules'
import { createServiceClient } from '@/lib/supabase/server'

export type ModerateReviewUpdateState = { success: true } | { error: string } | null

const REASON_MAX = 500

/**
 * Ticket 478: publish an update to a review, or don't. The first review and its
 * stars never change here, so the page's rating and certification don't either.
 */
export async function moderateReviewUpdateAction(
  _prev: ModerateReviewUpdateState,
  formData: FormData
): Promise<ModerateReviewUpdateState> {
  const admin = await getAdminSession()
  if (!admin) return { error: 'You do not have permission to perform this action.' }

  const id = formData.get('update_id')?.toString().trim() ?? ''
  const decision = formData.get('decision')?.toString()
  const reason = formData.get('rejection_reason')?.toString().trim() ?? ''
  if (!isUuid(id)) return { error: 'Missing update ID.' }
  if (decision !== 'published' && decision !== 'rejected') {
    return { error: "Decision must be 'published' or 'rejected'." }
  }
  if (decision === 'rejected' && !reason) {
    return { error: 'Write a reason, so the member knows what to fix.' }
  }
  if (reason.length > REASON_MAX) {
    return { error: `Keep the reason under ${REASON_MAX} characters.` }
  }

  const service = createServiceClient()
  const { data: update } = await service
    .from('review_updates')
    .select('id, status, published_at, reviews!inner(status, listings(slug, entity_type, cities(slug)))')
    .eq('id', id)
    .maybeSingle()
  if (!update) return { error: 'Update not found.' }

  const review = update.reviews as unknown as {
    status: string
    listings: { slug: string; entity_type: string; cities: { slug: string } | null } | null
  }
  if (decision === 'published' && review.status !== 'published') {
    return { error: 'The first review isn’t live, so its update can’t be published.' }
  }

  const now = new Date().toISOString()
  const { data: saved, error } = await service
    .from('review_updates')
    .update({
      status: decision,
      reviewed_at: now,
      reviewed_by: admin.user.id,
      rejection_reason: decision === 'rejected' ? reason : null,
      ...(decision === 'published' ? { published_at: update.published_at ?? now } : {}),
    })
    .eq('id', id)
    .in('status', ['intake', 'pending_approval'])
    .select('id')
  if (error) return { error: "That didn't go through. Please try again." }
  if (!saved?.length) return { error: 'Someone already decided this one. Reload to see it.' }

  if (decision === 'published') {
    // The same wait as a new review: the owner hears once Undo has passed.
    after(() =>
      sendUnlessUndone(
        service,
        { table: 'review_updates', id, status: 'published', reviewedAt: now },
        () => sendReviewUpdateEmail(service, { updateId: id })
      )
    )
    const l = review.listings
    if (l) revalidatePath(buildEntityUrl(l.entity_type, l.cities?.slug, l.slug))
  }

  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'moderate_review_update',
    targetTable: 'review_updates',
    targetId: id,
    beforeState: { status: update.status },
    afterState: { status: decision },
  })

  revalidatePath('/account/reviews')
  // The menu's number reads from the admin layout.
  revalidatePath('/admin', 'layout')
  return { success: true }
}
