// Analytics event names — the canonical set for this codebase.
// Extend here first; never hard-code strings in components or route handlers.

export const ANALYTICS_EVENTS = {
  // ── Discovery ────────────────────────────────────────────────────────────
  PAGE_VIEW: 'page_view',
  // Ticket 373: any page, from the browser, with the tab's anonymous visit id.
  // No entity, no user_id (the route drops it), properties { path } only, cut
  // by visitPath. page_view stays the listing count owners see.
  PAGE_VISIT: 'page_visit',
  SEARCH_PERFORMED: 'search_performed',
  FILTER_APPLIED: 'filter_applied',
  COLLECTION_VIEWED: 'collection_viewed',
  GUIDE_VIEWED: 'guide_viewed',

  // ── Engagement ────────────────────────────────────────────────────────────
  CTA_CLICK: 'cta_click',
  HERO_CTA_CLICK: 'hero_cta_click',
  ACTION_BAR_CTA_CLICK: 'action_bar_cta_click',
  SAVE_TOGGLED: 'save_toggled',
  SHARE_INITIATED: 'share_initiated',
  // The share sheet opened. Separate from share_initiated so opening and
  // closing the sheet never counts as a share in the rollups.
  SHARE_SHEET_OPENED: 'share_sheet_opened',
  // A visitor copied a deal's code on a business page (part G). entity_type
  // 'listing', entity_id = the listing id, properties { deal_id }.
  DEAL_CODE_COPIED: 'deal_code_copied',

  // ── Messaging (2026-11-13) ─────────────────────────────────────────────────
  // Server-side only. Properties never carry message text.
  MESSAGE_CONVERSATION_STARTED: 'message_conversation_started',
  MESSAGE_SENT: 'message_sent',

  // ── Marketplace ───────────────────────────────────────────────────────────
  MARKETPLACE_PRODUCT_VIEWED: 'marketplace_product_viewed',
  MARKETPLACE_CTA_CLICK: 'marketplace_cta_click',

  // ── Sponsored delivery ────────────────────────────────────────────────────
  // entity_type is 'sponsored_placement' and entity_id is the PLACEMENT id
  // (not the listing id) — a sponsor buys a placement, and the same listing can
  // hold several over time. See the reporting note below before reading these
  // numbers back to anyone who paid for them.
  SPONSORED_IMPRESSION: 'sponsored_impression',
  SPONSORED_CLICK: 'sponsored_click',

  // ── Conversion ────────────────────────────────────────────────────────────
  REVIEW_SUBMITTED: 'review_submitted',
  CLAIM_STARTED: 'claim_started',
  CLAIM_SUBMITTED: 'claim_submitted',
  LISTING_SUBMITTED: 'listing_submitted',
  RECEIPT_SUBMITTED: 'receipt_submitted',

  // ── Site tour (ticket 280) ────────────────────────────────────────────────
  // No entity. Properties: { path: 'shopper' | 'owner', step, start, cta }, all
  // from fixed lists. Never what anyone typed.
  SITE_TOUR_SHOWN: 'site_tour_shown',
  SITE_TOUR_PATH_CHOSEN: 'site_tour_path_chosen',
  SITE_TOUR_STEP_VIEWED: 'site_tour_step_viewed',
  SITE_TOUR_ENDED: 'site_tour_ended',
  SITE_TOUR_COMPLETED: 'site_tour_completed',
  SITE_TOUR_CTA: 'site_tour_cta',
  SITE_TOUR_RESTARTED: 'site_tour_restarted',

  // ── Website import (ticket 390) ───────────────────────────────────────────
  // From the browser through lib/analytics/siteImport.ts. Properties
  // { surface: 'step0' | 'edit' | 'finish' }; entity is the listing on the
  // edit and finish pages, none on step 0. Never the address typed.
  SITE_IMPORT_SHOWN: 'site_import_shown',
  SITE_IMPORT_STARTED: 'site_import_started',
  SITE_IMPORT_SKIPPED: 'site_import_skipped',
  // Ticket 398: what the owner brought in from one review, as counts
  // ({ surface, fields, services, faqs, photos, logo, button, before, after };
  // before and after are the strength meter, 0 to 100). Never text.
  SITE_IMPORT_SAVED: 'site_import_saved',
} as const

