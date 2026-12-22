import Link from 'next/link'
import type { Metadata } from 'next'
import { CheckCircle } from 'lucide-react'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'

export const metadata: Metadata = { title: 'Upgrade Successful' }

interface Props {
  searchParams: Promise<{ renews?: string }>
}

export default async function UpgradeSuccessPage({ searchParams }: Props) {
  await requireOwner()
  // Only a paid checkout sets renews=1. The tester free month ends by itself.
  const renews = (await searchParams).renews === '1'

  // Ticket 422: the kit card, only while the refresh is on. One Primary.
  if (isFeatureEnabled('signedInRefresh')) {
    return (
      <div className="mx-auto max-w-xl" data-testid="upgrade-success">
        <div className="grid justify-items-start gap-3 rounded-2xl border border-[#E7E6EB] bg-white p-6 md:p-8">
          <CheckCircle className="size-10 text-ink" aria-hidden="true" />
          <h1 className="font-headline text-[32px] font-medium leading-[1.1] tracking-[0.02em] text-ink">
            You&apos;re Upgraded!
          </h1>
          <p className="max-w-[52ch] font-body text-base text-charcoal">
            Your subscription is active. Your new plan features are available now.
          </p>
          {renews && (
            <p className="max-w-[52ch] font-body text-base text-charcoal">
              Your plan renews automatically until you cancel. To cancel or change it, open Upgrade in
              your dashboard and choose Manage subscription.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link href="/dashboard" className={BTN_PRIMARY}>
              Go to Dashboard
            </Link>
            <Link href="/dashboard/upgrade" className={BTN_SECONDARY}>
              View Plan Details
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-lg">
      <div className="rounded-xl border border-charcoal/10 bg-white px-8 py-12 text-center">
        <CheckCircle className="size-12 text-amber mx-auto mb-4" aria-hidden="true" />
        <h1 className="font-headline text-2xl text-brand-black mb-2">You&apos;re Upgraded!</h1>
        <p
          className={`font-body text-sm text-charcoal-soft max-w-sm mx-auto ${renews ? 'mb-3' : 'mb-8'}`}
        >
          Your subscription is active. Your new plan features are available now.
        </p>
        {/* Ticket 144: confirm the renewal terms and how to cancel after purchase. */}
        {renews && (
          <p className="font-body text-sm text-charcoal-soft mb-8 max-w-sm mx-auto">
            Your plan renews automatically until you cancel. To cancel or change it, open Upgrade in
            your dashboard and choose Manage subscription.
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center h-10 px-6 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors"
          >
            Go to Dashboard
          </Link>
          <Link
            href="/dashboard/upgrade"
            className="inline-flex items-center justify-center h-10 px-6 rounded-full border border-charcoal/20 text-brand-black font-body font-bold text-sm hover:bg-charcoal/5 transition-colors"
          >
            View Plan Details
          </Link>
        </div>
      </div>
    </div>
  )
}
