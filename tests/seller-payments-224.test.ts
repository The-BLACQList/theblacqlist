// Ticket 224: seller payments onboarding. The pure parts: INFORM thresholds
// and steps, the Stripe account params, the setup steps and status card, the
// access rule, the forms, and the Seller Agreement copy staying in step with
// the doc. The webhook and its handlers are in connect-webhook-224.test.ts.

import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))

import {
  INFORM_STATUS_LABELS,
  addMonths,
  disclosureAddress,
  informDueAt,
  informWindow,
  nextInformStep,
  parseInformForm,
  type InformForm,
  type InformSale,
} from '@/lib/marketplace/inform'
import {
  PAYOUT_SCHEDULE,
  accountSyncPatch,
  connectedAccountParams,
  outstanding,
  requirementLabel,
  requirementLabels,
  startPayoutsAllowed,
  stripeHoldsBankAndTax,
  stripeKeyIsLive,
} from '@/lib/stripe/connect'
import {
  parseShippingProfileForm,
  setupSteps,
  statusCard,
  agreementOutdated,
  type SellerAccountRow,
  type SetupFacts,
} from '@/lib/marketplace/sellerSetup'
import { NOT_YOUR_PAGE, UPGRADE_TO_SELL, decideSellerAccess } from '@/lib/marketplace/sellerAccess'
import { agreementBlocks, extractSellerAgreement, inlineParts } from '@/lib/marketplace/sellerAgreementSource'
import { SELLER_AGREEMENT_MARKDOWN, SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'
import { onboardingUrls } from '@/lib/marketplace/sellerStripe'
import type Stripe from 'stripe'

const NOW = new Date('2026-12-11T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

/** n sales of `cents` each, one a day going back from `end`. */
function sales(n: number, cents: number, end = NOW): InformSale[] {
  return Array.from({ length: n }, (_, i) => ({ at: new Date(end.getTime() - i * DAY), cents }))
}

describe('INFORM: high volume', () => {
  it('flags 200 sales and $5,000 in 12 months, not 199', () => {
    expect(informWindow(sales(200, 2500), NOW).highVolume).toBe(true)
    expect(informWindow(sales(199, 5000), NOW).highVolume).toBe(false)
  })

  it('needs both thresholds in the same window', () => {
    // 200 sales but $4,999.99.
    const short = sales(200, 2500)
    short[0] = { ...short[0]!, cents: 2499 }
    expect(informWindow(short, NOW).highVolume).toBe(false)
    // 100 sales a year apart twice: no single 12-month window has 200.
    const split = [...sales(100, 5000, addMonths(NOW, -1)), ...sales(100, 5000, addMonths(NOW, -14))]
    expect(informWindow(split, NOW).highVolume).toBe(false)
  })

  it('counts any 12-month window in the last 24 months, but not before', () => {
    const lastYear = sales(200, 2500, addMonths(NOW, -14))
    const r = informWindow(lastYear, NOW)
    expect(r.highVolume).toBe(true)
    expect(r.trailingCount).toBe(0)
    expect(informWindow(sales(200, 2500, addMonths(NOW, -30)), NOW).highVolume).toBe(false)
  })

  it('reports the trailing 12 months for the stored counts', () => {
    const r = informWindow([...sales(3, 1000), ...sales(2, 9999, addMonths(NOW, -13))], NOW)
    expect(r).toEqual({ highVolume: false, trailingCount: 3, trailingCents: 3000 })
  })

  it('adds months on the calendar, clamped to the month end', () => {
    expect(addMonths(new Date('2026-03-31T00:00:00Z'), -1).toISOString()).toBe('2026-02-28T00:00:00.000Z')
    expect(addMonths(new Date('2026-12-11T12:00:00Z'), -24).toISOString()).toBe('2024-12-11T12:00:00.000Z')
  })
})

describe('INFORM: the nightly step', () => {
  const at = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString()

  it('asks a new high-volume seller and gives 10 days', () => {
    const s = nextInformStep({ inform_status: 'not_required', inform_required_at: null, inform_certified_at: null }, true, NOW)
    expect(s).toEqual({ patch: { inform_status: 'required', inform_required_at: NOW.toISOString() }, notice: 'required' })
    expect(informDueAt({ inform_status: 'required', inform_required_at: NOW.toISOString(), inform_certified_at: null })).toEqual(
      new Date(NOW.getTime() + 10 * DAY)
    )
    expect(nextInformStep({ inform_status: 'not_required', inform_required_at: null, inform_certified_at: null }, false, NOW).patch).toBeNull()
  })

  it('pauses sales after 10 days, not before', () => {
    const state = (d: number) => ({ inform_status: 'required' as const, inform_required_at: at(d), inform_certified_at: null })
    expect(nextInformStep(state(9.9), true, NOW).patch).toBeNull()
    expect(nextInformStep(state(10), true, NOW)).toEqual({ patch: { inform_status: 'suspended' }, notice: 'suspended' })
  })

  it('asks again a year after the last check', () => {
    const state = (d: number) => ({ inform_status: 'verified' as const, inform_required_at: at(400), inform_certified_at: at(d) })
    expect(nextInformStep(state(364), false, NOW).patch).toBeNull()
    expect(nextInformStep(state(365), false, NOW).notice).toBe('yearly')
  })

  it('leaves a paused seller alone until the details come', () => {
    expect(nextInformStep({ inform_status: 'suspended', inform_required_at: at(30), inform_certified_at: null }, true, NOW)).toEqual({
      patch: null,
      notice: null,
    })
  })

  it('never says "verified" to a seller', () => {
    for (const label of Object.values(INFORM_STATUS_LABELS)) expect(label.toLowerCase()).not.toContain('verified')
  })
})

describe('INFORM: the details form and disclosure', () => {
  const form: InformForm = {
    legal_name: 'Golden Hour Goods LLC',
    line1: '1 Main St',
    line2: '',
    city: 'Atlanta',
    state: 'ga',
    postal_code: '30303',
    contact_email: 'Hello@Example.com',
    contact_phone: '(555) 010-0100',
    home_address_only: false,
    personal_phone_only: true,
  }

  it('takes a good form', () => {
    const r = parseInformForm(form)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.details.address).toEqual({ line1: '1 Main St', city: 'Atlanta', state: 'GA', postal_code: '30303', country: 'US' })
    expect(r.contactEmail).toBe('hello@example.com')
    expect(r.details.personal_phone_only).toBe(true)
  })

  it('refuses what it cannot use', () => {
    expect(parseInformForm({ ...form, state: 'ZZ' }).ok).toBe(false)
    expect(parseInformForm({ ...form, postal_code: '3030' }).ok).toBe(false)
    expect(parseInformForm({ ...form, contact_email: 'nope' }).ok).toBe(false)
    expect(parseInformForm({ ...form, contact_phone: '555-0100' }).ok).toBe(false)
    expect(parseInformForm({ ...form, line1: ' ' }).ok).toBe(false)
  })

  it('writes the address lines for the product page', () => {
    expect(disclosureAddress({ name: 'x', line1: '1 Main St', city: 'Atlanta', state: 'GA', postal_code: '30303', country: 'US' })).toEqual([
      '1 Main St',
      'Atlanta, GA 30303',
      'United States',
    ])
    expect(disclosureAddress({ name: 'x', state: 'GA', country: 'US' })).toEqual(['GA', 'United States'])
  })
})

describe('Stripe Connect account', () => {
  it('makes a US Express-dashboard account (Accounts v2) paid weekly on Monday', () => {
    const p = connectedAccountParams({ listingId: 'l1', email: 'a@b.co', shopName: 'Golden Hour' })
    expect(p).toMatchObject({ contact_email: 'a@b.co', display_name: 'Golden Hour', dashboard: 'express', identity: { country: 'us' } })
    expect(p.defaults?.responsibilities).toEqual({ fees_collector: 'application', losses_collector: 'application' })
    expect(p.configuration).toEqual({
      merchant: { capabilities: { card_payments: { requested: true } } },
      recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
    })
    expect(p.metadata).toMatchObject({ listing_id: 'l1' })
    expect(PAYOUT_SCHEDULE).toEqual({ interval: 'weekly', weekly_anchor: 'monday' })
  })

  it('starts payouts in test mode only', () => {
    expect(startPayoutsAllowed('sk_test_x')).toBe(true)
    expect(startPayoutsAllowed('rk_test_x')).toBe(true)
    expect(startPayoutsAllowed('sk_live_x')).toBe(false)
    expect(startPayoutsAllowed('rk_live_x')).toBe(false)
    expect(startPayoutsAllowed('')).toBe(false)
    expect(stripeKeyIsLive('sk_live_x')).toBe(true)
  })

  it('sends the seller back to /dashboard/sell', () => {
    expect(onboardingUrls('abc', 'https://x.test')).toEqual({
      return_url: 'https://x.test/dashboard/sell/stripe/return?listing=abc',
      refresh_url: 'https://x.test/dashboard/sell/stripe/refresh?listing=abc',
    })
  })

  it('puts what Stripe needs in plain words', () => {
    expect(requirementLabel('external_account')).toBe('Your Bank Account')
    expect(requirementLabel('individual.verification.document')).toBe('a Photo ID')
    expect(requirementLabel('individual.ssn_last_4')).toBe('Your Tax ID')
    expect(requirementLabel('individual.dob.day')).toBe('Your Date of Birth')
    expect(requirementLabel('something.new')).toBe('More Details')
    expect(requirementLabels(['individual.dob.day', 'individual.dob.month', 'external_account'])).toEqual([
      'Your Date of Birth',
      'Your Bank Account',
    ])
  })

  it('keeps what matters from the account, past due first', () => {
    const account = {
      charges_enabled: true,
      payouts_enabled: false,
      details_submitted: true,
      requirements: { currently_due: ['a', 'b'], past_due: ['b', 'c'], eventually_due: [], pending_verification: [], current_deadline: 99, disabled_reason: 'requirements.past_due' },
    } as unknown as Stripe.Account
    const patch = accountSyncPatch(account)
    expect(patch.disabled_reason).toBe('requirements.past_due')
    expect(outstanding(patch.requirements)).toEqual(['b', 'c', 'a'])
  })

  it('reads bank and tax ID from Stripe for INFORM', () => {
    const base = { requirements: { currently_due: [], past_due: [] } }
    expect(
      stripeHoldsBankAndTax({ ...base, external_accounts: { data: [{}] }, individual: { ssn_last_4_provided: true } } as unknown as Stripe.Account)
    ).toEqual({ bank: true, taxId: true })
    expect(
      stripeHoldsBankAndTax({
        requirements: { currently_due: ['external_account'], past_due: [] },
        external_accounts: { data: [{}] },
      } as unknown as Stripe.Account)
    ).toEqual({ bank: false, taxId: false })
  })
})

describe('setup steps and status card', () => {
  const account = (over: Partial<SellerAccountRow> = {}): SellerAccountRow => ({
    listing_id: 'l1',
    stripe_account_id: null,
    charges_enabled: false,
    payouts_enabled: false,
    details_submitted: false,
    requirements: {},
    disabled_reason: null,
    deauthorized_at: null,
    agreement_version: null,
    agreement_accepted_at: null,
    return_policy: null,
    contact_email: null,
    contact_phone: null,
    inform_status: 'not_required',
    inform_required_at: null,
    inform_certified_at: null,
    inform_details: null,
    vacation_mode: false,
    ...over,
  })
  const facts = (a: SellerAccountRow | null, over: Partial<SetupFacts> = {}): SetupFacts => ({
    account: a,
    shippingProfiles: 0,
    products: 0,
    approved: 0,
    trusted: false,
    ...over,
  })
  const signed = { agreement_version: SELLER_AGREEMENT_VERSION, agreement_accepted_at: NOW.toISOString() }
  const paid = { stripe_account_id: 'acct_1', details_submitted: true, charges_enabled: true, payouts_enabled: true }
  const states = (f: SetupFacts) => setupSteps(f).map((s) => s.state)

  it('starts at the agreement', () => {
    expect(states(facts(null))).toEqual(['next', 'todo', 'todo', 'todo', 'todo'])
    expect(statusCard(facts(null), setupSteps(facts(null)))).toBeNull()
  })

  it('asks again when the agreement version changes', () => {
    expect(states(facts(account({ agreement_version: 'draft-2000-01-01', agreement_accepted_at: NOW.toISOString() })))[0]).toBe('next')
    const old = facts(account({ agreement_version: 'draft-2000-01-01', agreement_accepted_at: NOW.toISOString() }))
    expect(statusCard(old, setupSteps(old))).toEqual({ kind: 'agreement_update' })
    expect(agreementOutdated(old.account)).toBe(true)
    expect(agreementOutdated(null)).toBe(false)
    expect(agreementOutdated(facts(null).account)).toBe(false)
  })

  it('waits on Stripe once details are in, and says what is missing', () => {
    const f = facts(account({ ...signed, stripe_account_id: 'acct_1', details_submitted: true, requirements: { currently_due: ['external_account'] } }))
    const steps = setupSteps(f)
    expect(steps.map((s) => s.state)).toEqual(['done', 'waiting', 'next', 'todo', 'todo'])
    expect(statusCard(f, steps)).toEqual({ kind: 'payouts_paused', needs: ['Your Bank Account'] })
    const checking = facts(account({ ...signed, stripe_account_id: 'acct_1', details_submitted: true }))
    expect(statusCard(checking, setupSteps(checking))).toEqual({ kind: 'payouts_checking' })
  })

  it('shows the first-products review once the steps are done', () => {
    const f = facts(account({ ...signed, ...paid, return_policy: '30_days' }), { shippingProfiles: 1, products: 2, approved: 1 })
    const steps = setupSteps(f)
    expect(steps.every((s) => s.state === 'done')).toBe(true)
    expect(statusCard(f, steps)).toEqual({ kind: 'in_review', approved: 1 })
    expect(statusCard({ ...f, approved: 3 }, steps)).toEqual({ kind: 'selling' })
    expect(statusCard({ ...f, trusted: true }, steps)).toEqual({ kind: 'selling' })
  })

  it('puts payouts and INFORM ahead of the review card', () => {
    const f = facts(account({ ...signed, ...paid, return_policy: 'none', inform_status: 'required', inform_required_at: NOW.toISOString() }), {
      shippingProfiles: 1,
      products: 1,
    })
    expect(statusCard(f, setupSteps(f))).toMatchObject({ kind: 'inform_needed', status: 'required' })
    const gone = facts(account({ ...signed, ...paid, deauthorized_at: NOW.toISOString() }))
    expect(statusCard(gone, setupSteps(gone))).toEqual({ kind: 'disconnected' })
    expect(states(gone)[1]).toBe('next')
  })
})

describe('who may sell', () => {
  it('refuses a page that is not the owner’s, and offers Growth below it', () => {
    expect(decideSellerAccess(null)).toEqual({ ok: false, error: NOT_YOUR_PAGE })
    expect(decideSellerAccess({ tier: 'free' })).toEqual({ ok: false, error: UPGRADE_TO_SELL, upgrade: true })
    expect(decideSellerAccess({ tier: 'starter' })).toMatchObject({ upgrade: true })
    expect(decideSellerAccess({ tier: 'growth' })).toEqual({ ok: true })
    expect(decideSellerAccess({ tier: 'premium' })).toEqual({ ok: true })
  })
})

describe('shipping step form', () => {
  const f = { name: 'Standard', base: '5.50', additional: '', days_min: '1', days_max: '3' }
  it('reads dollars and days', () => {
    expect(parseShippingProfileForm(f)).toEqual({
      ok: true,
      profile: { name: 'Standard', base_cents: 550, additional_item_cents: 0, processing_days_min: 1, processing_days_max: 3 },
    })
  })
  it('refuses bad costs and days', () => {
    expect(parseShippingProfileForm({ ...f, base: 'five' }).ok).toBe(false)
    expect(parseShippingProfileForm({ ...f, days_min: '4', days_max: '2' }).ok).toBe(false)
    expect(parseShippingProfileForm({ ...f, days_max: '11' }).ok).toBe(false)
    expect(parseShippingProfileForm({ ...f, name: ' ' }).ok).toBe(false)
  })
})

describe('Seller Agreement text', () => {
  it('matches the doc (run scripts/marketplace/gen-seller-agreement.ts after editing it)', () => {
    const doc = fs.readFileSync(path.join(process.cwd(), 'docs/blacqlist/legal/marketplace/seller-agreement.md'), 'utf8')
    const { version, markdown } = extractSellerAgreement(doc)
    expect(SELLER_AGREEMENT_VERSION).toBe(version)
    expect(SELLER_AGREEMENT_MARKDOWN).toBe(markdown)
  })

  it('names the LLC and shows no raw placeholder on the page', () => {
    expect(SELLER_AGREEMENT_MARKDOWN).toContain('BLACQList, LLC')
    const shown = agreementBlocks(SELLER_AGREEMENT_MARKDOWN)
      .flatMap((b) => (b.kind === 'list' ? b.items : [b.text]))
      .flatMap((t) => inlineParts(t))
      .filter((p) => p.kind === 'text' || p.kind === 'code' || p.kind === 'bold')
    expect(shown.filter((p) => /[{}]/.test(p.text))).toEqual([])
    expect(inlineParts('to `{Notice address}`.')[1]).toEqual({ kind: 'blank', text: 'Notice address' })
  })

  it('shows counsel notes as Draft Note pills', () => {
    expect(inlineParts('Text `[Assumption]` and **bold** `code`')).toEqual([
      { kind: 'text', text: 'Text ' },
      { kind: 'note', text: 'Assumption' },
      { kind: 'text', text: ' and ' },
      { kind: 'bold', text: 'bold' },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'code' },
    ])
    const blocks = agreementBlocks(SELLER_AGREEMENT_MARKDOWN)
    expect(blocks[0]).toEqual({ kind: 'heading', text: '1. Who this agreement is between' })
    expect(blocks.some((b) => b.kind === 'list' && !b.ordered)).toBe(true)
    expect(blocks.find((b) => b.kind === 'list' && b.ordered)).toMatchObject({ items: [expect.stringMatching(/^reversing/), expect.anything(), expect.anything(), expect.anything()] })
  })
})
