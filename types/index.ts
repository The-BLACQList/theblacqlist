// ─── Discovery / Listing Types ───────────────────────────────────────────────

import { VALID_ENTITY_TYPES, VALID_LOCATION_TYPES } from '@/lib/constants/listing'
import type { ListingMessaging } from '@/lib/messaging/rules'
import type { PublicPost } from '@/lib/listings/happeningNow'
import type { PublicDeal } from '@/lib/listings/deals'
import type { OrderLink, Stockist } from '@/lib/listings/whereSold'

/**
 * Both unions are DERIVED from the canonical constants rather than retyped, because
 * hand-copied unions here have now drifted from the live DB CHECK twice:
 *
 *   - `entity_type` carried 'job' (which the DB rejected) and omitted 'restaurant' /
 *     'service_provider' (which the DB served) until 2026-08-13. The drift forced an
 *     `as string` cast in the entity-page renderer and silently 400'd legitimate URLs.
 *   - `location_type` was still the ORIGINAL 20260510000000 schema's value set — superseded
 *     by 20260524000001 back in May. Three of its five values ('online', 'virtual-services',
 *     'ships-nationwide') could never match a row, and the four real values the DB serves
 *     ('virtual', 'service_area', 'national', 'traveling') were rejected by the search
 *     validator that pins itself to this union. Found 2026-08-15.
 *
 * Deriving them removes the copy, so the only place a value set can be wrong is
 * lib/constants/listing.ts — which tests/constraint-drift.test.ts pins to the migrations.
 */
export type EntityType = (typeof VALID_ENTITY_TYPES)[number]

export type LocationType = (typeof VALID_LOCATION_TYPES)[number]

export type TrustTier = 'unclaimed' | 'claimed' | 'verified' | 'certified'

export type Tier = 'free' | 'standard' | 'premium'

/** Authoritative ownership label. See lib/constants/listing.ts. */
export type OwnershipLabel = 'black_owned' | 'ally'

/** The published business behind a job, as the job page shows it. */
export interface JobHiring {
  name: string
  url: string
  logoUrl: string | null
  tagline: string | null
  cityName: string | null
}

/** The listing_details_job and hiring-business facts a job card needs. Attached fail-soft. */
export interface JobCardDetails {
  businessName: string | null
  businessLogoUrl: string | null
  employmentType: string | null
  workplaceType: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryPeriod: string | null
  closesAt: string | null
}

/** Everything components/jobs/JobCard.tsx renders. */
export interface JobCardData {
  id: string
  href: string
  title: string
  businessName: string | null
  businessLogoUrl: string | null
  /** "Austin, TX", "Remote", or null when the job has neither. */
  place: string | null
  employmentType: string | null
  workplaceType: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryPeriod: string | null
  closesAt: string | null
}

export interface DiscoveryEntity {
  id: string
  name: string
  slug: string
  entity_type: EntityType
  tagline: string
  description: string
  category: { name: string; slug: string }
  city: { name: string; slug: string; state_abbr: string } | null
  location_type: LocationType
  trust_tier: TrustTier
  tier: Tier
  ownership_label: OwnershipLabel
  /** Main business level (grower / maker / supplier / local). See lib/listings/levels.ts. */
  primary_level?: string
  /** Extra business levels the filter also matches. */
  extra_levels?: string[]
  /** Owner switched on "Open to partnerships" (ticket 134). Attached fail-soft. */
  open_to_partnerships?: boolean
  is_featured: boolean
  is_sponsored: boolean
  logo_path: string | null
  cover_image_path: string | null
  avg_rating: number | null
  review_count: number
  save_count: number
  /** Up to two Identity & Ownership attribute names shown as card chips. */
  identity_chips?: string[]
  /** Event start (ISO) — attached fail-soft for entity_type='event' so cards can show a date. */
  event_starts_at?: string | null
  /** The event's own zone, for that date. */
  event_timezone?: string | null
  /** Job facts for the job card — attached fail-soft for entity_type='job' (ticket 149). */
  job_details?: JobCardDetails | null
  /** Per-user save state — attached fail-soft in queryListings (anon → false). */
  isSaved?: boolean
  /**
   * The sponsored_placements row that put this card here. Present only on cards
   * spliced in by the sponsored path in queryListings, and it is what delivery
   * events are keyed on — the placement, not the listing, because one listing
   * can hold several placements over time and a sponsor buys a placement.
   */
  sponsored_placement_id?: string
  /** 1–3, the slot this placement was served into. Sponsored cards only. */
  sponsored_position?: number
  /** The map pin, when the listing has one. Drives the card distance line (ticket 141). */
  lat?: number | null
  lng?: number | null
}

