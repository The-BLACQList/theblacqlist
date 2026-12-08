import { aiQuota, pageCap } from '@/lib/stripe/features'

export type PlanSlug = 'free' | 'starter' | 'growth' | 'premium'

export type BillingCycle = 'monthly' | 'annual'

export interface PlanMeta {
  slug: PlanSlug
  name: string
  tagline: string
  price_monthly: number
  price_yearly: number
  features: string[]
  /**
   * Small print under the bullets (ticket 242): how often AI help can be used.
   * Hidden with the bullets on a card that cannot be bought.
   */
  finePrint?: string
  cta: string
  highlighted: boolean
}

// Single source of truth for tier names, prices, taglines, and human-facing
// feature lists. Both the dashboard upgrade page and the public /pricing page
// import from here so they can never drift. The DB `plans` table is the source
// only for Stripe price IDs and the active flag — never for display copy.
//
// Annual prices are ~20% off (whole-dollar; annualSavingsPct rounds each to 20%).
//
// Every tier is sold to every business at the same price regardless of ownership label
// (Black-Owned / Certified Black-Owned / Ally). No tier, price, or benefit is restricted by
// ownership, and the Certified badge is earned, never purchased — see the note in
// `lib/stripe/features.ts`. Do not add an ownership-conditional plan or price here.
//
// Entitlements behind this copy live in `lib/stripe/features.ts`. When a bullet changes, change the
// gate or limit too — this list is marketing copy, not the enforcement boundary.
// Every bullet below was traced to its gate or limit on 2026-10-03
// (docs/blacqlist/design/plan-features-audit-2026-10.md). Free and Starter are
// on sale, so each of their bullets must be something the code enforces today.
// Growth goes on sale on its own, before Premium (founder, 2026-10-28, ticket
// 143). Its list was cut to what works today: search terms, team members and
// 1-day support came off until they are built and staffed. Premium is not for
// sale; a card that cannot be bought renders no bullets (PricingPlans,
// UpgradePlans), and Premium's list holds only what we can realistically build.
// AI help is live (2026-10-16). Each paid plan's small print comes from
// aiQuota() and names the same number the quota enforces (tickets 146 and 242).
// Ticket 238: a plan belongs to the owner and covers some of their pages. The
// number comes from pageCap(), the same one the database enforces. Free has no
// line: the founder chose (2026-11-21) not to state anything about extra pages.
// Ticket 338 (founder, 2026-12-08): "Upgrade N business pages", with what the
// plan below has in brackets like the other raised numbers.
const PAGES_EXTRA: Partial<Record<PlanSlug, string>> = {
  growth: ', like a second location (Starter has 1)',
  premium: ' (Growth has 2)',
}
function pagesLine(slug: PlanSlug): string {
  const cap = pageCap(slug)
  const base = cap === 1 ? 'Upgrade 1 business page' : `Upgrade up to ${cap} business pages`
  return `${base}${PAGES_EXTRA[slug] ?? ''}`
}

// Ticket 242 (founder, 2026-11-21): each plan says what AI helps with, and the
// number sits in the small print. Never "drafts", and no assistant name. Each
// line is true because the agents behind it check the same gates
// (lib/ai/agents.ts `gate`): Starter's from `ai_suggestions`, Growth's
// write-ups from `ai_item_writeups`.
// Ticket 289: the plan lines that name jobs. While FEATURE_JOBS_OPEN is off
// (founder 2026-11-27: "We'll take jobs off altogether"), planFeatures() drops
// or rewords them, so no plan sells something nobody can use.
const GROWTH_AI_LINE = 'AI help with product, service, event, and job descriptions too'
const GROWTH_JOB_LINE = '1 job posting every 30 days'
const GROWTH_ANALYTICS_LINE =
  'Advanced analytics: 12 months (Starter has 30 days), each number compared with the period before, and numbers for your events and jobs'
const PREMIUM_JOB_LINE = '3 job postings every 30 days (Growth has 1)'

/** What each job line becomes while jobs are closed. Null drops it. */
const JOBS_CLOSED_LINES: ReadonlyMap<string, string | null> = new Map([
  [GROWTH_AI_LINE, 'AI help with product, service, and event descriptions too'],
  [GROWTH_JOB_LINE, null],
  [
    GROWTH_ANALYTICS_LINE,
    'Advanced analytics: 12 months (Starter has 30 days), each number compared with the period before, and numbers for your events',
  ],
  [PREMIUM_JOB_LINE, null],
])