/**
 * Event names written straight to `analytics_events` by trusted server actions,
 * which bypass the HTTP route and therefore bypass VALID_EVENT_NAMES entirely.
 * They are declared here so this file describes what is actually in the table,
 * but deliberately kept OUT of VALID_EVENT_NAMES — the public endpoint should
 * not let a browser forge a draft-created or product-created event.
 *
 * Emitters: createListing.ts:314, createProduct.ts:164, createService.ts:144,
 * and signUp.ts for sign_up_completed (properties.source is 'flyer' when the
 * account came in through /join, else 'invite' while the coming-soon gate is up
 * and 'public' after it; plus utm_source, utm_medium, utm_campaign, utm_content and
 * referrer (a host name) when the visitor arrived with them, tickets 234 and 485; no user_id, no
 * email).
 */
export const SERVER_ONLY_EVENTS = {
  LISTING_DRAFT_CREATED: 'listing_draft_created',
  PRODUCT_CREATED: 'product_created',
  SERVICE_CREATED: 'service_created',
  SIGN_UP_COMPLETED: 'sign_up_completed',
  // Happening now posts (part F). entity_type 'listing', entity_id = the
  // listing id, properties { post_id, surface: 'page' | 'strip' }.
  POST_VIEW: 'post_view',
  POST_CLICK: 'post_click',
  // The answer strip on /search answered (ticket 255). No entity, properties
  // { mode: 'ai' | 'basic', reason, exact_bucket: '0' | '1-2' | '3+' }. Never
  // the words searched, never an IP.
  SEARCH_ANSWER_SERVED: 'search_answer_served',
  // Habit measures (ticket 369, habit plan B6). Server-side so a browser can't
  // add to Weekly Meaningfully Active Users. Never list text.
  //   saved_list_used: entity_type 'shopping_list', entity_id = the list,
  //     properties { action: 'shop' | 'cart' } (Shop This List Again, Add
  //     List to Cart).
  //   shop_my_list_used: a Cue Shop My List run started. No entity.
  //   email_link_opened: a habit email link was followed, through
  //     GET /api/email/go. properties { kind }: a notify send kind. Mail
  //     scanners can follow links too, so this is a rough count.
  SAVED_LIST_USED: 'saved_list_used',
  SHOP_MY_LIST_USED: 'shop_my_list_used',
  EMAIL_LINK_OPENED: 'email_link_opened',
  // Website import outcomes (ticket 390), written by the read actions so a
  // browser can't add to them. Properties { surface, reason? }: reason is the
  // ReadFailure code (lib/import/siteImportCore.ts) or 'error' for a throw.
  // Never the address or its host.
  SITE_IMPORT_SUCCEEDED: 'site_import_succeeded',
  SITE_IMPORT_FAILED: 'site_import_failed',
} as const

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS]
export type ServerOnlyEventName = (typeof SERVER_ONLY_EVENTS)[keyof typeof SERVER_ONLY_EVENTS]

// Used by the route handler to validate incoming event_name values.
// Intentionally excludes SERVER_ONLY_EVENTS — see the note above.
export const VALID_EVENT_NAMES: ReadonlySet<string> = new Set<string>(
  Object.values(ANALYTICS_EVENTS)
)

