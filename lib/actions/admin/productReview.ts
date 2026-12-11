'use server'

import { getAdminSession } from '@/lib/admin/guard'
import { REVIEW_NOTE_MAX, isRejectReason } from '@/lib/marketplace/moderation'
import {
  approveProduct,
  approveProof,
  clearStrikes,
  decideHeldPhoto,
  dismissReports,
  rejectProduct,
  requestProof,
  type DecisionResult,
} from '@/lib/marketplace/reviewDecisions'
import { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// The buttons on /admin/marketplace/review (ticket 223 + 355)
// =============================================================================
// One form action per queue card: the button pressed names the decision.
// The writes, emails and audit rows live in lib/marketplace/reviewDecisions.ts.
// Clear Strikes is separate and founder only (super_admin).
// =============================================================================

export type ProductReviewState = DecisionResult | null

const DECISIONS = [
  'approve',
  'reject',
  'reject_strike',
  'uphold_report',
  'dismiss_reports',
  'photo_approve',
  'photo_styled',
  'photo_remove',
  'request_proof',
  'approve_proof',
] as const
type Decision = (typeof DECISIONS)[number]

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NO_PERMISSION = 'You do not have permission to perform this action.'

function readNote(formData: FormData): string | null | { error: string } {
  const note = formData.get('note')?.toString().trim() || null
  if (note && note.length > REVIEW_NOTE_MAX) return { error: `Keep the note to ${REVIEW_NOTE_MAX} characters or fewer.` }
  return note
}

export async function productReviewAction(
  _prev: ProductReviewState,
  formData: FormData
): Promise<ProductReviewState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }

  const queueId = formData.get('queue_id')?.toString().trim() ?? ''
  if (!UUID.test(queueId)) return { ok: false, error: 'Missing queue item.' }
  const decision = formData.get('decision')?.toString() as Decision
  if (!DECISIONS.includes(decision)) return { ok: false, error: 'Pick an action.' }

  const note = readNote(formData)
  if (note && typeof note === 'object') return { ok: false, error: note.error }

  const service = createServiceClient()
  const adminId = admin.user.id

  switch (decision) {
    case 'approve':
      return approveProduct(service, adminId, queueId)
    case 'reject':
    case 'reject_strike': {
      const reason = formData.get('reason')?.toString()
      if (!isRejectReason(reason)) return { ok: false, error: 'Pick a reason.' }
      return rejectProduct(service, adminId, queueId, { reason, note, strike: decision === 'reject_strike' })
    }
    case 'uphold_report':
      return rejectProduct(service, adminId, queueId, { reason: 'report_upheld', note, strike: true })
    case 'dismiss_reports':
      return dismissReports(service, adminId, queueId)
    case 'photo_approve':
      return decideHeldPhoto(service, adminId, queueId, 'approve')
    case 'photo_styled':
      return decideHeldPhoto(service, adminId, queueId, 'styled')
    case 'photo_remove':
      return decideHeldPhoto(service, adminId, queueId, 'remove')
    case 'request_proof':
      return requestProof(service, adminId, queueId, note)
    case 'approve_proof':
      return approveProof(service, adminId, queueId)
  }
}

export async function clearStrikesAction(
  _prev: ProductReviewState,
  formData: FormData
): Promise<ProductReviewState> {
  const admin = await getAdminSession()
  if (!admin || admin.role !== 'super_admin') return { ok: false, error: NO_PERMISSION }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  if (!UUID.test(listingId)) return { ok: false, error: 'Missing seller.' }
  const note = readNote(formData)
  if (note && typeof note === 'object') return { ok: false, error: note.error }
  if (!note) return { ok: false, error: 'Add a note saying why.' }

  return clearStrikes(createServiceClient(), admin.user.id, listingId, note)
}
