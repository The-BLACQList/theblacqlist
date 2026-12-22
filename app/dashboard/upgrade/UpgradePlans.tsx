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
import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/member/look'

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

/**
 * Ticket 422: the plan cards on the kit. White 12px cards with the Line
 * border, the current plan edged in ink, the two flags as inline chips, ink
 * bullets, and every word at 14px or more (ticket 275). One Primary per card
 * at most, and only on the highlighted plan (rule 11). No gold on light.
 */
const FRESH = {
  chip: 'inline-flex h-7 items-center rounded-full px-3 font-subhead text-sm font-semibold',
  name: 'mb-1 font-headline text-[20px] font-medium leading-[1.25] text-ink',
  price: 'font-headline text-[30px] font-medium leading-[1.1] text-ink',
  period: 'font-subhead text-sm text-charcoal',
  note: 'font-subhead text-sm text-charcoal',
  off: 'inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-full border border-[#E7E6EB] bg-[#F4F4F7] font-subhead text-base font-semibold text-charcoal',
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
          fresh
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
          const act = plan.highlighted ? BTN_PRIMARY : BTN_SECONDARY
          const flag = isCurrent ? 'Current Plan' : plan.highlighted && !withheld ? 'Most Popular' : null

          return (
            <div
              key={plan.slug}
              data-plan-card={plan.slug}
              className={
                cn(
                    'flex flex-col rounded-xl bg-white p-5',
                    isCurrent ? 'border-2 border-ink' : 'border border-[#E7E6EB]'
                  )
              }
            >
              {flag && (
                <span
                  className={cn(
                    FRESH.chip,
                    'mb-3 self-start',
                    isCurrent ? 'bg-ink text-white' : 'bg-[#ECEBEF] text-ink'
                  )}
                >
                  {flag}
                </span>
              )}

              <div className="mb-3">
                <h3 className={FRESH.name}>{plan.name}</h3>
                <div className="flex items-baseline gap-1">
                  <span className={FRESH.price}>{price}</span>
                  <span className={FRESH.period}>{period}</span>
                </div>
                {!isFree && cycle === 'annual' && (
                  <p
                    className="mt-1 font-subhead text-sm font-semibold text-ink"
                  >
                    2 months free
                  </p>
                )}
              </div>

              {withheld ? (
                <div className="mb-5 flex-1" />
              ) : (
                <div className="mb-5 flex-1">
                  {/* Ticket 239: the lead-in makes the bullets read as what
                      this plan adds over the one before it. */}
                  {leadIn(planFeatures(plan, { jobsOpen, marketplaceOpen })) && (
                    <p
                      className="mb-2 font-subhead text-base font-semibold text-ink"
                    >
                      {leadIn(planFeatures(plan, { jobsOpen, marketplaceOpen }))}, plus:
                    </p>
                  )}
                  {/* Ticket 338: more room between lines, for easier reading. */}
                  <ul className="space-y-3">
                    {addedLines(planFeatures(plan, { jobsOpen, marketplaceOpen })).map((f) => (
                      <li
                        key={f}
                        className="flex items-start gap-2.5 font-subhead text-base leading-snug text-charcoal"
                      >
                        <span
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-ink"
                          aria-hidden="true"
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {/* Ticket 242: how often AI help can be used, as small print. */}
                  {plan.finePrint && (
                    <p className={`mt-3 ${FRESH.note}`}>
                      {plan.finePrint}
                    </p>
                  )}
                  {/* Ticket 338: Starter's full page, shown rather than told. */}
                  {plan.slug === 'starter' && (
                    <Link
                      href="/example"
                      className={
                        `mt-2 ${TEXT_LINK}`
                      }
                    >
                      See an Example Page
                    </Link>
                  )}
                </div>
              )}

              {isCurrent ? (
                <div className="flex flex-col gap-2">
                  <span className={FRESH.note}>
                    Your current plan
                  </span>
                  {!isFree && canManage && (
                    <ManageSubscriptionButton variant="secondary" />
                  )}
                </div>
              ) : viaPortal ? (
                <div className="flex flex-col gap-2">
                  <p className={FRESH.note}>
                    You already have a plan, so switch it in your billing settings.
                  </p>
                  <ManageSubscriptionButton
                    label={`Change to ${plan.name}`}
                    variant="secondary"
                  />
                </div>
              ) : isPurchasable && freeMonthHold === 'ready' ? (
                <a
                  href="#free-month"
                  className={
                    `${act} w-full`
                  }
                >
                  Use Your Free Month
                </a>
              ) : isPurchasable && freeMonthHold === 'waiting' ? (
                <p className={FRESH.note}>
                  Your first month is free. It will be ready once your page is live.
                </p>
              ) : isPurchasable ? (
                <div className="flex flex-col gap-2">
                  {/* Ticket 144: the renewal terms sit above the button, never
                      behind a link, and match the cycle the toggle shows. */}
                  <p className={FRESH.note}>
                    {renewalLine(plan.slug, cycle)}{' '}
                    <Link
                      href={`/terms#${TERMS_PAID_PLANS.anchor}`}
                      className="font-semibold text-ink underline underline-offset-4 hover:text-amber"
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
                    variant={plan.highlighted ? 'primary' : 'secondary'}
                  />
                </div>
              ) : isUpgrade ? (
                <button
                  disabled
                  className={
                    FRESH.off
                  }
                  aria-label={`${plan.name}, coming soon`}
                >
                  Coming Soon
                </button>
              ) : (
                <span className={FRESH.note}>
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
