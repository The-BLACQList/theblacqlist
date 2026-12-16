'use server'

// Ticket 224: the actions behind the five steps on /dashboard/sell. Each one
// checks the page through sellerListing() (owner, not deleted, Growth or up,
// Shop and cart on) and then writes seller_accounts with the service role:
// sellers read their row under RLS but never write it.

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { parseInformForm } from '@/lib/marketplace/inform'
import { sellerListing } from '@/lib/marketplace/sellerAccess'
import { insertShippingProfile } from '@/lib/marketplace/shippingProfileInsert'
import { SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'
import { RETURN_POLICIES, parseShippingProfileForm, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { ensureConnectedAccount, onboardingLink } from '@/lib/marketplace/sellerStripe'
import { stripe } from '@/lib/stripe/client'
import { startPayoutsAllowed, stripeHoldsBankAndTax } from '@/lib/stripe/connect'
import { createServiceClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'

export type SellerStepState = { ok: true; message?: string } | { error: string } | null

const SOMETHING_WRONG = 'Something went wrong. Please try again.'
const str = (fd: FormData, k: string) => fd.get(k)?.toString() ?? ''

function done(message?: string): SellerStepState {
  revalidatePath('/dashboard/sell')
  return { ok: true, ...(message ? { message } : {}) }
}

/** Step 1: sign the current Seller Agreement. */
export async function acceptSellerAgreementAction(_prev: unknown, fd: FormData): Promise<SellerStepState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  if (str(fd, 'agree') !== 'on') return { error: 'Tick the box to accept the Seller Agreement.' }
  // The page showed an older text than the one now in force.
  if (str(fd, 'version') !== SELLER_AGREEMENT_VERSION) return { error: 'The Seller Agreement changed. Please read it again.' }

  const { error } = await createServiceClient()
    .from('seller_accounts')
    .upsert(
      {
        listing_id: access.listing.id,
        agreement_version: SELLER_AGREEMENT_VERSION,
        agreement_accepted_at: new Date().toISOString(),
        agreement_accepted_by: access.userId,
      },
      { onConflict: 'listing_id' }
    )
  if (error) return { error: SOMETHING_WRONG }
  return done()
}

/** Step 2: make the connected account (once) and send the seller to Stripe. */
export async function startPayoutsAction(_prev: unknown, fd: FormData): Promise<SellerStepState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  // Test mode only until ticket 229 (no real money until CPA + attorney).
  if (!startPayoutsAllowed()) return { error: 'Payouts are not open yet. We will email you when they are.' }

  const service = createServiceClient()
  let url: string
  try {
    const made = await ensureConnectedAccount(service, {
      listingId: access.listing.id,
      shopName: access.listing.name,
      email: access.email,
    })
    if ('error' in made) return { error: made.error }
    url = await onboardingLink(made.accountId, access.listing.id)
  } catch (err) {
    console.error('[sell] start payouts failed:', err instanceof Error ? err.message : err)
    return { error: SOMETHING_WRONG }
  }
  redirect(url)
}

/** See Payouts: a one-time sign-in link to the seller's Express Dashboard. */
export async function seePayoutsAction(_prev: unknown, fd: FormData): Promise<SellerStepState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const { data: row } = await createServiceClient()
    .from('seller_accounts')
    .select('stripe_account_id, details_submitted, deauthorized_at')
    .eq('listing_id', access.listing.id)
    .maybeSingle()
  if (!row?.stripe_account_id || !row.details_submitted || row.deauthorized_at) {
    return { error: 'Finish Payouts with Stripe first.' }
  }
  let url: string
  try {
    url = (await stripe.accounts.createLoginLink(row.stripe_account_id)).url
  } catch (err) {
    console.error('[sell] login link failed:', err instanceof Error ? err.message : err)
    return { error: SOMETHING_WRONG }
  }
  redirect(url)
}

/** Step 3: the page's first shipping profile. More can be added in the product editor. */
export async function saveShippingProfileAction(_prev: unknown, fd: FormData): Promise<SellerStepState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const parsed = parseShippingProfileForm({
    name: str(fd, 'name'),
    base: str(fd, 'base'),
    additional: str(fd, 'additional'),
    days_min: str(fd, 'days_min'),
    days_max: str(fd, 'days_max'),
  })
  if (!parsed.ok) return { error: parsed.error }
  const made = await insertShippingProfile(createServiceClient(), access.listing.id, parsed.profile)
  if (!made) return { error: SOMETHING_WRONG }
  return done()
}

/** Step 4: the shop's return policy. */
export async function saveReturnPolicyAction(_prev: unknown, fd: FormData): Promise<SellerStepState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const policy = str(fd, 'return_policy') as ReturnPolicy
  if (!RETURN_POLICIES.includes(policy)) return { error: 'Pick a return policy.' }
  const { error } = await createServiceClient()
    .from('seller_accounts')
    .upsert({ listing_id: access.listing.id, return_policy: policy }, { onConflict: 'listing_id' })
  if (error) return { error: SOMETHING_WRONG }
  return done()
}

/**
 * INFORM: the seller's details. Bank and tax ID come from Stripe, so the
 * details only count once Stripe holds both. A suspended seller who sends
 * them is back on sale; a yearly check renews the date.
 */
export async function saveInformDetailsAction(_prev: unknown, fd: FormData): Promise<SellerStepState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const parsed = parseInformForm({
    legal_name: str(fd, 'legal_name'),
    line1: str(fd, 'line1'),
    line2: str(fd, 'line2'),
    city: str(fd, 'city'),
    state: str(fd, 'state'),
    postal_code: str(fd, 'postal_code'),
    contact_email: str(fd, 'contact_email'),
    contact_phone: str(fd, 'contact_phone'),
    home_address_only: str(fd, 'home_address_only') === 'on',
    personal_phone_only: str(fd, 'personal_phone_only') === 'on',
  })
  if (!parsed.ok) return { error: parsed.error }

  const service = createServiceClient()
  const { data: row } = await service
    .from('seller_accounts')
    .select('stripe_account_id, inform_status, inform_verified_at')
    .eq('listing_id', access.listing.id)
    .maybeSingle()
  if (!row) return { error: 'Please accept the Seller Agreement first.' }

  let holds = { bank: false, taxId: false }
  if (row.stripe_account_id) {
    try {
      holds = stripeHoldsBankAndTax(await stripe.accounts.retrieve(row.stripe_account_id))
    } catch (err) {
      console.error('[sell] inform stripe read failed:', err instanceof Error ? err.message : err)
      return { error: SOMETHING_WRONG }
    }
  }
  const now = new Date().toISOString()
  const complete = holds.bank && holds.taxId
  const { error } = await service
    .from('seller_accounts')
    .update({
      inform_details: parsed.details as unknown as Json,
      contact_email: parsed.contactEmail,
      contact_phone: parsed.contactPhone,
      // Details sent early are kept; the status moves only once they are asked for.
      ...(complete && row.inform_status !== 'not_required'
        ? {
            inform_status: 'verified',
            inform_verified_at: row.inform_verified_at ?? now,
            inform_certified_at: now,
          }
        : {}),
    })
    .eq('listing_id', access.listing.id)
  if (error) return { error: SOMETHING_WRONG }
  if (!complete) {
    const missing = [!holds.bank && 'your bank account', !holds.taxId && 'your tax ID'].filter(Boolean).join(' and ')
    return done(`Saved. Stripe still needs ${missing} before we can finish. Use Payouts with Stripe to add it.`)
  }
  return done('Saved. Thank you.')
}
