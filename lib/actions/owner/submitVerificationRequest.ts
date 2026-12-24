'use server'

import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { getAppUrl } from '@/lib/env'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { listingDocumentPaths, removeDocuments } from '@/lib/services/expiry/ownershipDocuments'
import { sendEmail } from '@/lib/email/resend'
import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { VerificationSubmittedEmail } from '@/lib/email/templates/verification-submitted'
import { VerificationAdminNotificationEmail } from '@/lib/email/templates/verification-admin-notification'

export type SubmitVerificationState = { success: true } | { error: string } | null

export async function submitVerificationRequest(
  _prev: SubmitVerificationState,
  formData: FormData
): Promise<SubmitVerificationState> {
  const session = await getOwnerSession()
  if (!session) return { error: 'You must be signed in to submit a verification request.' }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  const rawPaths = formData
    .getAll('doc_paths[]')
    .map((v) => v.toString().trim())
    .filter(Boolean)

  if (!listingId) return { error: 'Missing listing ID.' }
  if (rawPaths.length === 0) return { error: 'Upload at least one document before submitting.' }

  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, trust_tier, verification_status, verification_docs, owner_user_id')
    .eq('id', listingId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) return { error: 'Listing not found.' }
  if (listing.owner_user_id !== session.user.id) return { error: 'You do not own this listing.' }
  if (listing.trust_tier !== 'claimed') {
    return { error: 'Verification is only available for claimed listings.' }
  }
  // 'pending' is the status this action itself writes — omitting it let an
  // owner resubmit repeatedly and enqueue a duplicate moderation_queue row on
  // every submit.
  if (
    listing.verification_status === 'pending' ||
    listing.verification_status === 'under_review' ||
    listing.verification_status === 'verified'
  ) {
    return { error: 'This listing is already verified or currently under review.' }
  }

  const { error: updateError } = await supabase
    .from('listings')
    .update({
      verification_docs: rawPaths,
      verification_status: 'pending',
    })
    .eq('id', listingId)

  if (updateError) return { error: 'Failed to submit request. Please try again.' }

  const serviceClient = createServiceClient()

  // A new request replaces the last one's documents. Nothing points at the old
  // files any more, so they go now instead of staying forever (ticket 492).
  const replaced = listingDocumentPaths(listingId, listing.verification_docs).filter(
    (path) => !rawPaths.includes(path)
  )
  try {
    await removeDocuments(serviceClient, replaced)
  } catch (err) {
    console.error('[submitVerificationRequest] replaced documents not removed:', listingId, err)
  }

  // Second line of defence behind the status guard above: never stack a second
  // unresolved verification row on the same listing. Two admins picking up
  // duplicate rows for one request is a moderation-integrity problem, not just
  // noise.
  const { data: openRow } = await serviceClient
    .from('moderation_queue')
    .select('id')
    .eq('entity_id', listingId)
    .eq('queue_type', 'verification')
    .in('status', ['pending', 'assigned'])
    .maybeSingle()

  if (!openRow) {
    await serviceClient.from('moderation_queue').insert({
      entity_id: listingId,
      entity_type: 'listing',
      queue_type: 'verification',
      status: 'pending',
      priority: 0,
    })
  }

  // ── Notifications (fire-and-forget) ─────────────────────────────────────────
  // Non-blocking by design: sendEmail already swallows Resend failures, and the
  // request is durably recorded above. A mail hiccup must never turn a
  // successful submission into an error the owner has to retry.
  // getAppUrl() resolves the deployment's own origin, so a Preview submission's
  // email links land on that Preview — not on production, where the record
  // being linked to does not exist.
  const siteUrl = getAppUrl()
  // The emails go out in after(), so they finish once the response is sent. A
  // const keeps the address narrowed inside those callbacks.
  const ownerEmail = session.user.email

  if (ownerEmail) {
    after(() =>
      sendEmail({
        to: ownerEmail,
        subject: `We Received Your Verification Request for ${listing.name}`,
        react: VerificationSubmittedEmail({
          listingName: listing.name,
          listingId,
          siteUrl,
        }),
      })
    )
  }

  const adminRecipients = adminNotificationRecipients()
  if (adminRecipients.length > 0 && ownerEmail) {
    after(() =>
      sendEmail({
        to: adminRecipients,
        subject: `Verification Requested: ${listing.name}`,
        react: VerificationAdminNotificationEmail({
          listingName: listing.name,
          listingId,
          ownerEmail,
          documentCount: rawPaths.length,
          adminUrl: `${siteUrl}/admin/verification`,
        }),
      })
    )
  }

  revalidatePath(`/dashboard/pages/${listingId}/verification`)
  return { success: true }
}
