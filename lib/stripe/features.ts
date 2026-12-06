import type { PlanSlug } from '@/lib/stripe/plans'

// Tier entitlements — the single source of truth for what each plan unlocks.
//
// Two mechanisms, mirroring how directory platforms (e.g. MyListing) package listings:
//   1. Boolean feature gates  — `canAccess(tier, feature)`  → is this block available at all?
//   2. Numeric field limits   — `TIER_LIMITS[tier]`         → how much of it can they use?
//
// Together these are what make Growth and Premium worth their price. Before 2026-07-27 every gated
// feature unlocked at Starter, which left Growth's only real advantage over Starter as a higher
// photo cap — a $30/mo difference for 10 photos that nobody upgrades for. See
// `docs/blacqlist/monetization/time-to-1m-and-ai-margin-review.md` Part 3.
//
// ─────────────────────────────────────────────────────────────────────────────
// WHAT IS DELIBERATELY *NOT* HERE: the Certified Black-Owned badge.
//
// Ownership labels (Black-Owned / Certified Black-Owned / Ally) are never purchasable. Every tier is
// sold to every label at the same price, and certification stays *earned* — verified + published +
// 5 published reviews + 3.5 average + 90 days since claim approval + complete business details — at
// every tier including Free. The rule lives in `lib/services/trust/certification.ts` and its SQL twin
// `20260822000000_certification_rule_alignment.sql`, not here; this comment previously quoted the
// superseded V1 criteria (6 reviews / 4.0 / 90 days "active"), corrected 2026-08-22.
// `certified` must never become a `GatedFeature`; a badge that can be bought is not a trust signal,
// and the flow-map moat is built on that signal being credible.
//
// `verified_badge` below is listed at tier 1, but nothing reads it, on purpose. Verified is free for
// every claimed owner: the dashboard verification flow never checks the tier, and the plan copy says
// so ([Decision — founder, 2026-10-03], plan-features audit). Do not wire this gate up without a new
// decision; it would turn an earned badge into a paid one.
// ─────────────────────────────────────────────────────────────────────────────

export type GatedFeature =
  // ── Starter+ — "Look legitimate": the credibility tier
  | 'analytics'
  | 'ai_suggestions'
  | 'review_response'
  | 'verified_badge'
  | 'listing_video'
  | 'faqs'
  | 'social_links'
  | 'hide_platform_badge'
  | 'credentials'
  | 'documents'
  | 'highlights'
  | 'chapters_layout'
  | 'choose_page_look'
  | 'map_logo_pin'
  // ── Growth+ — "Get chosen": the merchandising tier
  | 'priority_placement'
  | 'review_criteria'
  | 'storefront'
  | 'photo_albums'
  | 'service_menu_pricing'
  | 'events'
  | 'team_members'
  | 'editorial_eligibility'
  | 'analytics_advanced'
  | 'ai_item_writeups'
  | 'priority_support'
  // ── Premium — "Keep customers coming back": coupons, booking, and the spend view.
  //    Renamed 2026-10-03; "Own the category" read as exclusivity, which is not sold.
  | 'coupons'
  | 'booking_requests'
  | 'multi_location'
  | 'category_exclusivity'
  | 'spend_impact_panel'
  | 'sonnet_agents'
  | 'dedicated_support'

// Tier order for comparison: 0=free, 1=starter, 2=growth, 3=premium.
// Exported so callers that need to *compare* two tiers (rather than test one
// against a feature) use this ordering instead of re-declaring their own — a
// second copy of it drifting is how a paid tier silently stops outranking a free
// one.
export const TIER_RANK: Record<string, number> = {
  free: 0,
  starter: 1,
  growth: 2,
  premium: 3,
}

// Exported (ticket 184) so the page section registry (lib/entity-page/sections.ts)
// derives each section's minimum tier from here rather than keeping a second
// copy that could drift. Still read through `canAccess` everywhere else.
export const FEATURE_MIN_TIER: Record<GatedFeature, number> = {
  // Starter+ (1)
  analytics: 1,
  ai_suggestions: 1,
  review_response: 1,
  verified_badge: 1,
  listing_video: 1,
  faqs: 1,
  social_links: 1,
  hide_platform_badge: 1,
  credentials: 1,
  documents: 1,
  highlights: 1,
  // Ticket 233 (founder, 2026-11-19): Starter keeps priced menus.
  service_menu_pricing: 1,
  // Ticket 239 (founder, 2026-11-21): the full page layout is a Starter and up
  // perk, including pages the platform added. Free stops at 3 photos, one short
  // of the layout's 4, and this gate covers pages that already hold more.
  chapters_layout: 1,
  // Ticket 325 (founder, 2026-12-06): Starter and up pick the full page's
  // look. Below Starter the saved look is ignored, not deleted.
  choose_page_look: 1,
  // Ticket 244 (founder, 2026-11-21): a claimed page on Starter and up wears
  // its logo as its map pin. Only the look is paid: map order and which pins
  // get a number stay trust-based (lib/map/rankListings.ts).
  map_logo_pin: 1,
  // Growth+ (2)
  priority_placement: 2,
  review_criteria: 2,
  storefront: 2,
  photo_albums: 2,
  events: 2,
  team_members: 2,
  editorial_eligibility: 2,
  analytics_advanced: 2,
  // Ticket 242 (founder, 2026-11-21): AI help writing product, service, event
  // and job descriptions. Starter's AI help covers the page text, captions,
  // review replies, Happening Now posts and the monthly read of the numbers.
  ai_item_writeups: 2,
  priority_support: 2,
  // Premium (3)
  coupons: 3,
  booking_requests: 3,
  multi_location: 3,
  category_exclusivity: 3,
  spend_impact_panel: 3,
  sonnet_agents: 3,
  dedicated_support: 3,
}

