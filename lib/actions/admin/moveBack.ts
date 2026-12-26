'use server'

import { revalidatePath } from 'next/cache'

import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import {
  moveClaimBack,
  moveReviewBack,
  moveReviewUpdateBack,
  MOVED_ON,
} from '@/lib/admin/moveBack'
import { emailHasLeft } from '@/lib/admin/undoEmail'
import { buildEntityUrl } from '@/lib/listings/url'
import { reverseReceiptReview } from '@/lib/spend/reverseReceiptReview'
import { createServiceClient } from '@/lib/supabase/server'

export type DecisionKind = 'claim' | 'receipt' | 'review' | 'review_update'

export type MoveBackState =
  /** `emailed`: the person already has an email about the decision. */
  { success: true; emailed: boolean } | { error: string }

const TABLES = {
  claim: 'claims',
  receipt: 'receipt_uploads',
  review: 'reviews',
  review_update: 'review_updates',
} as const
const FROM = {
  claim: ['approved', 'rejected'],
  receipt: ['approved', 'rejected'],
  review: ['published', 'rejected'],
  review_update: ['published', 'rejected'],
} as const

/**
 * Ticket 428: Undo on the toast and Move Back to Pending on a decided item.
 * `from` is the status the admin saw, so neither one ever reverses a decision
 * somebody else has made since.
 */
export async function moveBackAction(input: {
  kind: DecisionKind
  id: string
  from: string
}): Promise<MoveBackState> {
  const admin = await getAdminSession()
  if (!admin) return { error: 'You do not have permission to perform this action.' }

  const { kind, id, from } = input
  if (!id || !Object.hasOwn(TABLES, kind) || !(FROM[kind] as readonly string[]).includes(from)) {
    return { error: MOVED_ON }
  }

  const serviceClient = createServiceClient()
  const { data: row } = await serviceClient
    .from(TABLES[kind])
    .select('reviewed_at')
    .eq('id', id)
    .maybeSingle()

  if (kind === 'claim') {
    const result = await moveClaimBack(serviceClient, id, from as 'approved' | 'rejected')
    if (!result.ok) return { error: result.error }
  } else if (kind === 'review' || kind === 'review_update') {
    const move = kind === 'review' ? moveReviewBack : moveReviewUpdateBack
    const result = await move(serviceClient, id, from as 'published' | 'rejected')
    if (!result.ok) return { error: result.error }
    if (from === 'published' && result.listingId) {
      const { data: listing } = await serviceClient
        .from('listings')
        .select('slug, entity_type, cities!listings_city_id_fkey(slug)')
        .eq('id', result.listingId)
        .maybeSingle()
      const city = listing?.cities as { slug: string } | null | undefined
      if (listing) revalidatePath(buildEntityUrl(listing.entity_type, city?.slug, listing.slug))
    }
  } else {
    const result = await reverseReceiptReview(serviceClient, id, from as 'approved' | 'rejected')
    if (!result.ok) {
      return {
        error:
          result.reason === 'moved_on' ? MOVED_ON : "That didn't go through. Please try again.",
      }
    }
    revalidatePath('/account/receipts')
    revalidatePath('/account/community-spend')
  }

  await writeAuditLog({
    adminUserId: admin.user.id,
    action: `move_back_${kind}`,
    targetTable: TABLES[kind],
    targetId: id,
    beforeState: { status: from },
    afterState: { status: kind === 'receipt' ? 'pending_review' : 'pending' },
  })

  // The queue and the menu counts read from the admin layout.
  revalidatePath('/admin', 'layout')
  return { success: true, emailed: emailHasLeft(row?.reviewed_at) }
}
