// Ticket 224: what the Connect webhook does with each event, kept out of the
// route so the tests can drive it with a fake service client.
//
//   account.updated                  sync charges/payouts/requirements. Losing
//                                    payouts_enabled takes the seller's
//                                    products out of the purchasable view (the
//                                    rule is in SQL, nothing else to do here).
//   account.application.deauthorized mark the account disconnected.
//   payout.failed                    email the seller.
//
// Emails go out on a change only (payouts on for the first time, a new thing
// Stripe needs), so a redelivered event sends nothing twice. An email that
// fails is logged and does not fail the event: the state is already saved,
// and a retry would not resend it anyway.

import type { ReactElement } from 'react'
import type Stripe from 'stripe'
import { revalidatePath } from 'next/cache'

import { sendEmail } from '@/lib/email/resend'
import {
  PAYOUT_FAILED_SUBJECT,
  PAYOUTS_READY_SUBJECT,
  PayoutFailedEmail,
  PayoutsReadyEmail,
  STRIPE_NEEDS_INFO_SUBJECT,
  StripeNeedsInfoEmail,
} from '@/lib/email/templates/shop-seller'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import { accountSyncPatch, outstanding, requirementLabels, storedRequirements } from '@/lib/stripe/connect'
import type { Json } from '@/lib/supabase/types'
import type { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

export type ConnectResult = { handled: true; emailed?: string } | { handled: false; reason: string }

interface Row {
  listing_id: string
  charges_enabled: boolean
  payouts_enabled: boolean
  details_submitted: boolean
  requirements: unknown
  payouts_ready_at: string | null
}

const COLUMNS = 'listing_id, charges_enabled, payouts_enabled, details_submitted, requirements, payouts_ready_at'

async function rowFor(service: Service, accountId: string): Promise<Row | null> {
  const { data, error } = await service.from('seller_accounts').select(COLUMNS).eq('stripe_account_id', accountId).maybeSingle()
  if (error) throw new Error(`seller_accounts read failed: ${error.message}`)
  return (data as Row | null) ?? null
}

async function emailSeller(
  service: Service,
  listingId: string,
  subject: string,
  react: (shopName: string) => ReactElement
): Promise<boolean> {
  try {
    const { email, shopName } = await sellerContact(service, listingId)
    if (!email) return false
    await sendEmail({ to: email, subject, react: react(shopName) })
    return true
  } catch (err) {
    console.error('[connect] seller email failed:', subject, err instanceof Error ? err.message : err)
    return false
  }
}

/** Sync one connected account. `account` is fetched fresh by the caller. */
export async function handleAccountUpdated(service: Service, account: Stripe.Account, now = new Date()): Promise<ConnectResult> {
  let row = await rowFor(service, account.id)

  // The account was made but saving its id failed: the metadata names the page.
  const listingId = account.metadata?.listing_id
  if (!row && listingId) {
    await service
      .from('seller_accounts')
      .update({ stripe_account_id: account.id })
      .eq('listing_id', listingId)
      .is('stripe_account_id', null)
    row = await rowFor(service, account.id)
  }
  if (!row) return { handled: false, reason: 'unknown_account' }

  const patch = accountSyncPatch(account)
  const ready = patch.charges_enabled && patch.payouts_enabled
  const firstReady = ready && !row.payouts_ready_at
  const before = new Set(outstanding(storedRequirements(row.requirements)))
  const nowDue = outstanding(patch.requirements)
  const newNeeds = patch.details_submitted && nowDue.some((k) => !before.has(k))

  const { error } = await service
    .from('seller_accounts')
    .update({
      ...patch,
      requirements: patch.requirements as unknown as NonNullable<Json>,
      ...(firstReady ? { payouts_ready_at: now.toISOString() } : {}),
    })
    .eq('stripe_account_id', account.id)
  if (error) throw new Error(`seller_accounts update failed: ${error.message}`)
  revalidatePath('/dashboard/sell')

  if (firstReady) {
    await emailSeller(service, row.listing_id, PAYOUTS_READY_SUBJECT, (shopName) => PayoutsReadyEmail({ shopName }))
    return { handled: true, emailed: 'payouts_ready' }
  }
  if (newNeeds) {
    const deadline = patch.requirements.current_deadline
    await emailSeller(service, row.listing_id, STRIPE_NEEDS_INFO_SUBJECT, (shopName) =>
      StripeNeedsInfoEmail({
        shopName,
        needs: requirementLabels(nowDue),
        dueBy: deadline ? formatNoticeDate(new Date(deadline * 1000)) : null,
      })
    )
    return { handled: true, emailed: 'stripe_needs_info' }
  }
  return { handled: true }
}

/** The seller disconnected the account from the platform. */
export async function handleAccountDeauthorized(service: Service, accountId: string, now = new Date()): Promise<ConnectResult> {
  const row = await rowFor(service, accountId)
  if (!row) return { handled: false, reason: 'unknown_account' }
  const { error } = await service
    .from('seller_accounts')
    .update({
      charges_enabled: false,
      payouts_enabled: false,
      disabled_reason: 'deauthorized',
      deauthorized_at: now.toISOString(),
    })
    .eq('stripe_account_id', accountId)
  if (error) throw new Error(`seller_accounts update failed: ${error.message}`)
  revalidatePath('/dashboard/sell')
  return { handled: true }
}

export function formatPayoutAmount(cents: number, currency = 'usd'): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: currency.toUpperCase() })
}

/** A payout to the seller's bank came back. */
export async function handlePayoutFailed(service: Service, accountId: string, payout: Stripe.Payout): Promise<ConnectResult> {
  const row = await rowFor(service, accountId)
  if (!row) return { handled: false, reason: 'unknown_account' }
  const sent = await emailSeller(service, row.listing_id, PAYOUT_FAILED_SUBJECT, () =>
    PayoutFailedEmail({
      amount: formatPayoutAmount(payout.amount, payout.currency),
      reason: payout.failure_message ?? 'Your bank could not accept the payout.',
    })
  )
  return sent ? { handled: true, emailed: 'payout_failed' } : { handled: true }
}
