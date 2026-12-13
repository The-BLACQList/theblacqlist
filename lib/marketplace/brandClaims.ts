// Ticket 212: a brand claims its directory entry and attests.
//
// A signed-in person asks to claim a listed directory brand: their role, a
// contact email at the brand, and the attest box. The claim waits for the
// founder. Approval (one SQL function, approve_directory_brand_claim) writes
// claimed_by, attested_at and attest_version, and refuses to overwrite a
// different claimed_by, as ticket 159 does for pages. Once approved, the
// claimant edits the brand's description and its products' prices from the
// dashboard; nothing else about the brand (status, source) is theirs to change.
//
// Every write uses the service role: directory_brands, directory_products and
// directory_brand_claims have no write policies. The checks here are the gate.

import { z } from 'zod'

import type { createServiceClient } from '@/lib/supabase/server'

import { dollarsToCents, fieldErrors } from './directorySchema'

type Db = ReturnType<typeof createServiceClient>

// [Needs professional review] Counsel approves this text before 212 is public.
// Same family as the add-business attest and Terms §4: authority to speak for
// the business, and what they enter is accurate. It never asks anyone to state
// their race (founder, 2026-10-19). Bump the version when the words change.
export const BRAND_CLAIM_ATTEST_VERSION = 'brand-claim-v1'
export function brandClaimAttestText(brandName: string): string {
  return `I own or run ${brandName}, or I'm authorized to speak for it. What I entered is accurate, and I'll keep its details current.`
}

export const BRAND_CLAIM_ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'manager', label: 'Manager' },
  { value: 'authorized_agent', label: 'Authorized Agent' },
] as const
export type BrandClaimRole = (typeof BRAND_CLAIM_ROLES)[number]['value']

export const BRAND_CLAIM_ROLE_LABEL: Record<string, string> = Object.fromEntries(
  BRAND_CLAIM_ROLES.map((r) => [r.value, r.label])
)

/** The founder's preset reasons. The claimant sees the label on their dashboard. */
export const DECLINE_REASONS = [
  { value: 'no_match', label: 'We Couldn’t Match You to the Brand' },
  { value: 'email', label: 'The Email Isn’t Linked to the Brand' },
  { value: 'has_owner', label: 'The Brand Already Has an Owner' },
  { value: 'other', label: 'Contact Us for Details' },
] as const
export type DeclineReason = (typeof DECLINE_REASONS)[number]['value']

export function declineReasonLabel(value: string | null): string {
  return DECLINE_REASONS.find((r) => r.value === value)?.label ?? 'Contact Us for Details'
}

/** Open claims one person may send in 24 hours, across brands. */
export const CLAIMS_PER_DAY = 3

// ─── Submit ───────────────────────────────────────────────────────────────────

export const brandClaimInputSchema = z.object({
  brand_id: z.uuid('This brand isn’t available.'),
  role_at_brand: z.enum(
    BRAND_CLAIM_ROLES.map((r) => r.value) as [BrandClaimRole, ...BrandClaimRole[]],
    'Pick your role at the brand.'
  ),
  contact_email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a work email, or the contact email on the brand’s site.'),
  attest: z.literal(true, 'Check the box to claim the brand.'),
})

export type SubmitClaimResult =
  | { ok: true; claimId: string }
  | {
      ok: false
      code:
        | 'VALIDATION_ERROR'
        | 'NOT_FOUND'
        | 'ALREADY_YOURS'
        | 'ALREADY_CLAIMED'
        | 'ALREADY_PENDING'
        | 'RATE_LIMITED'
        | 'DB_ERROR'
      error: string
      fieldErrors?: Record<string, string>
    }

export const CLAIM_MESSAGES = {
  NOT_FOUND: 'This brand isn’t available to claim.',
  ALREADY_YOURS: 'You already manage this brand. Find it on your dashboard.',
  ALREADY_CLAIMED: 'This brand already has an owner. If you think that’s wrong, contact us.',
  ALREADY_PENDING: 'You already asked to claim this brand. We’ll show our answer on your dashboard.',
  RATE_LIMITED: 'You’ve sent the most claims we take in a day. Try again tomorrow.',
  DB_ERROR: 'Something went wrong sending your claim. Try again.',
} as const

