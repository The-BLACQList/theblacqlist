import Link from 'next/link'
import type { Metadata } from 'next'

import { Section } from '@/components/layout/section'
import { SectionHeading } from '@/components/ui/section-heading'
import { PageHeader } from '@/components/layout/page-header'
import { Container } from '@/components/layout/container'
import { Button } from '@/components/ui/button'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { getPlanAvailability, isTierOpen } from '@/lib/stripe/availability'
import { aiQuota } from '@/lib/stripe/features'
import { PLANS } from '@/lib/stripe/plans'
import { PricingPlans } from './PricingPlans'
import { PlanCompareTable } from '@/components/billing/PlanCompareTable'
import { compareOpen } from '@/lib/stripe/planCompare'
import { LaunchWaitlist, type WaitlistOption } from '@/components/marketing/LaunchWaitlist'

// The page reflects the live `plans` table, so it must not be a build-time
// snapshot: withholding a tier is a data change, and a prerendered page would
// keep advertising it as purchasable until the next deploy.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Pricing | The BLACQList',
  description:
    'Getting listed is free forever. Paid plans add richer media, review responses, your analytics dashboard, and more. More plans are on the way.',
}

// COPY HONESTY: a tier is described as open only when the live `plans` table
// can sell it. Free and Starter opened first; Growth opens on its own before
// Premium (ticket 143). The prose below reads the same availability as the
// cards (lib/stripe/availability.ts), so restoring Growth's price IDs flips the
// FAQ, subtitle and waitlist text with no deploy, and a tier that is still
// closed is always described in the future tense. The two add-ons carry no
// advertised price because neither has a purchase path yet.

// A withheld tier needs somewhere for the demand to go, or the page just says
// no. `value` must match ALLOWED_SOURCES in
// lib/actions/subscribers/subscribeLaunch.ts.
const WAITLIST_SOURCE: Record<string, string> = {
  growth: 'pricing-growth',
  premium: 'pricing-premium',
}

// AI help leads while FEATURE_AI_BETA is on (ticket 146). Ticket 242: say what
// it helps with, never "drafts"; the numbers come from aiQuota(), the same as
// the plan cards' small print.
function faqItems(growthOpen: boolean, aiOn: boolean, jobsOpen: boolean, marketplaceOpen: boolean) {
  const starterAi = aiOn
    ? `AI help with your page text, Instagram captions, review replies, and Happening now posts (up to ${aiQuota('starter')} times a month per page), `
    : ''
  const growthAi = aiOn
    ? `AI help with product, service, event${jobsOpen ? ', and job' : ', and'} descriptions (up to ${aiQuota('growth')} times a month per page), `
    : ''
  return [
    {
      q: 'Is listing my business really free?',
      a: 'Yes. A page on The BLACQList is free forever: your hours, contact info, website, a short description, up to 3 photos, and community reviews. Claiming it and getting Verified are free too. No credit card required.',
    },
    {
      q: 'What does Starter add?',
      a: `Starter adds ${starterAi}the full page layout, up to 10 photos, a video, your menu or service list with prices, your full story with no length limit, more details customers filter by, a common questions section, social links, public replies to reviews, and 30 days of views, saves, and taps.${growthOpen ? '' : ' It is the paid plan available today.'}`,
    },
    ...(growthOpen
      ? [
          {
            q: 'What does Growth add?',
            a: `Growth adds ${growthAi}up to 25 photos, ${marketplaceOpen ? 'a storefront for up to 25 products and services, ' : ''}up to 3 events at a time, ${jobsOpen ? '1 job posting every 30 days, ' : ''}and advanced analytics: 12 months of numbers, each compared with the period before, plus your events${jobsOpen ? ' and jobs' : ''}.`,
          },
          {
            q: 'When is Premium available?',
            a: "Not yet. We'll share what's in Premium when it opens. We are not selling it until everything in it works. Join the waitlist and we will tell you the day it does.",
          },
        ]
      : [
          {
            q: 'When are Growth and Premium available?',
            a: "Not yet. We'll share what's in Growth and Premium when they open. We are not selling either until everything in them works. Join the waitlist and we will tell you the day it does.",
          },
        ]),
    ...(aiOn
      ? [
          {
            q: 'How does AI help work?',
            a: `Tap a Write button under your about text, search title, or search description, under a review reply, or on a Happening now post. Growth and Premium also get one under each product, service, event${jobsOpen ? ', and job' : ', and'} description. AI writes it from what's already on your page and what you typed. Change any word: nothing goes on your page or gets sent until you save or send it yourself. Explain my numbers gives you a plain read on your last 30 days. Each use counts once toward your plan's monthly amount.`,
          },
        ]
      : []),
    {
      q: 'How does annual billing work?',
      a: 'Choose annual at checkout and you save about 20%, a little more than two months free. You can switch between monthly and annual anytime from your billing portal.',
    },
    {
      q: 'What is a Sponsored Spotlight?',
      a: 'A high-visibility paid placement on The BLACQList homepage, city pages, and category views, with limited inventory. It is not available for purchase yet — pricing will be published when it opens.',
    },
    {
      q: 'What is BLACQ Boost?',
      a: 'A short-term boost that surfaces your listing higher in search results and relevant category pages for a focused 30-day window. It is not available for purchase yet — pricing will be published when it opens.',
    },
    {
      q: 'Can I cancel a paid plan anytime?',
      a: 'Yes. Paid plans renew automatically until you cancel, with no long-term contract. To cancel, open Upgrade in your dashboard and choose Manage subscription.',
    },
    {
      q: 'Do I need a credit card to get started?',
      a: 'No. The Free plan requires no payment information at all.',
    },
  ]
}