// Ticket 308: the plan lines that sell the storefront. The Shop is parked until
// after launch (FEATURE_MARKETPLACE_OPEN off, founder 2026-12-02: "yes 4"), so
// while it is closed planFeatures() drops or rewords them, the same way as the
// job lines above.
const GROWTH_STOREFRONT_LINE = 'A storefront for up to 25 products and services'
const PREMIUM_STOREFRONT_LINE = 'Unlimited products, services, and events (Growth has 25 and 3)'

/** What each storefront line becomes while the Shop is closed. Null drops it. */
const SHOP_CLOSED_LINES: ReadonlyMap<string, string | null> = new Map([
  [GROWTH_STOREFRONT_LINE, null],
  [PREMIUM_STOREFRONT_LINE, 'Unlimited events (Growth has 3)'],
])

/** The switches that change a plan's lines: FEATURE_JOBS_OPEN and FEATURE_MARKETPLACE_OPEN. */
export interface PlanLineSwitches {
  jobsOpen: boolean
  marketplaceOpen: boolean
}

function swapLines(
  lines: readonly string[],
  swaps: ReadonlyMap<string, string | null>
): readonly string[] {
  return lines.flatMap((line) => {
    if (!swaps.has(line)) return [line]
    const swap = swaps.get(line)
    return swap ? [swap] : []
  })
}

/** Starter's first added line (ticket 338). The Starter cards link it to /example. */
export const STARTER_FULL_PAGE_LINE = 'The full customizable page, in the look you choose'

const AI_JOBS: Record<Exclude<PlanSlug, 'free'>, string> = {
  starter:
    'AI help with your page text, Instagram captions, review replies, and promotions, plus a monthly read of your numbers',
  growth: GROWTH_AI_LINE,
  premium: 'The most AI help of any plan',
}

function aiLine(slug: Exclude<PlanSlug, 'free'>): string {
  return AI_JOBS[slug]
}

/** "AI help up to 50 times a month per page (Starter has 20)." The number is the quota enforced. */
export function aiFinePrint(slug: PlanSlug): string | undefined {
  const quota = aiQuota(slug)
  if (quota === 0) return undefined
  if (quota === null) return 'AI help with no monthly limit.'
  const below = slug === 'growth' ? 'starter' : slug === 'premium' ? 'growth' : null
  const belowQuota = below ? aiQuota(below) : null
  const was =
    below && belowQuota ? ` (${below === 'starter' ? 'Starter' : 'Growth'} has ${belowQuota})` : ''
  return `AI help up to ${quota} times a month per page${was}.`
}

