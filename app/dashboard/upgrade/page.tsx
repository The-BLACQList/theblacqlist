import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { isFeatureEnabled } from '@/lib/env'
import { redirect } from 'next/navigation'
import { getPlanAvailability } from '@/lib/stripe/availability'
import type { PlanSlug } from '@/lib/stripe/plans'
import { getFreeMonthState } from '@/lib/tour/freeMonth'
import { getOwnerPlan } from '@/lib/services/billing/ownerPlan'
import { freeMonthHold } from '@/lib/tour/freeMonthHold'
import { PlanPages } from '@/components/dashboard/PlanPages'
import { FreeMonthCard } from './FreeMonthCard'
import { UpgradePlans } from './UpgradePlans'
import { PlanCompareTable } from '@/components/billing/PlanCompareTable'
import { compareOpen } from '@/lib/stripe/planCompare'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Upgrade' }

const UNCOVERABLE = new Set(['job', 'event'])

export default async function UpgradePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect('/sign-in?next=/dashboard/upgrade')
  const { page: pageParam } = await searchParams
  // Ticket 289: closed jobs take the job lines off the cards and the table.
  const jobsOpen = isFeatureEnabled('jobsOpen')
  // Ticket 308: a closed Shop takes the storefront lines off too.
  const marketplaceOpen = isFeatureEnabled('marketplaceOpen')

  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier, entity_type')
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .order('created_at')

  // Ticket 374: a paid plan on Pricing sends new owners here before they have
  // a page. They used to land on /account with no word about the plan; Home
  // now says to claim or make the page first (and shows a claim in review).
  if (!listings || listings.length === 0) redirect('/dashboard?from=upgrade')

  // Ticket 238: the plan is the owner's. A checkout starts it on the page the
  // owner came from (?page=), else their oldest page; job and event pages are
  // paid for on their own and never anchor a plan.
  const coverable = (listings ?? []).filter((l) => !UNCOVERABLE.has(l.entity_type))
  const primaryListingId = (coverable.find((l) => l.id === pageParam) ?? coverable[0])?.id ?? ''

  // Which plans have Stripe price IDs configured, per cycle. Shared with the
  // public /pricing page so the two surfaces cannot disagree about what is for sale.
  // A tester who finished the walk sees their free month first. Null for
  // everyone else, and on any read failure (the card hides, plans still show).
  const [availability, freeMonth, ownerPlan] = await Promise.all([
    getPlanAvailability(supabase),
    getFreeMonthState(),
    getOwnerPlan(supabase, user.id, listings ?? []),
  ])
  const currentTier: PlanSlug = ownerPlan.tier
  const canManage = ownerPlan.canManage

  // Ticket 422: Plan on the kit, only while the refresh is on. The compare
  // table and the cycle toggle are shared with /pricing, so they are wrapped,
  // not restyled. Every word stays 14px or more (ticket 275).
  if (isFeatureEnabled('signedInRefresh')) {
    const showPlanPages =
      !!ownerPlan.coverage &&
      coverable.length > 0 &&
      (coverable.length > 1 || ownerPlan.coverage.count === 0)
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-8" data-testid="owner-plan">
        <PageHeader
          title="Upgrade Your Plan"
          sub="More photos, the full page layout, analytics, and more for your pages. Pay monthly or save with annual billing."
        />
        {freeMonth && (
          <FreeMonthCard
            state={freeMonth}
            availability={availability}
            primaryListingId={primaryListingId}
            fresh
          />
        )}
        {showPlanPages && (
          <PlanPages
            tier={currentTier}
            cap={ownerPlan.coverage!.cap}
            pages={coverable.map((l) => ({
              id: l.id,
              name: l.name,
              covered: ownerPlan.coverage!.pageIds.includes(l.id),
            }))}
            fresh
          />
        )}
        <UpgradePlans
          primaryListingId={primaryListingId}
          currentTier={currentTier}
          canManage={canManage}
          availability={availability}
          jobsOpen={jobsOpen}
          marketplaceOpen={marketplaceOpen}
          freeMonthHold={freeMonthHold(freeMonth)}
          fresh
        />
        <section
          aria-labelledby="compare-h"
          className="rounded-2xl border border-[#E7E6EB] bg-white p-5 md:p-6"
        >
          <h2 id="compare-h" className="mb-4 font-headline text-[20px] font-medium leading-[1.25] text-ink">
            Compare Every Plan
          </h2>
          <PlanCompareTable
            fresh
            open={compareOpen(availability, currentTier)}
            currentTier={currentTier}
            jobsOpen={jobsOpen}
            marketplaceOpen={marketplaceOpen}
          />
        </section>
      </div>
    )
  }

  return (
    // Ticket 338 (founder, 8 Dec): wider plan columns for easier reading (was max-w-4xl).
    <div className="max-w-6xl">
      <div className="mb-8">
        <h1 className="font-headline text-2xl text-brand-black mb-2">Upgrade Your Plan</h1>
        <p className="font-body text-sm text-charcoal-soft max-w-lg">
          More photos, the full page layout, analytics, and more for your pages. Pay monthly or save
          with annual billing.
        </p>
      </div>

      {freeMonth && (
        <FreeMonthCard
          state={freeMonth}
          availability={availability}
          primaryListingId={primaryListingId}
        />
      )}

      {ownerPlan.coverage &&
        coverable.length > 0 &&
        (coverable.length > 1 || ownerPlan.coverage.count === 0) && (
          <PlanPages
            tier={currentTier}
            cap={ownerPlan.coverage.cap}
            pages={coverable.map((l) => ({
              id: l.id,
              name: l.name,
              covered: ownerPlan.coverage!.pageIds.includes(l.id),
            }))}
          />
        )}

      <UpgradePlans
        primaryListingId={primaryListingId}
        currentTier={currentTier}
        canManage={canManage}
        availability={availability}
        jobsOpen={jobsOpen}
        marketplaceOpen={marketplaceOpen}
        freeMonthHold={freeMonthHold(freeMonth)}
      />

      {/* Ticket 239: every limit side by side, each step up marked. */}
      <section aria-labelledby="compare-h" className="mt-10">
        <h2 id="compare-h" className="font-headline text-lg text-brand-black mb-3">
          Compare Every Plan
        </h2>
        <PlanCompareTable
          open={compareOpen(availability, currentTier)}
          currentTier={currentTier}
          jobsOpen={jobsOpen}
          marketplaceOpen={marketplaceOpen}
        />
      </section>
    </div>
  )
}
