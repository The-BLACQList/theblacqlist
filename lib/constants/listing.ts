// Canonical value sets — these MUST match the LIVE DB CHECK constraints, which
// are set by migration `20260524000001_fix_entity_location_cta_constraints`
// (+ `20260622000007` re-adding 'event', `20260813000000` re-adding 'job' and
// `20261008010000` adding 'creator' to entity_type). NOTE: these differ from the original `20260510000000` schema —
// that earlier constraint was superseded.
// Do not "reconcile" against the initial schema; 20260524000001 is the truth.
export const VALID_ENTITY_TYPES = [
  'business',
  'restaurant',
  'service_provider',
  'creative',
  'professional',
  'vendor',
  'event',
  'job',
  'creator',
] as const

// Authoritative business ownership label (listings.ownership_label CHECK, set by
// migration `20260707000000_listings_ownership_label`, widened by
// `20270124000000_black_institution_label`). Single-select, required
// at submission. 'black_owned' = majority (>=51%) Black ownership + operational
// control; 'ally' = supports Black-owned businesses, not itself Black-owned;
// 'black_institution' = nobody owns it privately (a historically Black college,
// a Black museum, a nonprofit, a member-owned credit union). Ticket 508.
// Black-Owned is centered by editorial ranking only — NOT a commerce gate.
export const VALID_OWNERSHIP_LABELS = ['black_owned', 'ally', 'black_institution'] as const

export type OwnershipLabel = (typeof VALID_OWNERSHIP_LABELS)[number]

/**
 * What someone adding their own page may choose. Only The BLACQList gives a page
 * the Black Institution label; the database refuses it from anyone else too
 * (`listings_institution_label_guard`).
 */
export const SELF_SERVE_OWNERSHIP_LABELS = ['black_owned', 'ally'] as const

/**
 * The approved one-line meaning of the Ally label. One source, so the add-business
 * step, the filter, and the listing page never drift apart. Legal wording: do not
 * reword without the founder.
 */
export const ALLY_ONE_LINER = 'Not Black-owned, but supports Black-owned businesses.'

/**
 * The one-line meaning of the Black Institution label. Legal wording, same rule
 * as ALLY_ONE_LINER. [Decision needed: founder OKs these words before a live
 * page carries the label (ticket 508).]
 */
export const BLACK_INSTITUTION_ONE_LINER =
  'Not privately owned. Black-led, or dedicated to Black communities, history or culture.'

export const OWNERSHIP_LABEL_META: Record<
  OwnershipLabel,
  { label: string; shortLabel: string }
> = {
  black_owned: { label: 'Black-Owned', shortLabel: 'Black-Owned' },
  ally: { label: 'Ally', shortLabel: 'Ally' },
  black_institution: { label: 'Black Institution', shortLabel: 'Black Institution' },
}

// [Decision — founder, 2026-10-19] Creator pages store the same two values, so
// filters and counts treat creators like every other page. Only an ally page is
// ever labeled ("Ally Creator" for a person); there is no Black Creator label.
export const ALLY_CREATOR_LABEL = 'Ally Creator'

/** The ownership label as a page of this type shows it. */
export function ownershipLabelText(label: OwnershipLabel, entityType?: string | null): string {
  return entityType === 'creator' && label === 'ally'
    ? ALLY_CREATOR_LABEL
    : OWNERSHIP_LABEL_META[label].label
}

/**
 * The label a page shows, or null when it shows none. Black-owned is the default
 * and goes unsaid (founder 2026-10-16); Ally and Black Institution are named.
 * Every place that shows the label asks here, so they can't disagree.
 */
export function shownOwnershipLabel(
  label: string | null | undefined,
  entityType?: string | null
): string | null {
  return label === 'ally' || label === 'black_institution'
    ? ownershipLabelText(label, entityType)
    : null
}

/**
 * Whether a page may show this highlight. Someone may have ticked "Black-Owned"
 * on a museum years ago; beside "Black Institution" it would contradict the
 * label, so the label wins. Nothing is deleted.
 */
export function showsHighlight(slug: string, label: string | null | undefined): boolean {
  return !(slug === 'black-owned' && label === 'black_institution')
}

/** What a shown label means, in the approved words; null when none is shown. */
export function ownershipOneLiner(label: string | null | undefined): string | null {
  if (label === 'ally') return ALLY_ONE_LINER
  if (label === 'black_institution') return BLACK_INSTITUTION_ONE_LINER
  return null
}

