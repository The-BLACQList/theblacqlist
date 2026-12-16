// Ticket 224: the seller's five setup steps on /dashboard/sell (R3-5 A), and
// the status card above them. The step and card logic is pure so the tests
// pin it; loadSellerSetup reads what it needs with the service client, after
// the caller has checked the page belongs to the signed-in owner.

import type { createServiceClient } from '@/lib/supabase/server'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'
import { outstanding, requirementLabels, storedRequirements } from '@/lib/stripe/connect'
import { informDueAt, type InformStatus } from '@/lib/marketplace/inform'
import { dollarsToCents } from '@/lib/marketplace/directorySchema'

type Service = ReturnType<typeof createServiceClient>

/** The new-seller review covers this many first products (ticket 223). */
export const FIRST_REVIEW_COUNT = 3

export const RETURN_POLICIES = ['none', '14_days', '30_days'] as const
export type ReturnPolicy = (typeof RETURN_POLICIES)[number]
export const RETURN_POLICY_LABELS: Record<ReturnPolicy, string> = {
  '14_days': '14 Days',
  '30_days': '30 Days',
  none: 'No Returns',
}

export interface SellerAccountRow {
  listing_id: string
  stripe_account_id: string | null
  charges_enabled: boolean
  payouts_enabled: boolean
  details_submitted: boolean
  requirements: unknown
  disabled_reason: string | null
  deauthorized_at: string | null
  agreement_version: string | null
  agreement_accepted_at: string | null
  return_policy: string | null
  contact_email: string | null
  contact_phone: string | null
  inform_status: string
  inform_required_at: string | null
  inform_certified_at: string | null
  inform_details: unknown
  /** Shop round 2, 2e: on, the shop's items are not for sale. */
  vacation_mode: boolean
}

export const SELLER_ACCOUNT_COLUMNS =
  'listing_id, stripe_account_id, charges_enabled, payouts_enabled, details_submitted, requirements, disabled_reason, deauthorized_at, agreement_version, agreement_accepted_at, return_policy, contact_email, contact_phone, inform_status, inform_required_at, inform_certified_at, inform_details, vacation_mode'

export interface SetupFacts {
  account: SellerAccountRow | null
  shippingProfiles: number
  /** Products not archived. */
  products: number
  /** Approved products. */
  approved: number
  trusted: boolean
}

export type StepKey = 'agreement' | 'payouts' | 'shipping' | 'returns' | 'product'
export type StepState = 'done' | 'next' | 'waiting' | 'todo'

export interface SetupStep {
  key: StepKey
  state: StepState
}

type AgreementFields = Pick<SellerAccountRow, 'agreement_version' | 'agreement_accepted_at'>

export function agreementCurrent(account: AgreementFields | null | undefined): boolean {
  return account?.agreement_version === SELLER_AGREEMENT_VERSION && account.agreement_accepted_at !== null
}

/**
 * The seller accepted an earlier version and not this one. Founder
 * 2026-12-12: payouts wait until they accept the current text (the transfer
 * job checks agreementCurrent); sales carry on and the money is held.
 */
export function agreementOutdated(account: AgreementFields | null | undefined): boolean {
  return Boolean(account?.agreement_accepted_at) && !agreementCurrent(account)
}

export function payoutsReady(account: SellerAccountRow | null): boolean {
  return Boolean(account?.stripe_account_id && account.charges_enabled && account.payouts_enabled && !account.deauthorized_at)
}

/**
 * Each step is done or not on its own facts; the first one not done is
 * "next". Payouts started but not on yet (Stripe checking) is "waiting".
 */
export function setupSteps(f: SetupFacts): SetupStep[] {
  const done: Record<StepKey, boolean> = {
    agreement: agreementCurrent(f.account),
    payouts: payoutsReady(f.account),
    shipping: f.shippingProfiles > 0,
    returns: Boolean(f.account?.return_policy),
    product: f.products > 0,
  }
  const order: StepKey[] = ['agreement', 'payouts', 'shipping', 'returns', 'product']
  let nextGiven = false
  return order.map((key) => {
    if (done[key]) return { key, state: 'done' }
    if (key === 'payouts' && f.account?.details_submitted && !f.account.deauthorized_at) {
      return { key, state: 'waiting' }
    }
    if (!nextGiven) {
      nextGiven = true
      return { key, state: 'next' }
    }
    return { key, state: 'todo' }
  })
}

