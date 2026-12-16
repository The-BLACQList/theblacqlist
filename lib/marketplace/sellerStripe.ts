// Ticket 224: the Stripe calls behind Payouts with Stripe. The onboarding
// actions and the return/refresh routes use these after sellerListing() has
// checked the page is the caller's own.

import { getReturnUrl } from '@/lib/env'
import { handleAccountUpdated, type ConnectResult } from '@/lib/marketplace/connectEvents'
import { stripe } from '@/lib/stripe/client'
import { PAYOUT_SCHEDULE, connectedAccountParams } from '@/lib/stripe/connect'
import type { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

/** Where Stripe sends the seller back. Both land on /dashboard/sell. */
export function onboardingUrls(listingId: string, base = getReturnUrl()): { return_url: string; refresh_url: string } {
  const q = `?listing=${encodeURIComponent(listingId)}`
  return {
    return_url: `${base}/dashboard/sell/stripe/return${q}`,
    refresh_url: `${base}/dashboard/sell/stripe/refresh${q}`,
  }
}

/**
 * The page's connected account, made the first time (Accounts v2, see
 * connectedAccountParams). The idempotency key means a double click makes one
 * account, and the `is null` guard means a second tab can't swap in another
 * one. The weekly Monday schedule is set on every call, so an account whose
 * first schedule update failed is fixed on the next click.
 */
export async function ensureConnectedAccount(
  service: Service,
  input: { listingId: string; shopName: string; email: string | null }
): Promise<{ accountId: string } | { error: string }> {
  const { data: row, error } = await service
    .from('seller_accounts')
    .select('stripe_account_id, deauthorized_at')
    .eq('listing_id', input.listingId)
    .maybeSingle()
  if (error) return { error: 'Something went wrong. Please try again.' }
  if (!row) return { error: 'Please accept the Seller Agreement first.' }
  if (row.deauthorized_at) return { error: 'Your Stripe account was disconnected. Reply to our email or contact us to connect it again.' }

  let accountId = row.stripe_account_id
  if (!accountId) {
    if (!input.email) return { error: 'Your account needs an email address before you can set up payouts.' }
    const created = await stripe.v2.core.accounts.create(
      connectedAccountParams({ listingId: input.listingId, shopName: input.shopName, email: input.email }),
      { idempotencyKey: `shop-seller-${input.listingId}` }
    )
    await service
      .from('seller_accounts')
      .update({ stripe_account_id: created.id })
      .eq('listing_id', input.listingId)
      .is('stripe_account_id', null)
    const { data: saved } = await service
      .from('seller_accounts')
      .select('stripe_account_id')
      .eq('listing_id', input.listingId)
      .maybeSingle()
    accountId = saved?.stripe_account_id ?? null
    if (!accountId) return { error: 'Something went wrong. Please try again.' }
  }

  await stripe.accounts.update(accountId, { settings: { payouts: { schedule: PAYOUT_SCHEDULE } } })
  return { accountId }
}

/** A fresh Account Link. Each one works once and expires in minutes. */
export async function onboardingLink(accountId: string, listingId: string): Promise<string> {
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    ...onboardingUrls(listingId),
  })
  return link.url
}

/** Read the account from Stripe and save it, the way the webhook does. */
export async function syncFromStripe(service: Service, accountId: string): Promise<ConnectResult> {
  const account = await stripe.accounts.retrieve(accountId)
  return handleAccountUpdated(service, account)
}