export function canAccess(tier: string | null, feature: GatedFeature): boolean {
  const rank = TIER_RANK[tier ?? 'free'] ?? 0
  return rank >= FEATURE_MIN_TIER[feature]
}

/**
 * Whether a page's saved social links appear on it. An owner-made page can
 * save them on Free (the site import fills them in, ticket 127), and they show
 * from Starter up. A page we added from public sources shows them on any plan:
 * those links came with the page, not with a plan. A creator page shows them
 * on any plan too (ticket 133): for a creator, socials are the page.
 */
export function socialLinksShowOnPage(
  source: string | null,
  tier: string | null,
  entityType?: string | null
): boolean {
  return source !== 'owner' || entityType === 'creator' || canAccess(tier, 'social_links')
}

// Numeric per-field limits. `null` means unlimited — callers must branch on null before comparing
// (see `app/api/media/upload/route.ts` for the established pattern).
//
// Premium is "unlimited" in customer-facing copy but carries generous hard caps on the two drivers
// with real marginal cost — photos (storage/egress) and AI generations (LLM spend). Everything else
// is metadata and genuinely free to uncap.
export interface TierLimits {
  /** Gallery photos. The main storage/egress cost tail. */
  photos: number | null
  /** Embedded videos on the listing page. */
  videos: number | null
  /** FAQ / accordion entries. */
  faqs: number | null
  /** Attribute + tag selections (MyListing-style term limits). */
  attributes: number | null
  /** Marketplace products + services combined. */
  products: number | null
  /** Concurrently active events. */
  events: number | null
  /**
   * Included job postings per rolling 30 days — NOT a cap on jobs.
   * Postings beyond this are purchasable at every tier, including free, so this
   * is an allowance rather than a gate. That is why `jobs` has no `GatedFeature`
   * counterpart: nothing about jobs is tier-locked, only tier-discounted.
   * A posting consumes one slot for 30 days and then the slot refills.
   */
  jobs: number | null
  /** Team members shown on the listing. */
  teamMembers: number | null
  /** Locations (listings) under one owner account. */
  locations: number | null
  /**
   * Pages the owner's plan covers (ticket 238, founder 2026-11-21). A plan
   * belongs to the owner, not the page. The database twin is plan_page_cap()
   * in 20261201000000_owner_plan_pages.sql; tests/plan-pages-parity.test.ts
   * keeps the two in step.
   */
  pagesCovered: number
  /** Successful AI generations per listing per 30 days. Enforced by ticket 104. */
  aiGenerationsPerMonth: number | null
  /** Listing description cap. Free is short on purpose — it is the upgrade prompt. */
  descriptionChars: number | null
  /** How far back the owner analytics dashboard can look. 0 = no analytics. */
  analyticsHistoryDays: number
  /**
   * Buttons on the page beyond the main one (owner-experience round 2, part B).
   * The automatic "Message" button never counts.
   */
  extraButtons: number
  /**
   * Happening now posts that are on at once, live or scheduled (part F).
   * Drafts and ended posts don't count.
   */
  activePosts: number | null
  /** Downloadable PDFs: the menu, the rate card (ticket 194). */
  documents: number
  /** "Why choose us" bullets or "How it works" steps a page shows (ticket 195). */
  highlights: number
}