export type StatusCard =
  | { kind: 'payouts_paused'; needs: string[] }
  | { kind: 'payouts_checking' }
  | { kind: 'disconnected' }
  | { kind: 'agreement_update' }
  | { kind: 'inform_needed'; status: InformStatus; dueAt: Date | null }
  | { kind: 'in_review'; approved: number }
  | { kind: 'selling' }
  | null

/**
 * The one card that matters most now. Payout problems first (nothing sells
 * without them), then INFORM, then the first-products review.
 */
export function statusCard(f: SetupFacts, steps: SetupStep[]): StatusCard {
  const a = f.account
  if (a?.deauthorized_at) return { kind: 'disconnected' }
  if (agreementOutdated(a)) return { kind: 'agreement_update' }
  if (a?.stripe_account_id && a.details_submitted && !(a.charges_enabled && a.payouts_enabled)) {
    const needs = requirementLabels(outstanding(storedRequirements(a.requirements)))
    return needs.length > 0 ? { kind: 'payouts_paused', needs } : { kind: 'payouts_checking' }
  }
  if (a && (a.inform_status === 'required' || a.inform_status === 'suspended')) {
    return {
      kind: 'inform_needed',
      status: a.inform_status,
      dueAt: informDueAt({
        inform_status: a.inform_status,
        inform_required_at: a.inform_required_at,
        inform_certified_at: a.inform_certified_at,
      }),
    }
  }
  if (steps.every((s) => s.state === 'done')) {
    return !f.trusted && f.approved < FIRST_REVIEW_COUNT ? { kind: 'in_review', approved: f.approved } : { kind: 'selling' }
  }
  return null
}

export interface SellableListing {
  id: string
  name: string
  tier: string
}

/** Pages this owner can sell from: Growth and up. */
export function canSellFrom(listing: { tier: string | null }): boolean {
  return sellsPublicly(listing.tier)
}

export async function loadSellerSetup(service: Service, listingId: string): Promise<SetupFacts> {
  const [account, profiles, products, status] = await Promise.all([
    service.from('seller_accounts').select(SELLER_ACCOUNT_COLUMNS).eq('listing_id', listingId).maybeSingle(),
    service.from('shipping_profiles').select('id', { count: 'exact', head: true }).eq('listing_id', listingId),
    service.from('marketplace_products').select('review_status').eq('listing_id', listingId).neq('status', 'archived'),
    service.from('seller_status').select('trust').eq('listing_id', listingId).maybeSingle(),
  ])
  const rows = (products.data ?? []) as { review_status: string }[]
  return {
    account: (account.data as SellerAccountRow | null) ?? null,
    shippingProfiles: profiles.count ?? 0,
    products: rows.length,
    approved: rows.filter((r) => r.review_status === 'approved').length,
    trusted: status.data?.trust === 'trusted',
  }
}

// ─── Step 3: the first shipping profile ─────────────────────────────────────

export interface ShippingProfileInput {
  name: string
  base_cents: number
  additional_item_cents: number
  processing_days_min: number
  processing_days_max: number
}

/** The setup step's short shipping form. Blank costs mean free. */
export function parseShippingProfileForm(f: {
  name: string
  base: string
  additional: string
  days_min: string
  days_max: string
}): { ok: true; profile: ShippingProfileInput } | { ok: false; error: string } {
  const name = f.name.trim()
  if (name.length < 1 || name.length > 80) return { ok: false, error: 'Name this shipping profile (80 characters or fewer).' }
  const cost = (v: string) => (v.trim() === '' ? 0 : dollarsToCents(v))
  const base = cost(f.base)
  const additional = cost(f.additional)
  if (!Number.isFinite(base) || !Number.isFinite(additional)) return { ok: false, error: 'Enter shipping costs like 5 or 5.50.' }
  const min = Number(f.days_min || '1')
  const max = Number(f.days_max || '3')
  if (![min, max].every((d) => Number.isInteger(d) && d >= 1 && d <= 10) || min > max) {
    return { ok: false, error: 'Pick 1 to 10 days to ship, the shorter number first.' }
  }
  return {
    ok: true,
    profile: { name, base_cents: base, additional_item_cents: additional, processing_days_min: min, processing_days_max: max },
  }
}