// ─── CTA Types ────────────────────────────────────────────────────────────────

export type CTAType =
  | 'book'
  | 'order'
  | 'call'
  | 'message'
  | 'email'
  | 'visit'
  | 'get-quote'
  | 'shop'
  | 'subscribe'
  | 'contact'
  | 'commission'
  | 'inquire'
  | 'get-tickets'
  | 'rsvp'
  | 'register'
  | 'learn-more'
  | 'apply'
  | 'buy-now'

export const CTA_LABELS: Record<CTAType, string> = {
  book: 'Book Now',
  order: 'Order Now',
  call: 'Call Now',
  message: 'Message Us',
  email: 'Email Us',
  visit: 'Visit Us',
  'get-quote': 'Get a Quote',
  shop: 'Shop Now',
  subscribe: 'Subscribe',
  contact: 'Contact Us',
  commission: 'Commission Work',
  inquire: 'Inquire',
  'get-tickets': 'Get Tickets',
  rsvp: 'RSVP',
  register: 'Register',
  'learn-more': 'Learn More',
  apply: 'Apply Now',
  'buy-now': 'Buy Now',
}

export function getCtaLabel(ctaType: CTAType, override: string | null): string {
  return override?.trim() || CTA_LABELS[ctaType] || 'Learn More'
}

// ─── Entity Page Types ────────────────────────────────────────────────────────

export interface DayHours {
  open: string // "HH:MM" 24-hour
  close: string // "HH:MM" 24-hour
  closed: boolean
}

export interface WeeklyHours {
  monday: DayHours
  tuesday: DayHours
  wednesday: DayHours
  thursday: DayHours
  friday: DayHours
  saturday: DayHours
  sunday: DayHours
}

export interface ServiceItem {
  id: string
  name: string
  description: string
  price: string | null
  group: string | null
}

export interface SocialLinks {
  instagram: string | null
  facebook: string | null
  linkedin: string | null
  tiktok: string | null
  youtube: string | null
  twitter: string | null
}

export interface EntityVideo {
  id: string
  /** A YouTube or Vimeo link. Null for an uploaded file. */
  embed_url: string | null
  /** Public URL of an uploaded file. Null for a link. */
  file_url: string | null
}

/** Price band shown on the facts line; the DB column takes the same four values. */
export type PriceRange = '$' | '$$' | '$$$' | '$$$$'

export interface BusinessDetails {
  description: string
  hours: WeeklyHours | null
  address: string | null
  address_line2: string | null
  city_name: string | null
  state_abbr: string | null
  zip: string | null
  phone: string | null
  email: string | null
  website_url: string | null
  social: SocialLinks
  cta_type: CTAType
  cta_url: string | null
  cta_label_override: string | null
  ships_nationwide: boolean
  /**
   * The facts line (ticket 189): year founded, price band, reservations, from
   * listing_details_business. Null means left blank; optional so older
   * fixtures still type.
   */
  founded_year?: number | null
  price_range?: PriceRange | null
  accepts_reservations?: boolean | null
  /**
   * The page's videos in the owner's order (ticket 105): a YouTube/Vimeo link
   * or the public URL of an uploaded file (ticket 130). After a downgrade only
   * the ones the plan shows are here.
   */
  videos: EntityVideo[]
  /** The map pin, when the listing has one. Used for "distance from you". */
  lat: number | null
  lng: number | null
  services: ServiceItem[]
}

export interface GalleryImage {
  id: string
  src: string
  alt: string
  /** Album chip in the gallery (ticket 193). Undefined or null → unfiled. */
  album?: string | null
  /** The owner kept an AI-made image as a flyer or ad (ticket 300). Shown as "AI-Made". */
  aiMade?: boolean
}

export interface ReviewCriterionScore {
  name: string
  rating: number
}

export interface ReviewItemUpdate {
  id: string
  body: string
  created_at: string
  owner_response: string | null
  owner_responded_at: string | null
}

export interface ReviewItem {
  id: string
  rating: number
  title: string | null
  body: string | null
  /** Ticket 479: when the member wrote it. The page shows this date. */
  created_at: string | null
  published_at: string | null
  is_verified_purchase: boolean
  reviewer_display_name?: string | null
  owner_response: string | null
  owner_responded_at: string | null
  /** Ticket 478: what the member added later, once it is live. */
  update?: ReviewItemUpdate | null
  criteria: ReviewCriterionScore[]
  photos: GalleryImage[]
}