// Trust ladder (listings.trust_tier CHECK, set by the initial schema
// `20260510000000_initial_blacqlist_mvp_schema` and never superseded — verified
// against every later migration that touches trust_tier). Order is meaningful:
// it is the ladder, lowest to highest. Promotion unclaimed → claimed happens on
// claim approval; claimed → verified is a founder-only grant; verified →
// certified is automatic (see lib/services/trust/certification.ts).
export const VALID_TRUST_TIERS = ['unclaimed', 'claimed', 'verified', 'certified'] as const

export type TrustTier = (typeof VALID_TRUST_TIERS)[number]

// Tiers an admin may set by hand. Every tier is reachable: demotion back down
// the ladder is a legitimate corrective act (a bad claim, a revoked
// verification), so the manual control must not silently omit the lower rungs.
export const MANUAL_TRUST_TIERS = VALID_TRUST_TIERS

export const TRUST_TIER_META: Record<TrustTier, { label: string }> = {
  unclaimed: { label: 'Unclaimed' },
  claimed: { label: 'Claimed' },
  verified: { label: 'Verified' },
  certified: { label: 'Certified' },
}

export const VALID_LOCATION_TYPES = [
  'physical',
  'virtual',
  'hybrid',
  'service_area',
  'national',
  'traveling',
] as const

export type LocationType = (typeof VALID_LOCATION_TYPES)[number]

/**
 * Plain-language label for each location_type. The stored values are snake_case
 * enum keys ('service_area'), never hyphenated and never user-facing.
 *
 * This exists because the entity page rendered the raw value through
 * `location_type.replace(/-/g, ' ')` + `capitalize` — a no-op on all six values,
 * since none contains a hyphen — so a "Comes to you" business read
 * **"Service_area"** on its own page while Discover's facet said "Comes to you"
 * for the same row. Two other label sets already existed (the Discover facet and
 * the submit form) and disagreed with each other, so the vocabulary is settled
 * here and derived from, not recopied. Fixed 2026-09-03.
 *
 * Two surface-specific maps deliberately stay separate rather than deriving from
 * this one, because they encode placement rather than vocabulary:
 * `TemplateInfoRail.LOCATION_NOTES` (empty string = the rail says nothing, since
 * a storefront's city line is already above it) and `EntityCard.LOCATION_COPY`
 * (standalone vs. suffix against the city line).
 */
export const LOCATION_TYPE_META: Record<LocationType, { label: string }> = {
  physical: { label: 'Storefront' },
  virtual: { label: 'Online Only' },
  hybrid: { label: 'Storefront + Online' },
  service_area: { label: 'Comes to You' },
  national: { label: 'Ships Nationwide' },
  traveling: { label: 'Mobile / Pop-Up' },
}

/**
 * The Products & Services avenue, defined by where a business operates rather
 * than by `entity_type`.
 *
 * The tile used to link to `?type=service_provider` and count
 * `service_provider + vendor`, and both were zero: every published listing is
 * `entity_type='business'`. What the avenue actually means — "operate solely
 * online, may not have an address, may be mobile and/or service based"
 * [founder, 2026-09-03] — is `location_type`, which is already a live facet.
 *
 * The tile's href and the tile's count both read this constant so they cannot
 * drift apart: a count that disagrees with the page it links to is the same
 * class of defect as the zero it replaces.
 */
export const PRODUCTS_SERVICES_LOCATION_TYPES = [
  'virtual',
  'service_area',
  'national',
  'traveling',
] as const satisfies readonly LocationType[]

/**
 * How You Get It (ticket 322): the shopper's four words over the six stored
 * `location_type` values. One set of words on Discover, its chips and the map.
 *
 * [Decision — founder, 2026-12-06] Businesses are sorted two ways, by Category
 * and by How You Get It. The owner question keeps its own wording (A Place
 * They Visit, I Come to Them, Online or Shipped, Pop-Ups and Markets, in
 * lib/categories/sorting-guide.ts) and no stored value changes.
 *
 * `hybrid` (a storefront that also sells online) sits in two groups on
 * purpose: a shopper looking for either finds it. LOCATION_TYPE_META above
 * keeps the per-value labels for the places that describe one listing.
 *
 * Since 322 the home Products & Services door links to They Come to You plus
 * Online & Shipped, not PRODUCTS_SERVICES_LOCATION_TYPES. That constant stays
 * for the old `?type=service_provider` link, which is now a "Services" chip.
 */