// "Growth, Premium, and the visibility add-ons" from whatever is still closed.
function joinNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
}

export default async function PricingPage() {
  const supabase = await createClient()
  const availability = await getPlanAvailability(supabase)
  const growthOpen = isTierOpen(availability, 'growth')
  const aiOn = isFeatureEnabled('aiBeta')
  const aiLead = aiOn ? 'Paid plans come with AI help for your page. ' : ''

  // A tier earns a waitlist slot when neither cycle can be bought. Offering one
  // for a tier that is merely annual-only would send a buyer to a form instead
  // of to checkout. Both add-ons are always listed — neither has a purchase
  // path, and BLACQ Boost's CTA points here.
  const waitlistOptions: WaitlistOption[] = [
    ...PLANS.flatMap((p) => {
      const value = WAITLIST_SOURCE[p.slug]
      if (!value || isTierOpen(availability, p.slug)) return []
      return [{ value, label: p.name }]
    }),
    { value: 'pricing-addons', label: 'Add-Ons (Spotlight or Boost)' },
  ]
  const closedTiers = waitlistOptions
    .filter((o) => o.value !== 'pricing-addons')
    .map((o) => o.label)
  const stillBuilding = joinNames([...closedTiers, 'the visibility add-ons'])
  const jobsOpen = isFeatureEnabled('jobsOpen')
  // Ticket 308: the Shop is parked until after launch, so no plan sells a
  // storefront while FEATURE_MARKETPLACE_OPEN is off.
  const marketplaceOpen = isFeatureEnabled('marketplaceOpen')
  const faq = faqItems(growthOpen, aiOn, jobsOpen, marketplaceOpen)
  const growthAdds = joinNames([
    ...(marketplaceOpen ? ['a storefront'] : []),
    'events',
    ...(jobsOpen ? ['job postings'] : []),
    'advanced analytics over 12 months',
  ])

  return (
    <>
      {/* Header */}
      <Section variant="pale-lavender">
        <PageHeader
          title="The BLACQList Pricing"
          subtitle={
            growthOpen
              ? `Getting listed is always free. ${aiLead}Starter adds the full page layout, more photos, review replies, and a simple analytics dashboard. Growth adds ${growthAdds}. Pay monthly or save about 20% with annual billing. Premium is on the way.`
              : `Getting listed is always free. ${aiLead}Starter adds the full page layout, more photos, review replies, and a simple analytics dashboard. Pay monthly or save about 20% with annual billing. Growth and Premium are on the way.`
          }
        />
      </Section>

      {/* Plan grid */}
      <Section variant="white">
        <SectionHeading subtitle="Start free and upgrade any time. Annual billing gives you two months free.">
          Plans for Every Stage of Growth
        </SectionHeading>

        <PricingPlans
          availability={availability}
          jobsOpen={jobsOpen}
          marketplaceOpen={marketplaceOpen}
        />
      </Section>

      {/* Ticket 239: every limit side by side, each step up marked in gold. */}
      <Section variant="white">
        <SectionHeading subtitle="Gold marks what each plan adds over the one before it.">
          Compare Every Plan
        </SectionHeading>
        <PlanCompareTable
          open={compareOpen(availability)}
          jobsOpen={jobsOpen}
          marketplaceOpen={marketplaceOpen}
          className="mt-6 max-w-6xl mx-auto"
        />
      </Section>

      {/* Waitlist for anything not yet purchasable */}
      <Section variant="pale-lavender">
        <SectionHeading
          subtitle={`${stillBuilding} are still being built. Tell us which one you want and we'll email you the day it opens, with no charge until then.`}
        >
          Waiting on Something?
        </SectionHeading>

        <LaunchWaitlist options={waitlistOptions} id="pricing-waitlist" />
      </Section>

      {/* Add-ons */}
      <Section variant="cream">
        <SectionHeading subtitle="Extra visibility beyond your monthly plan. Neither is open for purchase yet — add your name and we'll tell you when it is.">
          Add-Ons & Visibility Boosts
        </SectionHeading>

        {/* No price is shown on either card. Both had one ($299–$999/mo and
            $49–$99/30 days) with no purchase path behind it — advertising a
            price for something nobody can buy is the exact dishonesty this
            launch pass exists to remove. The prices go back when the products
            do. */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8 max-w-3xl">
          {/* Sponsored Spotlight */}
          <div className="rounded-xl border border-charcoal/15 bg-white p-6">
            <span className="inline-block rounded-full bg-amber-gold/15 text-amber text-sm font-subhead font-semibold px-2.5 py-1 mb-3">
              Coming Soon
            </span>
            <h3 className="font-headline text-lg text-brand-black mb-1">Sponsored Spotlight</h3>
            <p className="font-subhead text-sm text-charcoal mb-4">
              High-visibility placement on The BLACQList homepage, city pages, and category views.
              Limited inventory. Pricing will be published when it opens.
            </p>
            <Button
              asChild
              className="w-full rounded-full bg-brand-black text-white font-body font-bold hover:bg-charcoal min-h-[44px] h-auto text-sm"
            >
              <Link href="/for-sponsors">Talk to Us About Sponsorship</Link>
            </Button>
          </div>

          {/* BLACQ Boost */}
          <div className="rounded-xl border border-charcoal/15 bg-white p-6">
            <span className="inline-block rounded-full bg-pale-lavender text-brand-black text-sm font-subhead font-semibold px-2.5 py-1 mb-3">
              Coming Soon
            </span>
            <h3 className="font-headline text-lg text-brand-black mb-1">BLACQ Boost</h3>
            <p className="font-subhead text-sm text-charcoal mb-4">
              Boost your listing in search results and category pages for a focused 30-day window.
              Pay once, no subscription. Pricing will be published when it opens.
            </p>
            <Button
              asChild
              className="w-full rounded-full bg-brand-black text-white font-body font-bold hover:bg-charcoal min-h-[44px] h-auto text-sm"
            >
              {/* Was /sign-up — a button labelled "Join the waitlist" that
                  created an account and captured no interest. It now reaches the
                  form that actually records it. */}
              <Link href="#pricing-waitlist">Join the Waitlist</Link>
            </Button>
          </div>
        </div>
      </Section>

      {/* FAQ */}
      <Section variant="white">
        <SectionHeading subtitle="Still have questions? Reach us at hello@theblacqlist.com">
          Frequently Asked Questions
        </SectionHeading>

        <div className="mt-8 max-w-2xl divide-y divide-charcoal/10">
          {faq.map((item) => (
            <details key={item.q} className="group py-4">
              <summary className="flex cursor-pointer items-start justify-between gap-4 font-subhead font-semibold text-sm text-brand-black list-none">
                <span>{item.q}</span>
                <span
                  className="mt-0.5 shrink-0 text-charcoal-faint group-open:rotate-45 transition-transform"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 font-body text-sm text-charcoal leading-relaxed">{item.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* Sponsor teaser */}
      <section className="bg-deep-bg" aria-labelledby="sponsor-teaser-heading">
        <Container className="py-16 md:py-20 text-center">
          <p className="font-subhead text-gold text-sm uppercase tracking-[0.2em] mb-3">
            For Brands & Organizations
          </p>
          <h2
            id="sponsor-teaser-heading"
            className="font-headline text-3xl md:text-4xl text-white mb-4"
          >
            Sponsor the Platform Powering
            <br className="hidden sm:block" /> Black economic discovery.
          </h2>
          <p className="font-subhead text-pale-lavender text-base max-w-lg mx-auto mb-8">
            Partner with The BLACQList to reach an engaged, intentional audience that spends with
            purpose.
          </p>
          <Button
            asChild
            className="bg-amber-gold text-brand-black font-body font-bold hover:bg-light-gold rounded-full px-7 py-3 text-base min-h-[48px] h-auto"
          >
            <Link href="/for-sponsors">Explore Sponsorship</Link>
          </Button>
        </Container>
      </section>

      {/* Bottom CTA */}
      <Section variant="cream">
        <SectionHeading subtitle="Every business starts with a free listing. No credit card required. Move up to a paid plan whenever you're ready.">
          Start Free. Grow at Your Pace.
        </SectionHeading>
        <div className="mt-6">
          <Button
            asChild
            className="bg-brand-black text-white font-body font-bold hover:bg-charcoal rounded-full px-7 py-3 min-h-[44px] h-auto"
          >
            <Link href="/for-business#start">List Your Business Free</Link>
          </Button>
        </div>
      </Section>
    </>
  )
}
