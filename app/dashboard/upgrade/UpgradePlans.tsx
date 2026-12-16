'use client'

import { useState } from 'react'
import Link from 'next/link'

import { cn } from '@/lib/utils'
import {
  PLANS,
  planFeatures,
  addedLines,
  annualSavingsPct,
  leadIn,
  type BillingCycle,
  type PlanSlug,
} from '@/lib/stripe/plans'
import { isPlanPurchasable, type PlanAvailability } from '@/lib/stripe/availability'
import { BillingCycleToggle } from '@/components/billing/BillingCycleToggle'
import { renewalLine } from '@/lib/stripe/renewal'
import { TERMS_PAID_PLANS } from '@/lib/legal/policyUpdate'
import type { FreeMonthHold } from '@/lib/tour/freeMonthHold'
import { CheckoutButton } from './CheckoutButton'
import { ManageSubscriptionButton } from './ManageSubscriptionButton'

interface Props {
  primaryListingId: string
  currentTier: PlanSlug
  canManage: boolean
  // Per paid plan, whether a Stripe price ID exists for each cycle.
  availability: PlanAvailability
  /** FEATURE_JOBS_OPEN. Closed, the cards drop their job lines (ticket 289). */
  jobsOpen: boolean
  /** FEATURE_MARKETPLACE_OPEN. Closed, the cards drop their storefront lines (ticket 308). */
  marketplaceOpen: boolean
  /** Set while a tester's free month is unclaimed for this listing. The paid
   *  checkout charges today, so the cards point at the free month instead. */
  freeMonthHold?: FreeMonthHold
}

const TIER_ORDER: PlanSlug[] = ['free', 'starter', 'growth', 'premium']