// Ticket 239 (founder, 2026-11-21): side by side, it must be obvious how much
// more each step up gives. Each paid list opens with "Everything in {lower}",
// which the cards print as a lead-in, and a line that raises a number says
// what the plan below has, in brackets. The full grid of every limit is
// lib/stripe/planCompare.ts, built from the same limits.
export const PLANS: PlanMeta[] = [
  {
    slug: 'free',
    name: 'Free',
    tagline: 'Be found.',
    price_monthly: 0,
    price_yearly: 0,
    features: [
      'A basic page with hours, contact info, and website',
      'A short description (up to 300 characters)',
      'Up to 3 photos',
      'Up to 3 details customers filter by, like outdoor seating',
      'Category, city, and search placement',
      'A map pin once your address is confirmed',
      'Community reviews, checked before they post',
      'Claim it and get Verified, free',
    ],
    cta: 'Get Started',
    highlighted: false,
  },
  {
    slug: 'starter',
    name: 'Starter',
    tagline: 'Look legitimate.',
    price_monthly: 19,
    price_yearly: 182,
    features: [
      'Everything in Free',
      // Ticket 338 (founder, 2026-12-08): the full page is Starter's biggest
      // selling point, so it leads; the cards link it to /example.
      STARTER_FULL_PAGE_LINE,
      aiLine('starter'),
      pagesLine('starter'),
      'Your logo as your map pin, once your page is claimed',
      'Up to 10 photos (Free has 3)',
      'A video on your page, your own upload or a link',
      'Your menu or service list, with prices',
      'Your full story, with no length limit',
      'Up to 10 details customers filter by (Free has 3)',
      'A common questions section (up to 5)',
      'Social links on your page',
      '1 extra CTA button on your page',
      'Promote a sale, event, or news at the top of your page, 1 post at a time',
      'Reply to reviews in public',
      'A simple analytics dashboard: views, saves, and taps over the last 30 days',
    ],
    finePrint: aiFinePrint('starter'),
    cta: 'Upgrade to Starter',
    highlighted: false,
  },
  {
    slug: 'growth',
    name: 'Growth',
    tagline: 'Get chosen.',
    price_monthly: 49,
    price_yearly: 470,
    features: [
      'Everything in Starter',
      aiLine('growth'),
      pagesLine('growth'),
      GROWTH_STOREFRONT_LINE,
      'Up to 3 events at a time',
      GROWTH_JOB_LINE,
      'Up to 25 photos (Starter has 10)',
      'Up to 3 videos (Starter has 1)',
      'No limit on common questions or details customers filter by',
      'Up to 3 promotions running at a time (Starter has 1)',
      'Up to 2 extra CTA buttons on your page (Starter has 1)',
      GROWTH_ANALYTICS_LINE,
    ],
    finePrint: aiFinePrint('growth'),
    cta: 'Upgrade to Growth',
    highlighted: true,
  },
  {
    slug: 'premium',
    name: 'Premium',
    tagline: 'Keep customers coming back.',
    price_monthly: 99,
    price_yearly: 950,
    features: [
      'Everything in Growth',
      aiLine('premium'),
      pagesLine('premium'),
      'Coupons and deals',
      'Booking requests',
      PREMIUM_STOREFRONT_LINE,
      PREMIUM_JOB_LINE,
      'Up to 50 photos (Growth has 25)',
      'Up to 5 promotions running at a time (Growth has 3)',
      'Up to 3 extra CTA buttons on your page (Growth has 2)',
      'Link up to 3 locations so each page lists the others',
      'Your community spend view, once 5 or more receipts are logged',
      'A named support contact',
    ],
    finePrint: aiFinePrint('premium'),
    cta: 'Upgrade to Premium',
    highlighted: false,
  },
]

/**
 * A plan's lines as a visitor should see them today. With jobs closed
 * (ticket 289) the job lines are dropped or reworded; with the Shop closed
 * (ticket 308) the storefront lines are. Both open, it is the list as written.
 * Every card, Cue's plan help and anything else that prints a plan's lines
 * reads them through here.
 */
export function planFeatures(
  plan: Pick<PlanMeta, 'features'>,
  opts: PlanLineSwitches
): readonly string[] {
  let lines: readonly string[] = plan.features
  if (!opts.jobsOpen) lines = swapLines(lines, JOBS_CLOSED_LINES)
  if (!opts.marketplaceOpen) lines = swapLines(lines, SHOP_CLOSED_LINES)
  return lines
}

/** "Everything in Starter" when a list opens with it (ticket 239), else null. */
export function leadIn(features: readonly string[]): string | null {
  return features[0]?.startsWith('Everything in ') ? features[0] : null
}

/** The lines a card prints as bullets: the list without its lead-in. */
export function addedLines(features: readonly string[]): readonly string[] {
  return leadIn(features) ? features.slice(1) : features
}

export function getPlanMeta(slug: PlanSlug): PlanMeta {
  const plan = PLANS.find((p) => p.slug === slug)
  if (!plan) throw new Error(`Unknown plan slug: ${slug}`)
  return plan
}

// Annual price expressed as an effective monthly rate (yearly / 12).
export function annualPerMonth(plan: PlanMeta): number {
  return Math.round((plan.price_yearly / 12) * 100) / 100
}

// Percentage saved by paying annually vs. 12× the monthly price.
// Annual prices are set so this rounds to ~20% for every paid tier.
export function annualSavingsPct(plan: PlanMeta): number {
  const yearlyAtMonthly = plan.price_monthly * 12
  if (yearlyAtMonthly === 0) return 0
  return Math.round(((yearlyAtMonthly - plan.price_yearly) / yearlyAtMonthly) * 100)
}

// Used by the webhook: map an incoming Stripe price ID back to a plan slug.
// Price IDs are stored in the DB (plans.stripe_price_id_monthly /
// stripe_price_id_yearly) — this helper is a convenience for cases where we
// have a price ID but no DB row in hand (e.g., inside the webhook handler).
export function getPlanSlugByPriceId(
  priceId: string,
  priceMap: Record<string, PlanSlug>
): PlanSlug | null {
  return priceMap[priceId] ?? null
}