export const TIER_LIMITS: Record<PlanSlug, TierLimits> = {
  free: {
    // Ticket 239 (founder, 2026-11-21): 3 photos. The 4th photo is where the
    // full page layout starts (CHAPTERS_MIN_PHOTOS), and that stays paid.
    photos: 3,
    videos: 0,
    faqs: 0,
    attributes: 3,
    products: 0,
    events: 0,
    jobs: 0,
    teamMembers: 0,
    locations: 1,
    pagesCovered: 1,
    aiGenerationsPerMonth: 0,
    descriptionChars: 300,
    analyticsHistoryDays: 0,
    extraButtons: 0,
    activePosts: 0,
    documents: 0,
    highlights: 0,
  },
  starter: {
    photos: 10,
    videos: 1,
    faqs: 5,
    attributes: 10,
    products: 0,
    events: 0,
    jobs: 0,
    teamMembers: 0,
    locations: 1,
    pagesCovered: 1,
    aiGenerationsPerMonth: 20,
    descriptionChars: null,
    analyticsHistoryDays: 30,
    extraButtons: 1,
    activePosts: 1,
    documents: 1,
    highlights: 4,
  },
  growth: {
    photos: 25,
    videos: 3,
    faqs: null,
    attributes: null,
    products: 25,
    events: 3,
    jobs: 1,
    teamMembers: 5,
    locations: 1,
    pagesCovered: 2,
    aiGenerationsPerMonth: 50,
    descriptionChars: null,
    analyticsHistoryDays: 365,
    extraButtons: 2,
    activePosts: 3,
    documents: 3,
    highlights: 6,
  },
  premium: {
    photos: 50,
    videos: null,
    faqs: null,
    attributes: null,
    products: null,
    events: null,
    // Deliberately a number, not `null`, on the tier where everything else is
    // uncapped: a job posting carries real marginal cost (it is the thing being
    // sold), so Premium gets a larger allowance, not an unlimited one. Postings
    // past 3 are purchasable like anyone else's.
    jobs: 3,
    teamMembers: null,
    locations: 3,
    pagesCovered: 3,
    aiGenerationsPerMonth: 100,
    descriptionChars: null,
    analyticsHistoryDays: 365,
    extraButtons: 3,
    activePosts: 5,
    documents: 10,
    highlights: 6,
  },
}

// Resolves a tier string (possibly null or unrecognized, e.g. a lapsed subscription) to its limits.
// Unknown tiers fall back to free — fail closed, never open.
export function limitsFor(tier: string | null): TierLimits {
  if (tier === 'starter') return TIER_LIMITS.starter
  if (tier === 'growth') return TIER_LIMITS.growth
  if (tier === 'premium') return TIER_LIMITS.premium
  return TIER_LIMITS.free
}

// Maximum gallery photos per tier. Kept as a named export for existing callers.
export const PHOTO_LIMITS: Record<PlanSlug, number | null> = {
  free: TIER_LIMITS.free.photos,
  starter: TIER_LIMITS.starter.photos,
  growth: TIER_LIMITS.growth.photos,
  premium: TIER_LIMITS.premium.photos,
}

// Named accessors. Thin wrappers over `limitsFor`, kept because they read better at call sites and
// because `photoLimit` predates the limits map — its signature must not change.
export function photoLimit(tier: string | null): number | null {
  return limitsFor(tier).photos
}

/** Happening now posts on at once (part F). `null` means no limit. */
export function activePostLimit(tier: string | null): number | null {
  return limitsFor(tier).activePosts
}

export function videoLimit(tier: string | null): number | null {
  return limitsFor(tier).videos
}

export function faqLimit(tier: string | null): number | null {
  return limitsFor(tier).faqs
}

export function attributeLimit(tier: string | null): number | null {
  return limitsFor(tier).attributes
}

export function productLimit(tier: string | null): number | null {
  return limitsFor(tier).products
}

export function eventLimit(tier: string | null): number | null {
  return limitsFor(tier).events
}

// Included job postings per rolling 30 days. See `TierLimits.jobs` — this is an
// allowance, not a cap; `lib/stripe/jobPostings.ts` sells anything beyond it.
export function jobLimit(tier: string | null): number | null {
  return limitsFor(tier).jobs
}

export function teamMemberLimit(tier: string | null): number | null {
  return limitsFor(tier).teamMembers
}

/** PDFs a page offers to download (ticket 194). 0 on Free. */
export function documentLimit(tier: string | null): number {
  return limitsFor(tier).documents
}

/** Highlights or process steps a page shows (ticket 195). 0 on Free. */
export function highlightLimit(tier: string | null): number {
  return limitsFor(tier).highlights
}

/** Buttons beyond the main one. Never null: every plan has a fixed number. */
export function extraButtonLimit(tier: string | null): number {
  return limitsFor(tier).extraButtons
}

export function locationLimit(tier: string | null): number | null {
  return limitsFor(tier).locations
}

/** Pages the owner's plan covers (ticket 238): Free 1, Starter 1, Growth 2, Premium 3. */
export function pageCap(tier: string | null): number {
  return limitsFor(tier).pagesCovered
}

export function descriptionCharLimit(tier: string | null): number | null {
  return limitsFor(tier).descriptionChars
}

export function analyticsHistoryDays(tier: string | null): number {
  return limitsFor(tier).analyticsHistoryDays
}

// Monthly AI generation quota per listing. Ticket 242 (founder, 2026-11-21): Starter 20, Growth 50,
// Premium 100 (was 10/100/500); the plan cards lead with what AI helps with, not the number.
// Ticket 104's limiter reads this rather than a hardcoded
// constant, so the cost guardrail and the pricing lever can never drift apart.
export function aiQuota(tier: string | null): number | null {
  return limitsFor(tier).aiGenerationsPerMonth
}

// True when `count` is already at or over the tier's limit for that field. Centralizes the
// null-means-unlimited branch so each call site does not re-derive it.
export function isAtLimit(
  tier: string | null,
  key: keyof Omit<TierLimits, 'analyticsHistoryDays'>,
  count: number
): boolean {
  const limit = limitsFor(tier)[key]
  if (limit === null) return false
  return count >= limit
}