export interface ReviewCriterion {
  id: string
  name: string
}

export interface ReviewCriterionAverage {
  name: string
  average: number
  count: number
}

export interface EntityAttributeValue {
  name: string
  slug: string
  icon: string | null
}

export interface EntityAttributeGroup {
  group: string
  values: EntityAttributeValue[]
}

export interface EntityLink {
  id: string
  type: string
  url: string
  label: string | null
}

export interface EntityFaq {
  id: string
  question: string
  answer: string
}

export interface OrganizerEvent {
  id: string
  name: string
  url: string
  starts_at: string
  /** Eastern when not set (lib/events/eventZone.ts). */
  timezone?: string | null
  is_online: boolean
  venue_name: string | null
  city_name: string | null
}

export interface EventDetails {
  description: string
  starts_at: string
  ends_at: string | null
  timezone: string | null
  is_online: boolean
  venue_name: string | null
  venue_address: string | null
  city_name: string | null
  state_abbr: string | null
  ticket_url: string | null
  price_text: string | null
  cta_type: string
  cta_url: string | null
  /** Ticket 453: Sold Out shows in place of the ticket button. */
  tickets_sold_out: boolean
  ticket_notes: string | null
  organizer: { name: string; url: string } | null
}

export interface JobDetails {
  description: string
  employment_type: string
  workplace_type: string
  salary_min: number | null
  salary_max: number | null
  /** Required by a DB CHECK whenever either salary bound is set. */
  salary_period: string | null
  salary_currency: string
  apply_url: string | null
  apply_email: string | null
  posted_at: string
  closes_at: string | null
  cta_type: string
  cta_url: string | null
  /** The company doing the hiring, when the owner linked one of their listings. */
  hiring: JobHiring | null
}

// ─── Page sections that a loader may or may not provide (ticket 184) ────────────
//
// Every field below is optional on EntityPageData. `undefined` means "this loader
// does not provide it yet", and the section stays hidden — so adding a type here
// changes nothing on a live page until its loader fills it. The example pages
// (lib/example/fixtures) fill all of them; the live loader gains them one ticket
// at a time (185 logo, 186 shop, 107 team, 109 booking, 110 locations).
// Deals (ticket 108) are main's `deals` above (part G, #328); 184 dropped its
// own coupons type.

/** An image whose `src` is already a renderable URL — storage, remote or a repo asset. */
export interface ResolvedImage {
  src: string
  alt: string
  /** Set when next/image must not optimize it (a host outside remotePatterns). */
  unoptimized?: boolean
}

/** One person on the Team section (ticket 107). `photo` null → initials avatar. */
export interface TeamMember {
  id: string
  name: string
  role: string | null
  bio: string | null
  photo: ResolvedImage | null
  /** The owner's card: first, larger, labelled "Owner" (ticket 107 `is_founder`). */
  isFounder?: boolean
}

/** Owner settings for the booking-request form (ticket 109). */
export interface BookingConfig {
  prompt: string | null
  askDate: boolean
  askPartySize: boolean
}

/** Another location of the same business (ticket 110). `href` is its page. */
export interface LocationLink {
  id: string
  label: string
  cityName: string
  addressLine: string | null
  href: string
  /** Its pin on the Visit map (ticket 190); absent or null when it has no address. */
  lat?: number | null
  lng?: number | null
}

/** One marketplace item shown on the profile Shop section (ticket 186). */
export interface EntityShopItem {
  id: string
  kind: 'product' | 'service'
  name: string
  priceLabel: string | null
  image: ResolvedImage | null
  href: string
}

export interface EntityShop {
  items: EntityShopItem[]
  /** Total active items, so "Shop all (14)" can exceed what is shown. */
  total: number
  shopAllHref: string
}

/** Open roles for the Now-hiring block. Shape matches NowHiringView's props. */
export interface EntityHiring {
  roles: DiscoveryEntity[]
  total: number
}

/** A licence, certification, award or press mention the business brings with it (ticket 192). */
export interface CredentialItem {
  id: string
  kind: 'license' | 'certification' | 'award' | 'press'
  title: string
  issuer: string | null
  year: number | null
  href: string | null
}

/** A downloadable PDF — menu, rate card, commission guide (ticket 194). */
export interface DocumentItem {
  id: string
  label: string
  href: string
  /** "2.1 MB"; null when unknown. */
  sizeLabel: string | null
}