/**
 * Emission status as of 2026-08-17. Kept honest because the owner-facing
 * dashboard is a paid feature — a declared-but-unemitted name renders as a
 * confident zero, which is worse than an absent metric.
 *
 *   Emitted: page_view, cta_click, save_toggled,
 *            share_initiated, claim_submitted, listing_submitted,
 *            hero_cta_click, action_bar_cta_click
 *            + the three SERVER_ONLY_EVENTS above.
 *   claim_submitted and listing_submitted were never saved before ticket 281
 *            (a lazy `void` insert), so a count that starts before it shipped
 *            is short. claims and moderation_queue hold the earlier history.
 *   post_view and post_click (part F, 2026-11-13, behind happeningNow):
 *            post_view when a live post is on a business page (the one the
 *            banner shows) or in the city/category strip; post_click from
 *            GET /api/happening-now/[postId]. Both server-side, so a visitor
 *            can't inflate them through /api/analytics.
 *   deal_code_copied (part G, 2026-11-13, behind coupons): sent by the
 *            "Copy code" button on a deal (components/entity-page/
 *            DealCodeButton.tsx) through /api/analytics/event. Browser-sent,
 *            so it is a rough count, the same as cta_click.
 *
 *   cta_click IS NOT ONE EVENT WITH ONE SHAPE. Two emitters write it, and they
 *   disagree about what entity_id means:
 *     · Marketplace (components/marketplace/CTAButton.tsx →
 *       /api/marketplace/cta-click) — entity_type 'product' | 'service',
 *       entity_id = the product/service id, listing in properties.listing_id.
 *       All four current call sites are marketplace surfaces.
 *     · Listing pages — entity_type 'listing', entity_id = the listing id,
 *       properties { kind: 'website' | 'call' | 'directions', source }.
 *       Emitted since 2026-10-05 by the At a Glance contact links through
 *       lib/analytics/contactTap.ts. Rows before that date are all
 *       marketplace-scoped.
 *   Any per-listing count must therefore query BOTH entity_id and
 *   properties->>listing_id, filtered by entity_type so neither is double
 *   counted. app/dashboard/pages/[entityId]/analytics/page.tsx does this; it
 *   read a permanent zero until 2026-08-17 because it only did the first half.
 *
 *   share_initiated is emitted by components/entity-page/ShareButton.tsx, which
 *   until 2026-08-11 was defined but mounted nowhere — all three share
 *   affordances (hero + both quick-action bars) were placeholder buttons with
 *   no onClick. Wiring them is what made this line true.
 *
 *   hero_cta_click and action_bar_cta_click are emitted since 2026-10-05 by
 *   the listing hero button and the quick-action bar (phone, directions, CTA),
 *   same shape as a listing cta_click. Only website, call and directions taps
 *   are sent; email and #visit are not. They feed the weekly Featured score
 *   (award_weekly_featured), so changing their shape changes who wins.
 *
 *   marketplace_product_viewed (ticket 241, 2026-11-21): sent from the server
 *            by the marketplace product and service pages, one per open.
 *            entity_type 'product' | 'service', entity_id = the item id,
 *            properties { listing_id }. The owner's Storefront numbers
 *            (owner_listing_insights) attribute it by joining the item's
 *            listing_id, never by this property. The marketplace cta_click
 *            below was a lazy `void` insert that never ran until the same
 *            ticket; storefront clicks before 2026-11-21 were never recorded.
 *
 *   site_tour_* (ticket 280, 2026-11-24, behind siteTour): sent by the browser
 *            from components/site-tour. Rough counts, read as daily totals by
 *            /api/admin/analytics/site-tour/export.
 *
 *   site_import_* (ticket 390, 2026-12-17): shown, started and skipped from
 *            the browser (rough counts); succeeded and failed from the read
 *            actions. Started minus succeeded minus failed is reads that never
 *            came back (a dropped connection).
 *
 *   Declared, nothing emits them yet: filter_applied, collection_viewed,
 *            guide_viewed, search_performed, marketplace_cta_click,
 *            review_submitted, claim_started, receipt_submitted.
 *
 *   search_performed was written by lib/services/search.ts for every search,
 *   full query text, kept with no end date, and read by nothing. Ticket 142
 *   (2026-10-20) removed that write: searches are now logged only when they
 *   come back empty, anonymously, in search_events with a 90-day purge
 *   (lib/search/zeroResultLog.ts). Do not start emitting this name again
 *   without its own privacy review.
 *
 *   MARKETPLACE_CTA_CLICK IS A TRAP. The marketplace does emit CTA clicks — it
 *   just emits them as plain `cta_click` (above), not under this name. Nothing
 *   writes 'marketplace_cta_click', so including it in a query adds an
 *   always-empty branch that makes the real gap look handled. Either wire an
 *   emitter or delete the constant; do not query it.
 *
 *   Added 2026-08-15 and emitted from the same commit: sponsored_impression,
 *   sponsored_click (components/entities/SponsoredTracking.tsx).
 *
 * Wire an emitter before surfacing any of the second group in a UI.
 */

