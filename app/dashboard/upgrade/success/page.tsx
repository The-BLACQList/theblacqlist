import Link from 'next/link'
import type { Metadata } from 'next'
import { CheckCircle } from 'lucide-react'
import { requireOwner } from '@/lib/dashboard/guard'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'

export const metadata: Metadata = { title: 'Upgrade Successful' }

interface Props {
  searchParams: Promise<{ renews?: string }>
}

export default async function UpgradeSuccessPage({ searchParams }: Props) {
  await requireOwner()
  // Only a paid checkout sets renews=1. The tester free month ends by itself.
  const renews = (await searchParams).renews === '1'

  // Ticket 422: the kit card. One Primary.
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