/** "Why choose us" bullets or "How it works" steps (ticket 195). */
export interface HighlightItem {
  id: string
  kind: 'highlight' | 'step'
  /** A name from the icon allow-list in EntityHighlightsSection; null → numbered. */
  icon: string | null
  title: string
  text: string | null
}

/** One day's special hours (ticket 196). Open and close are "HH:MM"; null when closed. */
export interface HoursOverride {
  /** YYYY-MM-DD in the listing's local calendar. */
  date: string
  closed: boolean
  open: string | null
  close: string | null
  /** "Thanksgiving", "Open late for the market"; null → no reason given. */
  label: string | null
}

export interface EntityPageData {
  id: string
  entity_type: EntityType
  name: string
  slug: string
  tagline: string
  /** Owner-set search text (ticket 126). The page metadata prefers these when set. */
  meta_title?: string | null
  meta_description?: string | null
  /** True keeps the page out of search engines and the sitemap. */
  noindex?: boolean
  category: { name: string; slug: string }
  city: { name: string; slug: string; state_abbr: string } | null
  location_type: LocationType
  trust_tier: TrustTier
  tier: Tier
  ownership_label: OwnershipLabel
  /** Main business level. Local goes unsaid on the hero. */
  primary_level?: string
  /** Extra levels, shown as "Also: Supplier". */
  extra_levels?: string[]
  /** Owner switched on "Open to partnerships" (ticket 134). Attached fail-soft. */
  open_to_partnerships?: boolean
  /**
   * In-app messaging for THIS viewer (decision 2026-11-13). Set by the listing
   * page, never by the shared loader, because it depends on who is looking.
   * undefined: flag off, unclaimed, or the read failed — the message CTA keeps
   * its mailto: behavior. See lib/messaging/loaders.ts loadListingMessaging.
   */
  messaging?: ListingMessaging
  is_featured: boolean
  /**
   * The bucket the listing won Featured in, from its latest featured_awards
   * row ('restaurant', 'professional', ...). Null when it isn't featured, or
   * when the flag came from seed data rather than a weekly award.
   */
  featured_bucket?: string | null
  is_sponsored: boolean
  logo_path: string | null
  cover_image_path: string | null
  avg_rating: number | null
  review_count: number
  save_count: number
  owner_user_id: string | null
  details: BusinessDetails
  event: EventDetails | null
  job: JobDetails | null
  organizerEvents: OrganizerEvent[]
  attributes: EntityAttributeGroup[]
  links: EntityLink[]
  faqs: EntityFaq[]
  /**
   * Extra buttons beyond the main one (part B), already capped to the page's
   * plan and resolved to real links. Optional so older fixtures still type.
   */
  buttons?: { id: string; href: string; label: string }[]
  /**
   * Live Happening now posts the plan allows, soonest ending first (part F).
   * Optional so older fixtures still type.
   */
  happeningNow?: PublicPost[]
  /**
   * Live deals on a Premium page, soonest ending first (part G). Optional so
   * older fixtures still type.
   */
  deals?: PublicDeal[]
  /** "Order on" delivery-app links (part D). Optional so older fixtures still type. */
  orderLinks?: OrderLink[]
  /** "Find us at" stores, in the owner's order (part D). Optional, as above. */
  findUsAt?: Stockist[]
  /** The owner's "Area you serve" line (part D). Optional, as above. */
  service_area_description?: string | null
  related: DiscoveryEntity[]
  images: GalleryImage[]
  reviews: ReviewItem[]
  reviewCriteria: ReviewCriterion[]
  reviewCriteriaAverages: ReviewCriterionAverage[]
  // ── Optional sections (ticket 184). See the block above EntityPageData. ──
  /** Logo beside the name in the hero. Only claimed listings get one (ticket 185). */
  logo?: ResolvedImage | null
  team?: TeamMember[]
  booking?: BookingConfig | null
  /** OTHER locations of this business, not the page itself. */
  locations?: LocationLink[]
  shop?: EntityShop | null
  hiring?: EntityHiring | null
  // ── Optional sections, PR 1B (ticket 184). Loaders fill them in tickets 192–196.
  //    Posts are `happeningNow` above (main, part F); 1B dropped its own updates feed. ──
  credentials?: CredentialItem[]
  documents?: DocumentItem[]
  highlights?: HighlightItem[]
  hoursOverrides?: HoursOverride[]
}
