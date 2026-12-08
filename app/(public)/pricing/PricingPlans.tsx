'use client'

import { useState } from 'react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { BillingCycleToggle } from '@/components/billing/BillingCycleToggle'
import { isPlanPurchasable, type PlanAvailability } from '@/lib/stripe/availability'
import {
  PLANS,
  addedLines,
  planFeatures,
  annualSavingsPct,
  leadIn,
  type BillingCycle,
} from '@/lib/stripe/plans'

// Free links to the free-signup path; paid tiers go straight to the dashboard
// upgrade page, where the live Stripe checkout lives. Signed out, proxy.ts sends
// the visitor to /sign-in?next=/dashboard/upgrade and back. The link must not go
// through /sign-in itself: proxy.ts bounces a signed-in visitor off /sign-in to
// /account and drops `next`, so owners never reached checkout (ticket 307).
export const PAID_PLAN_HREF = '/dashboard/upgrade'

const CTA_HREF: Record<string, string> = {
  free: '/for-business',
  starter: PAID_PLAN_HREF,
  growth: PAID_PLAN_HREF,
  premium: PAID_PLAN_HREF,
}

// `availability` comes from the live `plans` table via the server component, so
// this page and /dashboard/upgrade cannot disagree about what is for sale. A
// tier with no Stripe price ID renders as an inert Coming Soon button — sending
// a visitor through sign-in to a disabled upgrade button was the exact dead end
// the launch truth pass exists to remove.
interface Props {
  availability: PlanAvailability
  /** FEATURE_JOBS_OPEN. Closed, the cards drop their job lines (ticket 289). */
  jobsOpen: boolean
  /** FEATURE_MARKETPLACE_OPEN. Closed, the cards drop their storefront lines (ticket 308). */
  marketplaceOpen: boolean
  /** Show the "Most Popular" flag on the highlighted plan. /for-business turns it off. */
  showFeatured?: boolean
  /** Where the Free card's button goes. Defaults to /for-business. */
  freeHref?: string
  /** Where "Tell us you want {plan}" goes. Only /pricing has the waitlist on the page. */
  waitlistHref?: string
}

export function PricingPlans({
  availability,
  jobsOpen,
  marketplaceOpen,
  showFeatured = true,
  freeHref = '/for-business',
  waitlistHref = '#pricing-waitlist',
}: Props) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const starter = PLANS.find((p) => p.slug === 'starter')!
  const savingsPct = annualSavingsPct(starter)

  return (
    // Cue jumps here when asked about plans (ticket 148).
    <div id="plans" className="mt-8 scroll-mt-32">
      <div className="flex justify-center mb-8">
        <BillingCycleToggle
          value={cycle}
          onChange={setCycle}
          annualBadge={savingsPct > 0 ? `Save ${savingsPct}%` : undefined}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 max-w-7xl mx-auto">
        {PLANS.map((plan) => {
          const isFree = plan.slug === 'free'
          const price = isFree
            ? '$0'
            : cycle === 'annual'
              ? `$${plan.price_yearly}`
              : `$${plan.price_monthly}`
          const period = isFree ? 'forever' : cycle === 'annual' ? '/yr' : '/mo'
          const comingSoon = !isFree && !isPlanPurchasable(availability, plan.slug, cycle)
          // "Most Popular" on a tier nobody can buy is the same dishonesty as a
          // live CTA on it. Growth carries the flag in lib/stripe/plans.ts and is
          // the tier most likely to be withheld, so this is load-bearing.
          const featured = showFeatured && plan.highlighted && !comingSoon

          return (
            <div
              key={plan.slug}
              className={`relative flex flex-col rounded-xl border p-6 ${
                featured ? 'border-amber-gold ring-1 ring-amber-gold' : 'border-charcoal/15'
              }`}
            >
              {featured && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 inline-block rounded-full bg-amber-gold text-brand-black text-sm font-subhead font-bold px-3 py-1 whitespace-nowrap">
                  Most Popular
                </span>
              )}

              <div className="mb-4">
                <h3 className="font-headline text-xl text-brand-black mb-1">{plan.name}</h3>
                {/* Four across is narrow enough to wrap the longest tagline, so every card
                    holds two lines there and the prices stay on one row. */}
                <p className="font-subhead text-sm text-charcoal-soft mb-3 lg:max-xl:min-h-10">
                  {plan.tagline}
                </p>
                <div className="flex items-baseline gap-1">
                  <span className="font-headline text-3xl text-brand-black">{price}</span>
                  <span className="font-subhead text-sm text-charcoal-soft">{period}</span>
                </div>
                {!isFree && cycle === 'annual' && (
                  <p className="font-subhead text-sm text-amber mt-1">2 months free</p>
                )}
              </div>

              {/* A tier nobody can buy lists nothing. Its bullets describe
                  work that is not built yet, so the card stops at name, price
                  and Coming Soon (plan-features audit, 2026-10-03). */}
              {comingSoon ? (
                <div className="mb-6 flex-1" />
              ) : (
                <div className="mb-6 flex-1">
                  {/* Ticket 239: "Everything in {lower}" leads the list, so
                      the bullets read as what this plan adds. */}
                  {leadIn(planFeatures(plan, { jobsOpen, marketplaceOpen })) && (
                    <p className="font-subhead text-sm font-semibold text-brand-black mb-2">
                      {leadIn(planFeatures(plan, { jobsOpen, marketplaceOpen }))}, plus:
                    </p>
                  )}
                  {/* Ticket 338: more room between lines, for easier reading. */}
                  <ul className="space-y-3">
                    {addedLines(planFeatures(plan, { jobsOpen, marketplaceOpen })).map(
                      (feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2 font-subhead text-sm leading-snug text-charcoal"
                        >
                          <span
                            className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-gold"
                            aria-hidden="true"
                          />
                          {feature}
                        </li>
                      )
                    )}
                  </ul>
                  {/* Ticket 242: how often AI help can be used, as small print. */}
                  {plan.finePrint && (
                    <p className="font-subhead text-sm text-charcoal-soft mt-3">{plan.finePrint}</p>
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

              {comingSoon ? (
                <div className="space-y-2">
                  {/* Mirrors app/dashboard/upgrade/UpgradePlans.tsx:127-134 so the
                      two surfaces render the withheld state identically. Disabled
                      rather than hidden: the tier is real and coming, and hiding
                      it would make the roadmap invisible. */}
                  <button
                    disabled
                    className="w-full min-h-[44px] h-auto rounded-full bg-charcoal/10 text-charcoal-faint font-body font-bold text-sm cursor-not-allowed"
                    aria-label={`${plan.name}, coming soon`}
                  >
                    Coming Soon
                  </button>
                  <a
                    href={waitlistHref}
                    className="block text-center font-subhead text-sm text-charcoal underline underline-offset-2 hover:text-brand-black"
                  >
                    Tell Us You Want {plan.name}
                  </a>
                </div>
              ) : (
                <Button
                  asChild
                  className={`w-full rounded-full font-body font-bold min-h-[44px] h-auto text-sm ${
                    featured
                      ? 'bg-amber-gold text-brand-black hover:bg-light-gold'
                      : isFree
                        ? 'bg-brand-black text-white hover:bg-charcoal'
                        : 'border border-brand-black bg-white text-brand-black hover:bg-brand-black hover:text-white transition-colors'
                  }`}
                >
                  <Link href={isFree ? freeHref : (CTA_HREF[plan.slug] ?? '/for-business')}>
                    {plan.cta}
                  </Link>
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
