'use server'

import { revalidatePath } from 'next/cache'
import { createServiceClient } from '@/lib/supabase/server'
import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { revalidateOwnerEditors } from '@/lib/dashboard/revalidateEditors'
import { PHOTO_REPORT_QUEUE_TYPE } from '@/lib/media/realPhotos'

// =============================================================================
// Remove Photo, from a photo report (ticket 300)
// =============================================================================
// An admin agrees with a Report This Photo: the photo comes off the page and
// out of storage, every open report on it is resolved, and the audit log keeps
// what was removed. Same clean-up as the owner's own delete (deleteMedia.ts),
// with the service client because the admin is not the owner.
// =============================================================================

export type RemoveReportedPhotoState = { success: true } | { error: string } | null

export async function removeReportedPhotoAction(
  _prev: RemoveReportedPhotoState,
  formData: FormData
): Promise<RemoveReportedPhotoState> {
  const admin = await getAdminSession()
  if (!admin) return { error: 'You do not have permission to perform this action.' }

  const queueId = formData.get('queue_id')?.toString().trim() ?? ''
  if (!queueId) return { error: 'Missing queue item ID.' }

  const sb = createServiceClient()

  const { data: item } = await sb
    .from('moderation_queue')
    .select('id, status, queue_type, entity_id, details')
    .eq('id', queueId)
    .eq('queue_type', PHOTO_REPORT_QUEUE_TYPE)
    .in('status', ['pending', 'assigned'])
    .maybeSingle()
  if (!item) return { error: 'Report not found or already handled.' }

  const mediaId = (item.details as { media_id?: unknown } | null)?.media_id
  if (typeof mediaId !== 'string' || !mediaId) return { error: 'This report names no photo.' }

  const { data: media } = await sb
    .from('media_attachments')
    .select('id, file_path, entity_id, entity_type, alt_text')
    .eq('id', mediaId)
    .eq('entity_type', 'listing')
    .eq('entity_id', item.entity_id)
    .maybeSingle()

  const { data: listing } = await sb
    .from('listings')
    .select('id, slug, status, entity_type, cover_image_path, cities!listings_city_id_fkey(slug)')
    .eq('id', item.entity_id)
    .maybeSingle()

  if (media) {
    if (listing?.cover_image_path && listing.cover_image_path === media.file_path) {
      await sb.from('listings').update({ cover_image_path: null }).eq('id', listing.id)
    }
    const { error: dbError } = await sb.from('media_attachments').delete().eq('id', media.id)
    if (dbError) return { error: 'Failed to remove the photo. Please try again.' }
    // Best-effort, like the owner's delete.
    await sb.storage.from('listing-media').remove([media.file_path])
  }

  // Every open report on this photo is answered by the removal.
  const now = new Date().toISOString()
  await sb
    .from('moderation_queue')
    .update({ status: 'resolved', resolved_at: now })
    .eq('queue_type', PHOTO_REPORT_QUEUE_TYPE)
    .eq('entity_id', item.entity_id)
    .in('status', ['pending', 'assigned'])
    .contains('details', { media_id: mediaId })
  const { error } = await sb
    .from('moderation_queue')
    .update({ status: 'resolved', resolved_at: now })
    .eq('id', queueId)
  if (error) return { error: 'The photo is gone but the report did not close. Resolve it by hand.' }

  void writeAuditLog({
    adminUserId: admin.user.id,
    action: 'remove_reported_photo',
    targetTable: 'media_attachments',
    targetId: mediaId,
    beforeState: media
      ? { listing_id: item.entity_id, file_path: media.file_path, alt_text: media.alt_text, queue_id: queueId }
      : { listing_id: item.entity_id, already_gone: true, queue_id: queueId },
    afterState: { removed: true },
  })

  if (listing?.status === 'published') {
    const raw = (listing as { cities?: unknown }).cities
    const city = (Array.isArray(raw) ? raw[0] : raw) as { slug?: string } | null | undefined
    if (city?.slug && listing.slug) revalidatePath(buildEntityUrl(listing.entity_type, city.slug, listing.slug))
  }
  if (listing) revalidateOwnerEditors(listing.id)
  revalidatePath('/admin/reports')
  return { success: true }
}