/** Checks and saves a claim. The caller has the signed-in user and the captcha. */
export async function submitBrandClaim(db: Db, userId: string, raw: unknown): Promise<SubmitClaimResult> {
  const parsed = brandClaimInputSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'Please fix the errors below.', fieldErrors: fieldErrors(parsed.error) }
  }
  const input = parsed.data

  const { data: brand } = await db
    .from('directory_brands')
    .select('id, status, claimed_by')
    .eq('id', input.brand_id)
    .maybeSingle()
  if (!brand || brand.status !== 'listed') return { ok: false, code: 'NOT_FOUND', error: CLAIM_MESSAGES.NOT_FOUND }
  if (brand.claimed_by === userId) return { ok: false, code: 'ALREADY_YOURS', error: CLAIM_MESSAGES.ALREADY_YOURS }
  if (brand.claimed_by) return { ok: false, code: 'ALREADY_CLAIMED', error: CLAIM_MESSAGES.ALREADY_CLAIMED }

  const { data: open } = await db
    .from('directory_brand_claims')
    .select('id')
    .eq('brand_id', brand.id)
    .eq('claimant_id', userId)
    .eq('status', 'pending')
    .maybeSingle()
  if (open) return { ok: false, code: 'ALREADY_PENDING', error: CLAIM_MESSAGES.ALREADY_PENDING }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count } = await db
    .from('directory_brand_claims')
    .select('id', { count: 'exact', head: true })
    .eq('claimant_id', userId)
    .gte('created_at', since)
  if ((count ?? 0) >= CLAIMS_PER_DAY) return { ok: false, code: 'RATE_LIMITED', error: CLAIM_MESSAGES.RATE_LIMITED }

  const { data: claim, error } = await db
    .from('directory_brand_claims')
    .insert({
      brand_id: brand.id,
      claimant_id: userId,
      role_at_brand: input.role_at_brand,
      contact_email: input.contact_email,
      attest_version: BRAND_CLAIM_ATTEST_VERSION,
      status: 'pending',
    })
    .select('id')
    .single()
  if (error || !claim) {
    // Two quick sends: the one-open-claim index caught the second.
    if (error?.code === '23505') return { ok: false, code: 'ALREADY_PENDING', error: CLAIM_MESSAGES.ALREADY_PENDING }
    return { ok: false, code: 'DB_ERROR', error: CLAIM_MESSAGES.DB_ERROR }
  }
  return { ok: true, claimId: claim.id }
}

// ─── Founder's answer ─────────────────────────────────────────────────────────

export type ReviewResult = { ok: true } | { ok: false; code: string; error: string }

export const REVIEW_MESSAGES: Record<string, string> = {
  not_found: 'Claim not found.',
  not_pending: 'This claim was already answered.',
  self_review: 'You can’t answer your own claim.',
  owner_conflict:
    'This brand already has a different owner. Decline the claim, or ask the founder before changing who holds it.',
  db_error: 'Could not save. Try again.',
}

/** Approve: claimed_by, attested_at and attest_version, all in one transaction. */
export async function approveBrandClaim(db: Db, claimId: string, adminId: string): Promise<ReviewResult> {
  const { data, error } = await db.rpc('approve_directory_brand_claim', {
    p_claim_id: claimId,
    p_admin_id: adminId,
  })
  if (error) return { ok: false, code: 'db_error', error: REVIEW_MESSAGES.db_error! }
  if (data !== 'approved') {
    const code = String(data)
    return { ok: false, code, error: REVIEW_MESSAGES[code] ?? REVIEW_MESSAGES.db_error! }
  }
  return { ok: true }
}

/** Decline with a preset reason. The brand is never touched. */
export async function declineBrandClaim(
  db: Db,
  claimId: string,
  adminId: string,
  reason: string
): Promise<ReviewResult> {
  if (!DECLINE_REASONS.some((r) => r.value === reason)) {
    return { ok: false, code: 'reason', error: 'Pick a reason.' }
  }
  const { data: claim } = await db
    .from('directory_brand_claims')
    .select('id, status, claimant_id')
    .eq('id', claimId)
    .maybeSingle()
  if (!claim) return { ok: false, code: 'not_found', error: REVIEW_MESSAGES.not_found! }
  if (claim.status !== 'pending') return { ok: false, code: 'not_pending', error: REVIEW_MESSAGES.not_pending! }
  if (claim.claimant_id === adminId) return { ok: false, code: 'self_review', error: REVIEW_MESSAGES.self_review! }

  const { data: updated, error } = await db
    .from('directory_brand_claims')
    .update({ status: 'declined', decline_reason: reason, reviewed_by: adminId, reviewed_at: new Date().toISOString() })
    .eq('id', claimId)
    .eq('status', 'pending')
    .select('id')
  if (error) return { ok: false, code: 'db_error', error: REVIEW_MESSAGES.db_error! }
  if (!updated?.length) return { ok: false, code: 'not_pending', error: REVIEW_MESSAGES.not_pending! }
  return { ok: true }
}