export function UpgradePlans({
  primaryListingId,
  currentTier,
  canManage,
  availability,
  jobsOpen,
  marketplaceOpen,
  freeMonthHold = null,
}: Props) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const starter = PLANS.find((p) => p.slug === 'starter')!
  const savingsPct = annualSavingsPct(starter)
  const currentRank = TIER_ORDER.indexOf(currentTier)

  return (
    <div>
      <div className="mb-6">
        <BillingCycleToggle
          value={cycle}
          onChange={setCycle}
          annualBadge={savingsPct > 0 ? `Save ${savingsPct}%` : undefined}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {PLANS.map((plan) => {
          const isFree = plan.slug === 'free'
          const rank = TIER_ORDER.indexOf(plan.slug)
          const isCurrent = plan.slug === currentTier
          const isUpgrade = rank > currentRank
          // Same derivation /pricing uses — one helper, so the two surfaces
          // cannot drift into disagreeing about what is for sale.
          const hasPrice = isPlanPurchasable(availability, plan.slug, cycle)
          // Ticket 374: an owner with a live plan changes it in the Stripe
          // portal. A second checkout is refused (409 SUBSCRIPTION_EXISTS).
          const viaPortal = isUpgrade && hasPrice && canManage
          const isPurchasable = isUpgrade && hasPrice && !!primaryListingId && !canManage
          // A tier nobody can buy shows no bullets and no "Most Popular" flag,
          // same as /pricing (plan-features audit, 2026-10-03). A listing that
          // is already on it still sees what it has.
          const withheld = !isFree && !hasPrice && !isCurrent

          const price = isFree
            ? '$0'
            : cycle === 'annual'
              ? `$${plan.price_yearly}`
              : `$${plan.price_monthly}`
          const period = isFree ? 'forever' : cycle === 'annual' ? '/yr' : '/mo'

          return (
            <div
              key={plan.slug}
              className={cn(
                'relative rounded-xl border p-5 flex flex-col',
                isCurrent
                  ? 'border-amber-gold ring-1 ring-amber-gold bg-amber-gold/5'
                  : plan.highlighted && !withheld
                    ? 'border-amber-gold/40 bg-amber-gold/5'
                    : 'border-charcoal/10 bg-white'
              )}
            >
              {isCurrent ? (
                <span className="absolute -top-3 left-4 inline-block rounded-full bg-amber-gold text-brand-black text-sm font-subhead font-bold px-3 py-0.5">
                  Current Plan
                </span>
              ) : (
                plan.highlighted &&
                !withheld && (
                  <span className="absolute -top-3 left-4 inline-block rounded-full bg-amber-gold text-brand-black text-sm font-subhead font-bold px-3 py-0.5">
                    Most Popular
                  </span>
                )
              )}

              <div className="mb-3">
                <h3 className="font-headline text-lg text-brand-black mb-1">{plan.name}</h3>
                <div className="flex items-baseline gap-1">
                  <span className="font-headline text-2xl text-brand-black">{price}</span>
                  <span className="font-subhead text-sm text-charcoal-faint">{period}</span>
                </div>
                {!isFree && cycle === 'annual' && (
                  <p className="font-subhead text-sm text-amber mt-0.5">2 months free</p>
                )}
              </div>

              {withheld ? (
                <div className="mb-5 flex-1" />
              ) : (
                <div className="mb-5 flex-1">
                  {/* Ticket 239: the lead-in makes the bullets read as what
                      this plan adds over the one before it. */}
                  {leadIn(planFeatures(plan, { jobsOpen, marketplaceOpen })) && (
                    <p className="font-subhead text-sm font-semibold text-brand-black mb-1.5">
                      {leadIn(planFeatures(plan, { jobsOpen, marketplaceOpen }))}, plus:
                    </p>
                  )}
                  {/* Ticket 338: more room between lines, for easier reading. */}
                  <ul className="space-y-3">
                    {addedLines(planFeatures(plan, { jobsOpen, marketplaceOpen })).map((f) => (
                      <li
                        key={f}
                        className="flex items-start gap-2 font-subhead text-sm leading-snug text-charcoal-soft"
                      >
                        <span
                          className="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-gold"
                          aria-hidden="true"
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {/* Ticket 242: how often AI help can be used, as small print. */}
                  {plan.finePrint && (
                    <p className="font-subhead text-sm text-charcoal-soft mt-2">{plan.finePrint}</p>
                  )}
                  {/* Ticket 338: Starter's full page, shown rather than told. */}
                  {plan.slug === 'starter' && (
                    <Link
                      href="/example"
                      className="inline-block mt-3 font-subhead text-sm font-semibold text-brand-black underline underline-offset-2 hover:text-amber-gold"
                    >
                      See an Example Page
                    </Link>
                  )}
                </div>
              )}

              {isCurrent ? (
                <div className="flex flex-col gap-2">
                  <span className="font-subhead text-sm text-charcoal-faint">
                    Your current plan
                  </span>
                  {!isFree && canManage && <ManageSubscriptionButton />}
                </div>
              ) : viaPortal ? (
                <div className="flex flex-col gap-2">
                  <p className="font-subhead text-sm text-charcoal-soft">
                    You already have a plan, so switch it in your billing settings.
                  </p>
                  <ManageSubscriptionButton label={`Change to ${plan.name}`} />
                </div>
              ) : isPurchasable && freeMonthHold === 'ready' ? (
                <a
                  href="#free-month"
                  className="flex w-full h-10 items-center justify-center rounded-full bg-amber-gold font-body font-bold text-sm text-brand-black transition-colors hover:bg-light-gold"
                >
                  Use Your Free Month
                </a>
              ) : isPurchasable && freeMonthHold === 'waiting' ? (
                <p className="font-subhead text-sm text-charcoal-soft">
                  Your first month is free. It will be ready once your page is live.
                </p>
              ) : isPurchasable ? (
                <div className="flex flex-col gap-2">
                  {/* Ticket 144: the renewal terms sit above the button, never
                      behind a link, and match the cycle the toggle shows. */}
                  <p className="font-subhead text-sm text-charcoal-soft">
                    {renewalLine(plan.slug, cycle)}{' '}
                    <Link
                      href={`/terms#${TERMS_PAID_PLANS.anchor}`}
                      className="underline underline-offset-2 hover:text-brand-black"
                    >
                      See our Terms.
                    </Link>
                  </p>
                  <CheckoutButton
                    planSlug={plan.slug}
                    listingId={primaryListingId}
                    label={plan.cta}
                    highlighted={plan.highlighted}
                    billingCycle={cycle}
                  />
                </div>
              ) : isUpgrade ? (
                <button
                  disabled
                  className="w-full h-10 rounded-full bg-charcoal/10 text-charcoal-faint font-body font-bold text-sm cursor-not-allowed"
                  aria-label={`${plan.name}, coming soon`}
                >
                  Coming Soon
                </button>
              ) : (
                <span className="font-subhead text-sm text-charcoal-faint">
                  Included in your plan
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
