'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { sendUnlessUndone } from '@/lib/admin/undoEmail'
import { isFeatureEnabled } from '@/lib/env'
import { sendEmail } from '@/lib/email/resend'
import { ClaimApprovedEmail } from '@/lib/email/templates/claim-approved'
import { postJobInviteOpen } from '@/lib/listings/ownerLine'

export type ApproveClaimState =
  | { success: true; claimId: string; listingId: string }
  | { error: string }
  | null

export async function approveClaimAction(
  _prev: ApproveClaimState,
  formData: FormData
): Promise<ApproveClaimState> {
  const admin = await getAdminSession()
  if (!admin) return { error: 'You do not have permission to perform this action.' }

  const claimId = formData.get('claim_id')?.toString().trim() ?? ''
  const notes = formData.get('notes')?.toString().trim() || null

  if (!claimId) return { error: 'Missing claim ID.' }

  const serviceClient = createServiceClient()

  // Fetch claim with listing context
  const { data: claim } = await serviceClient
    .from('claims')
    .select(
      'id, status, claimant_user_id, listing_id, listings!claims_listing_id_fkey(id, name, status, trust_tier, owner_user_id)'
    )
    .eq('id', claimId)
    .maybeSingle()

  if (!claim) return { error: 'Claim not found.' }

  if (!['pending', 'under_review'].includes(claim.status)) {
    return { error: 'This claim is not in a reviewable state.' }
  }

  // No self-approval: admin cannot approve their own claim
  if (claim.claimant_user_id === admin.user.id) {
    return { error: 'You cannot approve a claim you submitted.' }
  }

  if (!claim.claimant_user_id) {
    return { error: 'Claim has no associated user. Cannot approve.' }
  }

  const listing = claim.listings as {
    id: string
    name: string
    status: string | null
    trust_tier: string
    owner_user_id: string | null
  } | null
  if (!listing) return { error: 'Associated listing not found.' }

  // Never hand a page from one owner to another (ticket 159). Checked before
  // any write so a refused approval leaves the claim pending and nothing changed.
  const ownerConflict =
    'This page already has a different owner. Reject the claim, or ask the founder before changing who owns it.'
  if (listing.owner_user_id && listing.owner_user_id !== claim.claimant_user_id) {
    return { error: ownerConflict }
  }

  const now = new Date().toISOString()

  // 1. Update claim status
  const { error: claimError } = await serviceClient
    .from('claims')
    .update({
      status: 'approved',
      reviewed_by: admin.user.id,
      reviewed_at: now,
    })
    .eq('id', claimId)

  if (claimError) return { error: 'Failed to approve claim. Please try again.' }

  // 2. Update listing trust_tier and owner. The owner filter repeats the check
  // above inside the write, so an owner set between the read and this update
  // matches no row instead of being overwritten.
  const { data: updated, error: listingError } = await serviceClient
    .from('listings')
    .update({
      trust_tier: 'claimed',
      owner_user_id: claim.claimant_user_id,
      last_admin_updated_at: now,
    })
    .eq('id', claim.listing_id)
    .or(`owner_user_id.is.null,owner_user_id.eq.${claim.claimant_user_id}`)
    .select('id')

  if (listingError || !updated?.length) {
    // Attempt rollback on claim (best-effort)
    await serviceClient
      .from('claims')
      .update({ status: 'pending', reviewed_by: null, reviewed_at: null })
      .eq('id', claimId)
    return {
      error: listingError
        ? 'Failed to update listing ownership. Claim rolled back to pending.'
        : ownerConflict,
    }
  }

  // 3. Grant owner role — insert, ignore if already exists
  await serviceClient.from('user_roles').insert({
    user_id: claim.claimant_user_id,
    role: 'owner',
    listing_id: claim.listing_id,
    granted_by: admin.user.id,
  })
  // Ignore duplicate role error — owner role may already exist from prior claim or direct grant

  // 4. Resolve moderation queue
  await serviceClient
    .from('moderation_queue')
    .update({ status: 'resolved', resolved_at: now })
    .eq('entity_id', claimId)
    .eq('entity_type', 'claim')
    .in('status', ['pending', 'assigned'])

  // Undo (428) reads the state before from this row, so it is written first.
  const undoable = isFeatureEnabled('signedInRefresh')
  const logged = writeAuditLog({
    adminUserId: admin.user.id,
    action: 'approve_claim',
    targetTable: 'claims',
    targetId: claimId,
    beforeState: {
      claim_status: claim.status,
      listing_trust_tier: listing.trust_tier,
      listing_owner_user_id: listing.owner_user_id,
    },
    afterState: {
      claim_status: 'approved',
      listing_trust_tier: 'claimed',
      listing_owner_user_id: claim.claimant_user_id,
      notes,
    },
  })
  if (undoable) await logged

  // ── Approval email (fire-and-forget) ────────────────────────────────────────
  const send = async () => {
    const { data: userData } = await serviceClient.auth.admin.getUserById(claim.claimant_user_id!)
    const claimantEmail = userData?.user?.email
    if (claimantEmail) {
      await sendEmail({
        to: claimantEmail,
        // Ticket 393: lead with filling the page in from the owner's website.
        subject: 'Your Page Is Yours. Fill It In From Your Website.',
        react: ClaimApprovedEmail({
          listingName: listing.name,
          siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com',
          postJobOpen: postJobInviteOpen(),
          // Ticket 359: Share Your Page, only for a page that is already live.
          shareListingId: listing.status === 'published' ? listing.id : null,
          listingId: listing.id,
        }),
      })
    }
  }
  if (undoable) {
    after(() =>
      sendUnlessUndone(
        serviceClient,
        { table: 'claims', id: claimId, status: 'approved', reviewedAt: now },
        send
      )
    )
  } else {
    void send()
  }

  // Sidebar pill + overview count read from the admin layout.
  revalidatePath('/admin', 'layout')

  return { success: true, claimId, listingId: claim.listing_id }
}
