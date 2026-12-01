'use server'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/security/rate-limit'
import {
  PHOTO_REPORT_NOTE_MAX,
  PHOTO_REPORT_QUEUE_TYPE,
  isPhotoReportReason,
} from '@/lib/media/realPhotos'

// =============================================================================
// Report This Photo (ticket 300)
// =============================================================================
// Founder rule (2026-12-01): customers should get an accurate read on what they
// are buying. The upload check only catches images that still carry AI
// metadata, so a visitor can flag a photo for an admin to look at.
//
// Signed-in only, limited per account. That stands in for the honeypot and
// Turnstile the anonymous correction form needs, and gives the admin someone
// to follow up with. The row lands in moderation_queue as 'photo_report'
// (migration 20261210000000_real_photos.sql) with the service client, like
// every other report.
// =============================================================================

export type ReportPhotoResult = { ok: true } | { ok: false; error: string; signIn?: true }

const RATE_LIMIT = 10
const RATE_WINDOW_SECONDS = 60 * 60
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function reportPhotoAction(input: {
  listingId: string
  mediaId: string
  reason: string
  note?: string | null
}): Promise<ReportPhotoResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sign in to report a photo.', signIn: true }

  const allowed = await checkRateLimit({
    bucket: 'photo_report',
    identifier: `user:${user.id}`,
    limit: RATE_LIMIT,
    windowSeconds: RATE_WINDOW_SECONDS,
  })
  if (!allowed) {
    return { ok: false, error: 'You have sent a few reports already. Give it a while and try again.' }
  }

  const listingId = String(input.listingId ?? '').trim()
  const mediaId = String(input.mediaId ?? '').trim()
  if (!UUID.test(listingId) || !UUID.test(mediaId)) return { ok: false, error: 'That photo could not be found.' }
  if (!isPhotoReportReason(input.reason)) return { ok: false, error: 'Pick a reason.' }
  const note = input.note?.toString().trim() || null
  if (note && note.length > PHOTO_REPORT_NOTE_MAX) {
    return { ok: false, error: `Keep the note to ${PHOTO_REPORT_NOTE_MAX} characters or fewer.` }
  }

  // Only a photo that is on a live page can be reported.
  const { data: listing } = await supabase
    .from('listings')
    .select('id')
    .eq('id', listingId)
    .eq('status', 'published')
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) return { ok: false, error: 'That photo could not be found.' }

  const service = createServiceClient()
  const { data: media } = await service
    .from('media_attachments')
    .select('id')
    .eq('id', mediaId)
    .eq('entity_type', 'listing')
    .eq('entity_id', listingId)
    .eq('is_approved', true)
    .maybeSingle()
  if (!media) return { ok: false, error: 'That photo could not be found.' }

  // One open report per person per photo: a second tap says thanks again.
  const { data: open } = await service
    .from('moderation_queue')
    .select('id')
    .eq('queue_type', PHOTO_REPORT_QUEUE_TYPE)
    .eq('entity_id', listingId)
    .eq('submitted_by', user.id)
    .eq('status', 'pending')
    .contains('details', { media_id: mediaId })
    .limit(1)
  if (open && open.length > 0) return { ok: true }

  const { error } = await service.from('moderation_queue').insert({
    entity_id: listingId,
    entity_type: 'listing',
    queue_type: PHOTO_REPORT_QUEUE_TYPE,
    status: 'pending',
    priority: input.reason === 'offensive' ? 1 : 0,
    details: { media_id: mediaId, reason: input.reason, note },
    submitted_by: user.id,
  })
  if (error) return { ok: false, error: 'We could not send your report. Please try again.' }

  return { ok: true }
}