/**
 * WHAT THE SPONSORED NUMBERS MEAN — read before quoting them to a sponsor.
 *
 * 1. Both are CLIENT-REPORTED, same trust level as page_view and cta_click.
 *    They travel through /api/analytics/event, which any browser can POST to.
 *    They are rate-limited (30/IP/min) but not authenticated, so treat them as
 *    delivery telemetry, not as a billing meter.
 *
 * 2. Impression = "the card was rendered in the results", counted once per card
 *    mount. It is NOT viewport-verified — a card below the fold still counts.
 *
 * 3. Client-side is the only correct place to count these. The sponsored splice
 *    lives in lib/listings/query.ts, which runs inside an ISR page
 *    (app/[citySlug]/[entityType]/page.tsx, revalidate = 86400). A server-side
 *    count there would record one impression per REVALIDATION rather than per
 *    view, under-reporting by orders of magnitude, and `after()` is not even
 *    available during generateStaticParams prerender.
 */

// ── Properties ───────────────────────────────────────────────────────────────
// Allowed metadata per event. All shapes are optional at the transport layer;
// these types document intent for callers.
// PRIVACY RULE: no email, name, phone, full URL, or personally identifying data.

export interface SearchPerformedProperties {
  query?: string // raw query text (no PII expected; reviewed periodically)
  result_count?: number
  city_id?: string
  category_id?: string
}

export interface FilterAppliedProperties {
  filter_type: string // 'city' | 'category' | 'trust_tier' | 'location_type'
  filter_value?: string
}

export interface PageViewProperties {
  entity_type?: string
  referrer_type?: string // 'search' | 'collection' | 'direct' | 'share'
}

export interface CtaClickProperties {
  cta_type?: string
  listing_id?: string
  destination_domain?: string // domain only, never the full URL
}

export interface SaveToggledProperties {
  // Must stay 'save' | 'unsave' — the nightly rollup filters on
  // (properties->>'action') = 'save' (20260515000000_analytics_aggregation.sql).
  // These were 'saved'/'unsaved' until 2026-08-11, which meant any correct
  // emitter would still have rolled up zero saves.
  action?: 'save' | 'unsave'
  source?: string // 'entity_page' | 'search_result' | 'collection'
}

export interface ShareInitiatedProperties {
  // Where it went: a SharePlatform from lib/share/links.ts ('instagram_story',
  // 'facebook', 'copy_link', 'native_share', 'download', ...). One event per pick.
  method?: string
  source?: string // 'entity_page' | 'support_post' | 'owner_dashboard' (ticket 359)
}

export interface ReviewSubmittedProperties {
  rating?: number // 1–5 only; no review text, no author name
}

export interface ListingSubmittedProperties {
  entity_type?: string
  category_id?: string
  city_id?: string
}

export interface ReceiptSubmittedProperties {
  listing_id?: string
  // amount intentionally excluded to avoid exposing spend data in event stream
}

export interface MarketplaceProductViewedProperties {
  listing_id?: string
}

export interface MarketplaceCtaClickProperties {
  cta_type?: string // 'shop-now' | 'book-now' | 'visit-website'
  listing_id?: string
}

export interface SponsoredDeliveryProperties {
  listing_id?: string
  position?: number // 1–3, the slot the placement was served into
  surface?: string // 'discover' | 'city_category' | 'search'
}

export interface GuidViewedProperties {
  guide_slug?: string
}

export interface CollectionViewedProperties {
  collection_slug?: string
}

// Convenience union for callers that accept any allowed properties object.
export type AnyEventProperties =
  | SearchPerformedProperties
  | FilterAppliedProperties
  | PageViewProperties
  | CtaClickProperties
  | SaveToggledProperties
  | ShareInitiatedProperties
  | ReviewSubmittedProperties
  | ListingSubmittedProperties
  | ReceiptSubmittedProperties
  | MarketplaceProductViewedProperties
  | MarketplaceCtaClickProperties
  | SponsoredDeliveryProperties
  | GuidViewedProperties
  | CollectionViewedProperties
  | Record<string, string | number | boolean | null | undefined>
