'use server'

import { revalidatePath } from 'next/cache'

import { assertCanPost } from '@/lib/account/standing'
import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
import {
  approveBrandClaim,
  declineBrandClaim,
  saveOwnedBrand,
  saveOwnedProduct,
  submitBrandClaim,
  type OwnerSaveResult,
} from '@/lib/marketplace/brandClaims'
import { TURNSTILE_ERROR, verifyTurnstileFormData } from '@/lib/security/turnstile'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 212: brand claims. The checks live in lib/marketplace/brandClaims.ts;
// these wrap them with the signed-in user, the captcha and the audit log.
// =============================================================================

export type BrandClaimState =
  | null
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

/** The claim form on /claim/brand/[slug]. */
export async function submitBrandClaimAction(_prev: BrandClaimState, formData: FormData): Promise<BrandClaimState> {
  if (!isFeatureEnabled('marketplaceOpen')) return { ok: false, error: 'This brand isn’t available to claim.' }

  const userId = await signedInUserId()
  if (!userId) return { ok: false, error: 'Sign in to claim this brand.' }

  const cantPost = await assertCanPost(userId)
  if (cantPost) return { ok: false, error: cantPost }

  if (!(await verifyTurnstileFormData(formData))) return { ok: false, error: TURNSTILE_ERROR }

  const result = await submitBrandClaim(createServiceClient(), userId, {
    brand_id: formData.get('brand_id')?.toString() ?? '',
    role_at_brand: formData.get('role_at_brand')?.toString() ?? '',
    contact_email: formData.get('contact_email')?.toString() ?? '',
    attest: formData.get('attest') === 'on',
  })
  if (!result.ok) return { ok: false, error: result.error, fieldErrors: result.fieldErrors }

  revalidatePath('/dashboard')
  revalidatePath('/admin/marketplace/directory/claims')
  return { ok: true }
}

/** The founder's answer in /admin/marketplace/directory/claims. */
export async function reviewBrandClaimAction(_prev: BrandClaimState, formData: FormData): Promise<BrandClaimState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: 'You do not have permission to do this.' }

  const claimId = formData.get('claim_id')?.toString() ?? ''
  const decision = formData.get('decision')?.toString()
  const db = createServiceClient()

  const { data: before } = await db
    .from('directory_brand_claims')
    .select('id, brand_id, claimant_id, status, role_at_brand, attest_version')
    .eq('id', claimId)
    .maybeSingle()
  if (!before) return { ok: false, error: 'Claim not found.' }

  let result
  if (decision === 'approve') {
    result = await approveBrandClaim(db, claimId, admin.user.id)
  } else if (decision === 'decline') {
    result = await declineBrandClaim(db, claimId, admin.user.id, formData.get('reason')?.toString() ?? '')
  } else {
    return { ok: false, error: 'Pick Approve or Decline.' }
  }
  if (!result.ok) return { ok: false, error: result.error }

  const { data: after } = await db
    .from('directory_brand_claims')
    .select('id, brand_id, claimant_id, status, decline_reason, reviewed_at')
    .eq('id', claimId)
    .maybeSingle()
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: decision === 'approve' ? 'directory_brand_claim.approve' : 'directory_brand_claim.decline',
    targetTable: 'directory_brand_claims',
    targetId: claimId,
    beforeState: before,
    afterState: after ?? null,
  })

  revalidatePath('/admin/marketplace/directory/claims')
  revalidatePath(`/admin/marketplace/directory/${before.brand_id}`)
  revalidatePath('/dashboard')
  return { ok: true }
}

function ownerState(result: OwnerSaveResult): BrandClaimState {
  return result.ok ? { ok: true } : { ok: false, error: result.error, fieldErrors: result.fieldErrors }
}

/** The claimant's brand details, from /dashboard/brand/[brandId]. */
export async function saveOwnedBrandAction(_prev: BrandClaimState, formData: FormData): Promise<BrandClaimState> {
  const userId = await signedInUserId()
  if (!userId) return { ok: false, error: 'Sign in to edit your brand.' }
  const cantPost = await assertCanPost(userId)
  if (cantPost) return { ok: false, error: cantPost }
  const brandId = formData.get('brand_id')?.toString() ?? ''
  const result = await saveOwnedBrand(createServiceClient(), userId, brandId, {
    description: formData.get('description')?.toString() ?? '',
    website_url: formData.get('website_url')?.toString() ?? '',
    city: formData.get('city')?.toString() ?? '',
    state: formData.get('state')?.toString() ?? '',
  })
  if (result.ok) revalidatePath(`/dashboard/brand/${brandId}`)
  return ownerState(result)
}

/** One product's details and price range, from /dashboard/brand/[brandId]. */
export async function saveOwnedProductAction(_prev: BrandClaimState, formData: FormData): Promise<BrandClaimState> {
  const userId = await signedInUserId()
  if (!userId) return { ok: false, error: 'Sign in to edit your brand.' }
  const cantPost = await assertCanPost(userId)
  if (cantPost) return { ok: false, error: cantPost }
  const productId = formData.get('product_id')?.toString() ?? ''
  const result = await saveOwnedProduct(createServiceClient(), userId, productId, {
    description: formData.get('description')?.toString() ?? '',
    size_text: formData.get('size_text')?.toString() ?? '',
    price_low: formData.get('price_low')?.toString() ?? '',
    price_high: formData.get('price_high')?.toString() ?? '',
  })
  if (result.ok) revalidatePath(`/dashboard/brand/${formData.get('brand_id')?.toString() ?? ''}`)
  return ownerState(result)
}
