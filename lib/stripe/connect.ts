import type Stripe from 'stripe'

// Ticket 224: Stripe Connect for Shop sellers.
//
// Each seller gets a connected account the platform controls, with the
// Express Dashboard: Stripe collects identity, tax ID and bank details (we
// never see a full bank number), BLACQList pays the Connect fees and covers
// losses (fees-and-payouts.md §9), and payouts go weekly on Monday.
//
// Test mode only until go-live (ticket 229): startPayoutsAllowed() refuses a
// live key, so no real account can be made from this code before then.
//
// The pure parts (the create params, the sync patch, the requirement labels)
// are here so the tests can pin them without Stripe.

/** True when the deployment's Stripe key is live. Only the prefix is read. */
export function stripeKeyIsLive(key = process.env.STRIPE_SECRET_KEY ?? ''): boolean {
  return /^(sk|rk)_live_/.test(key)
}

/** Shop payouts are test mode only until ticket 229 (founder, no real money until CPA + attorney). */
export function startPayoutsAllowed(key = process.env.STRIPE_SECRET_KEY ?? ''): boolean {
  return key !== '' && !stripeKeyIsLive(key)
}

/** Payouts go to the seller's bank once a week, on Monday (founder 2026-11-15). */
export const PAYOUT_SCHEDULE = { interval: 'weekly', weekly_anchor: 'monday' } as const

/**
 * The account a new seller gets. US only (non-US sellers are out of scope).
 *
 * Accounts v2: Stripe refuses v1 account creation for new Connect platforms
 * (checked in test mode 2026-12-11). Everything after creation still uses v1
 * on the same acct_ id: retrieve, Account Links, login links, the payout
 * schedule, and the v1 account.updated event the webhook listens for.
 *
 *   dashboard express + fees/losses on the application = the v1 controller
 *   {fees: application, losses: application, stripe_dashboard: express}.
 *   merchant card_payments + recipient stripe_transfers = v1 card_payments +
 *   transfers, which separate charges and transfers (227) need.
 *
 * v2 has no payout schedule, so PAYOUT_SCHEDULE is set with a v1 update right
 * after (ensureConnectedAccount). v2 also needs a contact email when the
 * recipient configuration is asked for.
 */
export function connectedAccountParams(input: {
  listingId: string
  email: string
  shopName: string
}): Stripe.V2.Core.AccountCreateParams {
  return {
    contact_email: input.email,
    display_name: input.shopName,
    dashboard: 'express',
    identity: { country: 'us' },
    defaults: {
      currency: 'usd',
      responsibilities: { fees_collector: 'application', losses_collector: 'application' },
    },
    configuration: {
      merchant: { capabilities: { card_payments: { requested: true } } },
      recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
    },
    metadata: { listing_id: input.listingId, source: 'shop_seller_onboarding' },
  }
}

/** What we keep from a Stripe account. */
export interface AccountSyncPatch {
  charges_enabled: boolean
  payouts_enabled: boolean
  details_submitted: boolean
  requirements: {
    currently_due: string[]
    past_due: string[]
    eventually_due: string[]
    pending_verification: string[]
    current_deadline: number | null
  }
  disabled_reason: string | null
}

export function accountSyncPatch(account: Stripe.Account): AccountSyncPatch {
  const r = account.requirements
  return {
    charges_enabled: account.charges_enabled ?? false,
    payouts_enabled: account.payouts_enabled ?? false,
    details_submitted: account.details_submitted ?? false,
    requirements: {
      currently_due: r?.currently_due ?? [],
      past_due: r?.past_due ?? [],
      eventually_due: r?.eventually_due ?? [],
      pending_verification: r?.pending_verification ?? [],
      current_deadline: r?.current_deadline ?? null,
    },
    disabled_reason: r?.disabled_reason ?? null,
  }
}

/** The stored requirements hash, read back safely. */
export function storedRequirements(json: unknown): AccountSyncPatch['requirements'] {
  const o = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const list = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).filter((x): x is string => typeof x === 'string') : [])
  return {
    currently_due: list('currently_due'),
    past_due: list('past_due'),
    eventually_due: list('eventually_due'),
    pending_verification: list('pending_verification'),
    current_deadline: typeof o.current_deadline === 'number' ? o.current_deadline : null,
  }
}

/** What Stripe needs now: past due first, then currently due. */
export function outstanding(req: AccountSyncPatch['requirements']): string[] {
  return [...new Set([...req.past_due, ...req.currently_due])]
}

// Stripe requirement keys → plain words for the "Stripe Needs …" line.
// Matched by the first rule whose test passes.
const REQUIREMENT_LABELS: [RegExp, string][] = [
  [/^external_account/, 'Your Bank Account'],
  [/verification\.(additional_)?document/, 'a Photo ID'],
  [/(ssn_last_4|id_number|tax_id)/, 'Your Tax ID'],
  [/\.dob\./, 'Your Date of Birth'],
  [/\.address\./, 'Your Address'],
  [/\.phone$/, 'a Phone Number'],
  [/\.email$/, 'an Email Address'],
  [/(first_name|last_name)$/, 'Your Name'],
  [/^business_profile\.(url|product_description)/, 'Your Business Website'],
  [/^business_profile\.mcc/, 'Your Business Type'],
  [/^business_type/, 'Your Business Type'],
  [/^tos_acceptance/, 'Your OK on Stripe’s Terms'],
  [/^(representative|owners|directors|executives)/, 'Details About Your Business Owners'],
  [/^company\./, 'Your Business Details'],
]

export function requirementLabel(key: string): string {
  for (const [test, label] of REQUIREMENT_LABELS) if (test.test(key)) return label
  return 'More Details'
}

/** The distinct plain-word needs, in Stripe's order. */
export function requirementLabels(keys: string[]): string[] {
  return [...new Set(keys.map(requirementLabel))]
}

/** Bank and tax ID, as Stripe holds them (INFORM: we rely on Stripe for both). */
export function stripeHoldsBankAndTax(account: Stripe.Account): { bank: boolean; taxId: boolean } {
  const bank =
    (account.external_accounts?.data?.length ?? 0) > 0 &&
    !outstanding(accountSyncPatch(account).requirements).some((k) => k.startsWith('external_account'))
  const taxId = Boolean(
    account.company?.tax_id_provided ||
      account.individual?.id_number_provided ||
      account.individual?.ssn_last_4_provided
  )
  return { bank, taxId }
}