// ─── The claimed brand's own edits ────────────────────────────────────────────

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it to ${max} characters.`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))

const optionalUrl = z
  .union([
    z
      .string()
      .trim()
      .max(2000)
      // Shop sweep: https only. The brand page drops an http link, so taking
      // one here saved a link that never showed.
      .refine((v) => /^https:\/\/\S+\.\S+/i.test(v), 'Enter a full link that starts with https://'),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((v) => (v ? v : null))

export const ownerBrandSchema = z.object({
  description: optionalText(2000),
  website_url: optionalUrl,
  city: optionalText(100),
  state: optionalText(50),
})

const priceField = (label: string) =>
  z.union([z.string(), z.number()]).transform((v, ctx) => {
    const cents = dollarsToCents(v)
    if (!Number.isFinite(cents) || cents <= 0) {
      ctx.addIssue({ code: 'custom', message: `Enter the ${label} price, like 4.99.` })
      return z.NEVER
    }
    return cents
  })

// Same rule as the 211 CHECK (price_low_cents > 0, high >= low), so a bad
// range is refused here before the database refuses it.
export const ownerProductSchema = z
  .object({
    description: optionalText(2000),
    size_text: optionalText(60),
    price_low: priceField('lowest'),
    price_high: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .transform((p, ctx) => {
    const highRaw = p.price_high === null || p.price_high === undefined || p.price_high === '' ? p.price_low / 100 : p.price_high
    const high = dollarsToCents(highRaw)
    if (!Number.isFinite(high) || high <= 0) {
      ctx.addIssue({ code: 'custom', path: ['price_high'], message: 'Enter the highest price, like 6.99.' })
      return z.NEVER
    }
    if (high < p.price_low) {
      ctx.addIssue({ code: 'custom', path: ['price_high'], message: 'The highest price can’t be below the lowest.' })
      return z.NEVER
    }
    return {
      description: p.description,
      size_text: p.size_text,
      price_low_cents: p.price_low,
      price_high_cents: high,
    }
  })

export type OwnerSaveResult =
  | { ok: true }
  | { ok: false; code: 'VALIDATION_ERROR' | 'NOT_YOURS' | 'DB_ERROR'; error: string; fieldErrors?: Record<string, string> }

const NOT_YOURS = 'You don’t manage this brand.'

/** A brand the person holds, or null. */
export async function ownedBrand(db: Db, userId: string, brandId: string) {
  const { data } = await db
    .from('directory_brands')
    .select('id, name, slug, status, description, website_url, city, state, brand_updated_at')
    .eq('id', brandId)
    .eq('claimed_by', userId)
    .maybeSingle()
  return data
}

export async function saveOwnedBrand(db: Db, userId: string, brandId: string, raw: unknown): Promise<OwnerSaveResult> {
  const parsed = ownerBrandSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'Please fix the errors below.', fieldErrors: fieldErrors(parsed.error) }
  }
  // The claimed_by filter is the ownership check, inside the write.
  const { data, error } = await db
    .from('directory_brands')
    .update({ ...parsed.data, brand_updated_at: new Date().toISOString(), updated_by: userId })
    .eq('id', brandId)
    .eq('claimed_by', userId)
    .select('id')
  if (error) return { ok: false, code: 'DB_ERROR', error: 'Could not save. Try again.' }
  if (!data?.length) return { ok: false, code: 'NOT_YOURS', error: NOT_YOURS }
  return { ok: true }
}

export async function saveOwnedProduct(
  db: Db,
  userId: string,
  productId: string,
  raw: unknown
): Promise<OwnerSaveResult> {
  const parsed = ownerProductSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'Please fix the errors below.', fieldErrors: fieldErrors(parsed.error) }
  }
  const { data: product } = await db
    .from('directory_products')
    .select('id, brand_id, directory_brands!inner(claimed_by)')
    .eq('id', productId)
    .maybeSingle()
  const holder = (product?.directory_brands as { claimed_by: string | null } | null)?.claimed_by
  if (!product || holder !== userId) return { ok: false, code: 'NOT_YOURS', error: NOT_YOURS }

  const now = new Date().toISOString()
  const { error } = await db
    .from('directory_products')
    .update({ ...parsed.data, updated_by: userId })
    .eq('id', productId)
  if (error) {
    // 23514: the 211 price range CHECK, should the schema above ever miss.
    if (error.code === '23514') {
      return { ok: false, code: 'VALIDATION_ERROR', error: 'Please fix the errors below.', fieldErrors: { price_high: 'The highest price can’t be below the lowest.' } }
    }
    return { ok: false, code: 'DB_ERROR', error: 'Could not save. Try again.' }
  }
  await db
    .from('directory_brands')
    .update({ brand_updated_at: now })
    .eq('id', product.brand_id)
    .eq('claimed_by', userId)
  return { ok: true }
}