export const HOW_YOU_GET_IT = [
  { id: 'visit', label: 'Visit Them', values: ['physical', 'hybrid'] },
  { id: 'come', label: 'They Come to You', values: ['service_area'] },
  { id: 'online', label: 'Online & Shipped', values: ['virtual', 'national', 'hybrid'] },
  { id: 'popup', label: 'Pop-Ups & Markets', values: ['traveling'] },
] as const satisfies readonly {
  id: string
  label: string
  values: readonly LocationType[]
}[]

export type HowYouGetItId = (typeof HOW_YOU_GET_IT)[number]['id']

/** The filter's heading, wherever it shows. */
export const HOW_YOU_GET_IT_TITLE = 'How You Get It'

export const VALID_CTA_TYPES = [
  'book',
  'order',
  'call',
  'message',
  'email',
  'visit',
  'get-quote',
  'shop',
  'subscribe',
  'contact',
  'commission',
  'inquire',
  'get-tickets',
  'rsvp',
  'register',
  'learn-more',
  'apply',
  'buy-now',
] as const

// ─── Job posting value sets ──────────────────────────────────────────────────
// These MUST match the CHECK constraints on `listing_details_job`, set by
// migration `20260813000000_job_entity`. Like LINK_TYPES below, they live in
// this plain module — NOT in a 'use server' action — because client forms import
// them to render <select> options.

export const JOB_EMPLOYMENT_TYPES = [
  'full-time',
  'part-time',
  'contract',
  'temporary',
  'internship',
  'volunteer',
] as const

export type JobEmploymentType = (typeof JOB_EMPLOYMENT_TYPES)[number]

export const JOB_EMPLOYMENT_TYPE_META: Record<JobEmploymentType, { label: string }> = {
  'full-time': { label: 'Full-Time' },
  'part-time': { label: 'Part-Time' },
  contract: { label: 'Contract' },
  temporary: { label: 'Temporary' },
  internship: { label: 'Internship' },
  volunteer: { label: 'Volunteer' },
}

export const JOB_WORKPLACE_TYPES = ['on-site', 'hybrid', 'remote'] as const

export type JobWorkplaceType = (typeof JOB_WORKPLACE_TYPES)[number]

export const JOB_WORKPLACE_TYPE_META: Record<JobWorkplaceType, { label: string }> = {
  'on-site': { label: 'On-Site' },
  hybrid: { label: 'Hybrid' },
  remote: { label: 'Remote' },
}

export const JOB_SALARY_PERIODS = ['hour', 'day', 'week', 'month', 'year'] as const

export type JobSalaryPeriod = (typeof JOB_SALARY_PERIODS)[number]

// Suffix used when rendering a pay range ("$25/hr", "$65,000/yr"). Kept separate
// from the schema.org unitText mapping in the entity page, which needs HOUR/DAY/
// WEEK/MONTH/YEAR instead.
// `phrase` is the spoken form used on job cards ("$18–$22 an hour").
export const JOB_SALARY_PERIOD_META: Record<
  JobSalaryPeriod,
  { label: string; suffix: string; phrase: string }
> = {
  hour: { label: 'Per Hour', suffix: '/hr', phrase: 'an hour' },
  day: { label: 'Per Day', suffix: '/day', phrase: 'a day' },
  week: { label: 'Per Week', suffix: '/wk', phrase: 'a week' },
  month: { label: 'Per Month', suffix: '/mo', phrase: 'a month' },
  year: { label: 'Per Year', suffix: '/yr', phrase: 'a year' },
}

// The four CTA types a job listing may use — a subset of VALID_CTA_TYPES, and
// the same set as the listing_details_job.cta_type CHECK.
export const JOB_CTA_TYPES = ['apply', 'learn-more', 'visit', 'contact'] as const

export type JobCtaType = (typeof JOB_CTA_TYPES)[number]

// Owner-managed flexible link types (listing_links.link_type). Lives here (a
// plain module) — NOT in the 'use server' action — because client components
// import it; a non-function export from a 'use server' file is replaced by a
// server-action reference on the client (breaking `LINK_TYPES.map`).
export const LINK_TYPES = [
  'website',
  'instagram',
  'facebook',
  'tiktok',
  'youtube',
  'linkedin',
  'twitter',
  'booking',
  'menu',
  'order',
  'other',
] as const

export type LinkType = (typeof LINK_TYPES)[number]
