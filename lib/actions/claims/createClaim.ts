'use server'

import { after } from 'next/server'
import { recordSource } from '@/lib/analytics/recordSource'
import { trackServerEvent } from '@/lib/analytics/server'
import { getAppUrl } from '@/lib/env'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { TURNSTILE_ERROR, verifyTurnstileFormData } from '@/lib/security/turnstile'
import { sendEmail } from '@/lib/email/resend'
import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { ClaimSubmittedEmail } from '@/lib/email/templates/claim-submitted'
import { ClaimAdminNotificationEmail } from '@/lib/email/templates/claim-admin-notification'
import { assertCanPost } from '@/lib/account/standing'

// ─── Types ────────────────────────────────────────────────────────────────────

type FieldErrors = Partial<Record<string, string>>

export type CreateClaimState =
  | { error: string; fieldErrors?: FieldErrors }
  | { success: true; claimId: string }
  | null

// ─── Constants ────────────────────────────────────────────────────────────────

const VALID_ROLES = ['owner', 'manager', 'authorized_agent'] as const

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// ─── Server Action ────────────────────────────────────────────────────────────

export async function createClaimAction(
  _prev: CreateClaimState,
  formData: FormData
): Promise<CreateClaimState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'You must be signed in to claim a listing.' }
  }

  const cantPost = await assertCanPost(user.id)
  if (cantPost) return { error: cantPost }

  // CAPTCHA is a layer on top of the 3-per-24h quota below, not a replacement.
  // Runs after auth so an unauthenticated caller never burns a token.
  if (!(await verifyTurnstileFormData(formData))) {
    return { error: TURNSTILE_ERROR }
  }

  // ── Parse fields ────────────────────────────────────────────────────────────
  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  const verificationEmail = formData.get('verification_email')?.toString().trim() ?? ''
  const verificationPhone = formData.get('verification_phone')?.toString().trim() || null
  const roleAtBusiness = formData.get('role_at_business')?.toString().trim() ?? ''
  const notes = formData.get('notes')?.toString().trim() || null
  const verificationDocPath = formData.get('verification_doc_path')?.toString().trim() || null

  // ── Validate ────────────────────────────────────────────────────────────────
  const fieldErrors: FieldErrors = {}

  if (!listingId) {
    return { error: 'Invalid listing. Please try again.' }
  }

  if (!verificationEmail) {
    fieldErrors.verification_email = 'Business email address is required.'
  } else if (!isValidEmail(verificationEmail)) {
    fieldErrors.verification_email = 'Enter a valid email address.'
  }

  if (!VALID_ROLES.includes(roleAtBusiness as (typeof VALID_ROLES)[number])) {
    fieldErrors.role_at_business = 'Select your role at this business.'
  }

  if (notes && notes.length > 500) {
    fieldErrors.notes = 'Notes must be 500 characters or fewer.'
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: 'Please fix the errors below.', fieldErrors }
  }

  // ── Confirm listing exists and is unclaimed ─────────────────────────────────
  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, trust_tier, status, owner_user_id')
    .eq('id', listingId)
    .maybeSingle()

  if (!listing) {
    return { error: 'Listing not found.' }
  }

  if (listing.trust_tier !== 'unclaimed') {
    return {
      error:
        'This listing has already been claimed. If you believe this is an error, please contact support.',
    }
  }

  // A self-listed page is still `unclaimed` but already has an owner. Without
  // this check a stranger's claim, once approved, would take the page away
  // from the person who listed it (ticket 159).
  if (listing.owner_user_id === user.id) {
    return { error: 'You already manage this page. Find it in your dashboard.' }
  }
  if (listing.owner_user_id) {
    return {
      error: "This page already has an owner. If you think that's wrong, please contact support.",
    }
  }

  if (listing.status !== 'published') {
    return { error: 'This listing is not available for claiming at this time.' }
  }

  // ── Block if user already has an open claim for this listing ────────────────
  const { data: existingClaim } = await supabase
    .from('claims')
    .select('id')
    .eq('listing_id', listingId)
    .eq('claimant_user_id', user.id)
    .in('status', ['pending', 'under_review'])
    .maybeSingle()

  if (existingClaim) {
    return {
      error: 'You already have a pending claim for this listing. View the status in your account.',
    }
  }

  // ── Rate limit: max 3 open claims per user in 24 hours ──────────────────────
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count: recentCount } = await supabase
    .from('claims')
    .select('id', { count: 'exact', head: true })
    .eq('claimant_user_id', user.id)
    .gte('created_at', since)
    .in('status', ['pending', 'under_review'])

  if ((recentCount ?? 0) >= 3) {
    return {
      error:
        'You have reached the maximum number of claim submissions for the past 24 hours. Please try again later.',
    }
  }

  // ── Insert claim (service role) ─────────────────────────────────────────────
  // Signed-in users have no INSERT policy on claims
  // (20261002000000_drop_direct_claim_review_inserts.sql), so the checks above
  // are the only way in. The service client also writes the admin-only rows
  // below, so one instance serves the whole action.
  const serviceClient = createServiceClient()

  // Invariants the dropped RLS policy enforced: own user id, born pending, and
  // never reviewed_at / reviewed_by / rejection_reason.
  const { data: claim, error: claimError } = await serviceClient
    .from('claims')
    .insert({
      listing_id: listingId,
      claimant_user_id: user.id,
      status: 'pending',
      verification_email: verificationEmail,
      verification_phone: verificationPhone,
      role_at_business: roleAtBusiness,
      notes,
      verification_doc_paths: verificationDocPath ? [verificationDocPath] : null,
    })
    .select('id')
    .single()

  if (claimError || !claim) {
    return {
      error: 'Something went wrong submitting your claim. Please try again.',
    }
  }

  // ── Moderation queue (service role — queue is admin-only) ───────────────────
  await serviceClient.from('moderation_queue').insert({
    entity_id: claim.id,
    entity_type: 'claim',
    queue_type: 'claim',
    status: 'pending',
    priority: 0,
  })

  // ── Where the claimant first came from (ticket 485, best effort) ───────────
  await recordSource(serviceClient, { claim_id: claim.id })

  // ── Analytics event (after the response, best effort) ──────────────────────
  trackServerEvent({
    event_name: 'claim_submitted',
    entity_id: claim.id,
    entity_type: 'claim',
    user_id: user.id,
    properties: {
      listing_id: listingId,
      has_verification_email: true,
    },
  })

  // getAppUrl() resolves the deployment's own origin, so a claim submitted on a
  // Preview gets email links to that Preview — not to production, where the
  // claim does not exist.
  const siteUrl = getAppUrl()

  // The emails go out in after(), so they finish once the response is sent. A
  // const keeps the address narrowed inside those callbacks.
  const claimantEmail = user.email

  // ── Confirmation email to claimant (after the response) ─────────────────────
  if (claimantEmail) {
    after(() =>
      sendEmail({
        to: claimantEmail,
        subject: `Your Claim for ${listing.name} Is Under Review`,
        react: ClaimSubmittedEmail({ listingName: listing.name, claimId: claim.id, siteUrl }),
      })
    )
  }

  // ── Admin notification (after the response) ─────────────────────────────────
  const adminRecipients = adminNotificationRecipients()
  if (adminRecipients.length > 0 && claimantEmail) {
    after(() =>
      sendEmail({
        to: adminRecipients,
        subject: `New Claim Submitted: ${listing.name}`,
        react: ClaimAdminNotificationEmail({
          listingName: listing.name,
          claimantEmail,
          roleAtBusiness,
          claimId: claim.id,
          adminUrl: `${siteUrl}/admin/claims`,
        }),
      })
    )
  }

  return { success: true, claimId: claim.id }
}
