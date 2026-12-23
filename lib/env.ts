// Single source of truth for "which environment am I running in?"
//
// Vercel sets VERCEL_ENV (server) and NEXT_PUBLIC_VERCEL_ENV (client, via
// system env var exposure) to 'production' | 'preview' | 'development'.
// NODE_ENV is NOT a deployment discriminator — Vercel sets NODE_ENV=production
// on Preview builds too, which is why previews used to report into Sentry as
// "production". Local dev (and any non-Vercel host) falls back via NODE_ENV.
export type AppEnv = 'production' | 'preview' | 'development'

export const APP_ENV: AppEnv = (process.env.VERCEL_ENV ??
  process.env.NEXT_PUBLIC_VERCEL_ENV ??
  (process.env.NODE_ENV === 'production' ? 'production' : 'development')) as AppEnv

export const IS_PRODUCTION = APP_ENV === 'production'
export const IS_PREVIEW = APP_ENV === 'preview'

// Salt for the pseudonymized client IP written by the coming-soon rate limiter
// (lib/actions/subscribers/subscribeLaunch.ts). A bare sha256 of an IP is
// trivially reversible — the whole IPv4 space is 4 billion hashes — so the salt
// is what makes the stored digest actually non-identifying.
//
// If it is unset the limiter still enforces its limit, using an unsalted hash.
// Degrading pseudonymization strength is acceptable; silently dropping the
// protection is not.
export const SUBSCRIBE_RATE_LIMIT_SALT = process.env.SUBSCRIBE_RATE_LIMIT_SALT ?? ''

// Self-serve tester admission (app/join/route.ts). A second, independently
// revocable secret next to COMING_SOON_BYPASS_TOKEN: the bypass token is what the
// invite email carries and what the cookie stores, this one is what a printed
// flyer / QR code carries. Keeping them separate means the flyer can be pulled
// (delete the var in Vercel) without invalidating anyone who was invited by
// email, and vice versa. Empty string means the flyer path is closed.
//
// Server-only, never logged, never compared with `===` (see the route).
export const TESTER_FLYER_CODE = process.env.TESTER_FLYER_CODE ?? ''

// =============================================================================
// Feature flags — checkpoint X.1
// =============================================================================
// Until now the only rollout gate this codebase had was Stripe tier entitlement
// (lib/stripe/features.ts, `GatedFeature` + `canAccess`). That answers "has this
// business paid for it?" — a *billing* question. It cannot answer "is this
// surface switched on yet?", so anything half-finished had to ship behind a
// launch rather than behind a switch. These flags are the rollout half. Keep the
// two apart: a flag decides whether a surface exists at all, entitlement decides
// who may use it once it does.
//
// SERVER-ONLY, deliberately. None of these are NEXT_PUBLIC_, so Next.js does not
// inline them into the client bundle — a NEXT_PUBLIC_ flag would be frozen into
// the JS at build time and could only ever change by rebuilding. To gate client
// UI, read the flag in a Server Component and pass the boolean down as a prop.
//
// ⚠ Flipping one of these still requires REDEPLOYING THE SAME COMMIT. Vercel
// binds environment variables to a deployment, so an existing deployment keeps
// the values it was created with. There is no code change, no PR and no merge —
// but this is not a live runtime toggle. A genuine no-redeploy flip needs
// @vercel/global-config (formerly Edge Config) or a DB-backed flag table, both
// of which are out of scope for v1. Percentage rollout is also explicitly not
// in v1.
//
// ⚠ A flag read during static prerendering is baked into the HTML at BUILD time,
// which means the redeploy above is not enough to change it. Any route that
// gates on a flag must opt out of static generation — `export const dynamic =
// 'force-dynamic'` — or read the flag somewhere already dynamic (a route
// handler, a server action, or a request-scoped Server Component).
export type FeatureFlag =
  | 'accountForYou'
  | 'accountHome'
  | 'accountRefresh'
  | 'aiAssistant'
  | 'aiBeta'
  | 'aiGuide'
  | 'aiOnboarding'
  | 'bookingRequests'
  | 'cart'
  | 'collectiveOpen'
  | 'coupons'
  | 'earnedFeatured'
  | 'editSectionTiles'
  | 'fillFromSite'
  | 'habits'
  | 'happeningNow'
  | 'importFullFill'
  | 'jobsOpen'
  | 'listingChapters'
  | 'marketplaceOpen'
  | 'messaging'
  | 'ocrExtraction'
  | 'orderWhereSold'
  | 'ownerCue'
  | 'ownerReceiptReview'
  | 'paidPostings'
  | 'postingSubmissions'
  | 'receiptRead'
  | 'planAi'
  | 'semanticSearch'
  | 'sellerSetup'
  | 'discoverRefresh'
  | 'discoverForYou'
  | 'siteImport'
  | 'siteTour'
  | 'testerTour'

// The map is the registry. Adding a flag means adding it here and to the union
// above, which is what makes `isFeatureEnabled` typo-proof at the call site.
const FEATURE_FLAG_ENV_VARS: Record<FeatureFlag, string> = {
  // Gates the site assistant (ticket 147): the gold Ask button on public pages,
  // and the home guide's answers when it is on. Off, there is no button and the
  // home guide works as in ticket 146. Closed by default on EVERY deployment
  // (see CLOSED_BY_DEFAULT), because it sends visitor words to a model.
  aiAssistant: 'FEATURE_AI_ASSISTANT',
  aiBeta: 'FEATURE_AI_BETA',
  // Gates booking requests (ticket 109): the Send Request form on Premium
  // pages, the submit action, the owner's Bookings inbox and its emails. Off,
  // the form shows its inert note, the action refuses, and the owner page says
  // bookings aren't open yet. Closed by default on EVERY deployment (see
  // CLOSED_BY_DEFAULT), because it emails real owners and visitors from words a
  // stranger typed (GATE-COMMS).
  bookingRequests: 'FEATURE_BOOKING_REQUESTS',
  // Gates the visitor guide on the home page hero (ticket 146): "Tell me what
  // you need" turns a visitor's words into our own filters and shows real
  // listings. Off, the hero is exactly what it was before and the server action
  // sends every ask to plain search. Closed by default on EVERY deployment (see
  // CLOSED_BY_DEFAULT), because it sends visitor words to a model.
  aiGuide: 'FEATURE_AI_GUIDE',
  // Gates the drafts on /add-business (ticket 128): after "Save my draft", one
  // generation suggests a category, tagline, about, search title and search
  // description. Off, the flow is exactly what it was before: no call, no audit
  // row, no cards. Closed by default on EVERY deployment (see CLOSED_BY_DEFAULT),
  // because a Preview with a key set would otherwise send real owner words to
  // the provider before the privacy notice takes effect (Mon 2026-11-02).
  aiOnboarding: 'FEATURE_AI_ONBOARDING',
  // Opening-soon covers (ticket 122). While one is off, proxy.ts shows
  // /soon/<feature> in place of the feature's pages and its public data APIs
  // answer 403. The full list of covered paths is lib/features/opening-soon.ts.
  // Off EVERYWHERE by default, Previews included (see CLOSED_BY_DEFAULT below),
  // so the cover is what every deployment shows; set =true and redeploy to open
  // one.
  collectiveOpen: 'FEATURE_COLLECTIVE_OPEN',
  // The Shop cart and checkout (tickets 221 to 229, founder 2026-11-13). Off,
  // the Shop sells nothing: lib/marketplace/purchasable.ts returns no products
  // to public pages even when FEATURE_MARKETPLACE_OPEN shows the Shop. Closed
  // everywhere by default; the staging/shop Preview sets it =true. No real
  // money until the CPA and attorney sign off (ticket 229 is the gate).
  cart: 'FEATURE_CART',
  // Gates coupons and deals (owner-experience round 2, part G): the Deals card
  // on the edit page's Services tab, the deal actions, the Deals section on
  // business pages and the "Has deals" filter on Discover. Off, none of it
  // shows and the actions refuse. The default (on in preview, off in
  // production) lets it be reviewed on Previews; production also needs the
  // 20261117000000 migration (GATE-DATA) first.
  coupons: 'FEATURE_COUPONS',
  // The new My Account home for members (tickets 379 on, account-home plan
  // 2026-12-16): Recommended from interests and home city, Pick Up Where You
  // Left Off, This Week Near You, Since You Last Came and the new order.
  // Off, My Account is as before. It sends no email and calls no model, so it
  // takes the default: on in Preview for the founder's look, off in
  // Production until the founder says yes.
  accountHome: 'FEATURE_ACCOUNT_HOME',
  // My Account round 2 for members (tickets 385 on, account-for-you plan
  // 2026-12-16, Direction B): Picked for You This Week in large cards, Tune
  // Your Picks, Your Places Updated and the new order. Off, My Account is the
  // accountHome page. Its own switch because accountHome is already on in
  // Production. No email, no model: the default (on in Preview, off in
  // Production until the founder says yes).
  accountForYou: 'FEATURE_ACCOUNT_FOR_YOU',
  // My Account round 3 (tickets 408 on, account-refresh plan 2026-12-19): C's
  // content for members, Blend 1 for owners and sellers, habits G0 G1 O1 O2.
  // Off, members keep the For You page and owners keep today's page. Its own
  // switch because accountForYou is already on in Production. No email, no
  // model: the default (on in Preview, off in Production until the founder
  // says yes).
  accountRefresh: 'FEATURE_ACCOUNT_REFRESH',
  // Discover and Map Refresh (tickets 434–440, discover-map-refresh plan
  // 2026-12-22): the compact Discover row, the Blend 1 cards and the quieter
  // map. Server pages read it and pass `refresh` down; the map root carries
  // data-discover="new" for its CSS-only rules. Off, every page renders
  // today's HTML. No email, no model: the default (on in Preview, off in
  // Production until the founder says yes).
  discoverRefresh: 'FEATURE_DISCOVER_REFRESH',
  // Personalized Discover (tickets 441 on, discover-personalized plan
  // 2026-12-22): the place line, the city sheet and the rows above All
  // Businesses. Read it through discoverForYouOn() (lib/discover/flag.ts): it
  // does nothing unless discoverRefresh is on too. It also shows the Privacy
  // and Cookie Policy lines about the city cookie, so the cookie and its
  // wording go live together (GATE-PUBLISH). The default (on in Preview, off
  // in Production until the founder says yes).
  discoverForYou: 'FEATURE_DISCOVER_FOR_YOU',
  // The habit features (ticket 361 on, Shop launch plan 2026-12-15): the
  // Notifications page, the opt-in cards, and every habit email and alert
  // (Weekly Edit, owner weekly note, saved-list alerts, A Business Replied,
  // reorder reminders). Off, none of it shows and nothing sends; the one-click
  // unsubscribe link keeps working either way. Closed on EVERY deployment by
  // default (see CLOSED_BY_DEFAULT): it emails real members (GATE-COMMS), so
  // it opens only after the founder's copy OK in /admin/email-preview.
  habits: 'FEATURE_HABITS',
  jobsOpen: 'FEATURE_JOBS_OPEN',
  marketplaceOpen: 'FEATURE_MARKETPLACE_OPEN',
  // Gates the weekly Featured job (app/api/cron/featured). Off, the cron does
  // nothing and the seeded is_featured flags stay as they are. Turning it on in
  // production is the GATE-DATA write: the first run clears every flag that
  // was not earned that week (27 seeded rows at the time of writing).
  earnedFeatured: 'FEATURE_EARNED_FEATURED',
  // Gates Happening now posts (owner-experience round 2, part F): the banner
  // at the top of a business page, the strip on city and category pages, the
  // owner's Happening now card and page, the post actions and the click
  // redirect. Off, none of it shows and the actions refuse. The default (on in
  // preview, off in production) lets it be reviewed on Previews; production
  // also needs the 20261116000000 migration (GATE-DATA) first.
  happeningNow: 'FEATURE_HAPPENING_NOW',
  // Gates "Order on" platforms and "Find us at" stores (owner-experience round
  // 2, part D): the Order on card on the edit page's Services tab, the "Where
  // to find us" tab, their actions, the Order on and Find us at sections on
  // business pages and the "Order on" and "Sold near" filters on Discover. Off,
  // none of it shows and the actions refuse. The default (on in preview, off in
  // production) lets it be reviewed on Previews; production also needs the
  // 20261118000000 migration (GATE-DATA) first.
  orderWhereSold: 'FEATURE_ORDER_WHERE_SOLD',
  // Gates Cue for business owners (ticket 203, round 2 part E): the "Ask Cue"
  // item in the dashboard sidebar, its side panel and POST /api/cue/owner.
  // Off, none of it shows and the route answers with a fallback. Closed by
  // default on EVERY deployment (see CLOSED_BY_DEFAULT), because it sends an
  // owner's questions and page details to a model; production also waits for
  // the Privacy Policy update that names it (GATE-PUBLISH).
  ownerCue: 'FEATURE_OWNER_CUE',
  // Gates in-app customer -> business messaging (2026-11-13): the in-app
  // "Send Message" composer on listing pages, /account/messages,
  // /dashboard/messages, the dashboard Inbox switch, the unread badges and every
  // messaging server action. Off, a message CTA falls back to its mailto: link
  // exactly as before. The default (on in preview, off in production) lets it be
  // reviewed on Previews; production also needs the 20261113000002 migration
  // (GATE-DATA) before FEATURE_MESSAGING=true is set (GATE-DEPLOY).
  messaging: 'FEATURE_MESSAGING',
  ocrExtraction: 'FEATURE_OCR_EXTRACTION',
  // E-2. Covers BOTH halves of the monetization change — charging for job
  // postings and enforcing the events cap — on purpose, even though they are
  // two features. They are one behavior change from a user's point of view
  // ("what it costs to post"), and splitting them into two flags would allow a
  // half-state where jobs are paid but the events copy is still untrue.
  paidPostings: 'FEATURE_PAID_POSTINGS',
  // Gates the /add-event and /add-job submission forms, the event/job half of
  // createListingAction, and every inbound link to those two forms — the footer's
  // "For Businesses" entries and the CTAs on /events and /jobs. One flag rather
  // than two for the same reason as paidPostings above: "can I post an event or a
  // job" is one behavior to a user, and two flags would permit a half-state.
  //
  // The links must stay on this flag: both /add-* pages notFound() while it is
  // off, so an ungated link is a link to a 404.
  //
  // Does NOT gate the public /events and /jobs pages themselves. Those query
  // published listings of their type and are correct either way — with the flag
  // off they are a real, empty board rather than a page promising a feature.
  postingSubmissions: 'FEATURE_POSTING_SUBMISSIONS',
  // Gates "Read my receipt for me" on the receipt form (ticket 163): an opt-in
  // box that sends the shopper's photo to our AI provider to fill the business,
  // total and date. Off, the box is not shown and the read action refuses.
  // Closed by default on EVERY deployment (see CLOSED_BY_DEFAULT), because it
  // sends a shopper's photo to a model, and production waits for the privacy
  // policy update that names it.
  receiptRead: 'FEATURE_RECEIPT_READ',
  // Gates business owners verifying receipts (ticket 183): /dashboard/receipts,
  // the owner verify/reject actions, the owner's access to the receipt photo,
  // and the "a receipt to verify" email. Off, admins review every receipt as
  // before. Closed by default on EVERY deployment (see CLOSED_BY_DEFAULT),
  // because it shows a shopper's receipt and name to a business, and the
  // live privacy policy says receipt details are visible only to the shopper.
  // Opens with the policy update that says otherwise (GATE-PUBLISH).
  ownerReceiptReview: 'FEATURE_OWNER_RECEIPT_REVIEW',
  // Gates meaning search (tickets 259/260): the daily embeddings cron that sends
  // public listing text to Voyage AI, and (260) Cue and the quick answer adding
  // related listings found by meaning. Never the strict grid. Off, nothing goes
  // to Voyage and search is keyword-only, as before. Closed by default on EVERY
  // deployment (see CLOSED_BY_DEFAULT), because it sends text to a new provider;
  // production also waits for the Privacy Policy line that names Voyage
  // (GATE-PUBLISH) and the 20261206000000 migration (GATE-DATA).
  semanticSearch: 'FEATURE_SEMANTIC_SEARCH',
  // Sellers first (founder 2026-12-15): opens seller setup before the Shop
  // sells. On, an owner can sign the Seller Agreement, connect payouts, add
  // products and send them for review while FEATURE_CART and
  // FEATURE_MARKETPLACE_OPEN stay off, so shoppers see and buy nothing yet
  // (lib/marketplace/sellerAccess.ts sellingOpen). Production still needs the
  // final Seller Agreement (draftTermsBlockSelling). Closed on EVERY deployment
  // by default (see CLOSED_BY_DEFAULT).
  sellerSetup: 'FEATURE_SELLER_SETUP',
  // Gates the chapters layout on real business pages (ticket 231). Closed by
  // default on every deployment, so existing listing e2e keeps testing today's
  // page. On a Preview or in local dev, `?layout=chapters` opts one request in
  // without it (lib/entity-page/chapters-eligibility.ts); production needs
  // FEATURE_LISTING_CHAPTERS=true (GATE-DEPLOY). Thin listings keep today's
  // page either way.
  listingChapters: 'FEATURE_LISTING_CHAPTERS',
  // Gates "Start from your website" on /add-business (ticket 127): step 0, the
  // read-site and import-photo actions. Off, there is no step 0 and nothing is
  // ever fetched. The default (on in preview, off in production) lets it be
  // reviewed on Previews; production waits for the privacy policy update.
  siteImport: 'FEATURE_SITE_IMPORT',
  // Gates the Fill Your Page From Your Website card (ticket 392): above the
  // strength meter on the edit page, and on a new page's finish page when step
  // 0 wasn't used. Off, only the slim import bar shows. `?fill=1` (the claim
  // email's link) opens the import sheet either way. Default: on in preview,
  // off in production until the founder says yes.
  fillFromSite: 'FEATURE_FILL_FROM_SITE',
  // Gates the full-fill import (tickets 396–399): reading up to four more
  // pages on the owner's site, the AI fill pass, the new review rows, and
  // keeping over-plan finds for after an upgrade. Off, the import reads only
  // the pasted page, as before. Default: on in preview, off in production
  // until the founder says yes.
  importFullFill: 'FEATURE_IMPORT_FULL_FILL',
  // Gates the edit page's section tiles (ticket 395, founder pick B,
  // 2026-12-18): one tile per section with its status and a peek, one section
  // at a time, and Next Up. Off, the edit page keeps its tab row. Default: on
  // in preview, off in production until the founder says yes.
  editSectionTiles: 'FEATURE_EDIT_SECTION_TILES',
  // Gates the first-visit site tour (ticket 280): the welcome, the steps, the
  // Take the Tour links and the date on the account. Off, nothing mounts.
  // Closed by default on EVERY deployment (see CLOSED_BY_DEFAULT): it opens on
  // its own for every first-time visitor, and turning it on is the founder's
  // call after the Preview walk-through.
  siteTour: 'FEATURE_SITE_TOUR',
  // Gates the Tester Tour: the progress rail, the page-render witnesses, the
  // reflection action, and the tour-state API route. The default (on in
  // preview, off in production) is exactly right here — the tour is reviewed on
  // Previews, and production stays dark until GATE-DEPLOY sets
  // FEATURE_TESTER_TOUR=true for the soft-launch cohort. Unsetting it again is
  // how the tour retires: the rail disappears without deploying different code.
  // It does NOT gate the free month (founder, 2026-10-10): a tester who finished
  // the walk keeps it, and /api/tour/claim plus the upgrade-page card work with
  // the flag off. Evidence rows and any granted trials remain — trials are real
  // Stripe subscriptions and must be cancelled deliberately, not by flag.
  testerTour: 'FEATURE_TESTER_TOUR',
  // Gates Tell Us Your Day on Plan Your Day (ticket 414, founder 12-20): a
  // box where a member says what they want from their day and a model picks
  // stops from places near them; our own code builds the times and writes
  // every word shown. Off, the box is not shown and the action refuses.
  // Closed by default on EVERY deployment (see CLOSED_BY_DEFAULT), because it
  // sends member words to a model.
  planAi: 'FEATURE_PLAN_AI',
}

// Flags that default to off on EVERY deployment, not just production. The
// opening-soon covers are the thing under review here: if they defaulted open on
// Previews, the cover would be invisible exactly where the founder checks it
// (2026-10-05). The /add-business drafts, the home page visitor guide and the
// receipt reader are here for a different reason: they send owner or visitor
// text, or a shopper's receipt photo, to a model, so no
// deployment should start doing that without someone deciding to. Each still
// opens with an explicit `=true`.
const CLOSED_BY_DEFAULT: ReadonlySet<FeatureFlag> = new Set<FeatureFlag>([
  'aiAssistant',
  'aiGuide',
  'aiOnboarding',
  'bookingRequests',
  'cart',
  'collectiveOpen',
  'habits',
  'jobsOpen',
  'listingChapters',
  'marketplaceOpen',
  'ownerCue',
  'ownerReceiptReview',
  'receiptRead',
  'planAi',
  'semanticSearch',
  'sellerSetup',
  'siteTour',
])

// `undefined` means "this env var said nothing usable" — unset, blank, or a
// value we don't recognize — and the caller falls back to the per-environment
// default. An unrecognized value is deliberately NOT treated as truthy: a
// `FEATURE_AI_BETA=maybe` typo leaves the feature off in production rather than
// switching it on by accident.
function parseFlagValue(raw: string | undefined): boolean | undefined {
  const value = raw?.trim().toLowerCase()
  if (!value) return undefined
  if (['1', 'true', 'on', 'yes', 'enabled'].includes(value)) return true
  if (['0', 'false', 'off', 'no', 'disabled'].includes(value)) return false
  return undefined
}

/**
 * Is this feature switched on for the current deployment?
 *
 * Defaults to **off in production** and **on everywhere else**, so a
 * half-finished surface is visible on every Preview — where it gets reviewed —
 * while `main` stays safe to merge into at any point.
 *
 * This fails CLOSED, the opposite of `lib/security/rate-limit.ts`. That limiter
 * fails open because an outage in it must never take public search down with it.
 * A flag guards a surface that nobody is depending on yet, so the safe direction
 * when the configuration is unclear is "not shipped".
 *
 * Reads `process.env` on every call rather than resolving a frozen const map at
 * import, for the same reason `getAppUrl()` below is a function: module-scope
 * evaluation happens once, at an unpredictable moment, and is untestable.
 */
export function isFeatureEnabled(flag: FeatureFlag): boolean {
  const explicit = parseFlagValue(process.env[FEATURE_FLAG_ENV_VARS[flag]])
  if (explicit !== undefined) return explicit
  if (CLOSED_BY_DEFAULT.has(flag)) return false
  return !IS_PRODUCTION
}

/**
 * Every flag currently on, for ops surfaces and debugging. Reports state — it is
 * not a permission check; gate real behavior on `isFeatureEnabled`.
 */
export function getEnabledFeatures(): FeatureFlag[] {
  return (Object.keys(FEATURE_FLAG_ENV_VARS) as FeatureFlag[]).filter(isFeatureEnabled)
}

// Absolute origin for links that must resolve back to *this* deployment — auth
// confirmation and password-recovery redirects above all.
//
// NEXT_PUBLIC_APP_URL is set at Production scope only, so on a Preview the old
// inline `?? 'http://localhost:3000'` fallback fired and every confirmation
// email pointed at the tester's own machine — which is why nobody could sign in
// on a Preview to verify a PR. VERCEL_URL is injected on every Vercel
// deployment (Previews included) and carries no protocol, so it belongs in the
// middle: explicit config first, real deployment second, local dev last.
//
// SERVER-ONLY. VERCEL_URL is not a NEXT_PUBLIC_ var, so it is not inlined into
// the client bundle. This is a function rather than a const precisely so that
// importing this module from client code (instrumentation-client.ts does) can't
// quietly evaluate it to localhost.
export function getAppUrl(): string {
  // `|| undefined` so an empty-string env var falls through instead of winning
  // the ?? chain. VERCEL_URL carries no protocol, hence the prefix.
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') || undefined
  const deployment = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined
  return explicit ?? deployment ?? 'http://localhost:3000'
}

// Where Stripe sends a shopper or seller back after paying or onboarding.
// Like getAppUrl(), but a Preview returns to its branch address (the one a
// tester opens and is signed in on) instead of the per-deployment address.
// Sign-in cookies and Vercel's own login belong to one host, so landing on
// the other one sent a tester who had just paid to a Sign In page (marketplace
// vetting, piece 1). Prod sets NEXT_PUBLIC_APP_URL and is unchanged.
// SERVER-ONLY, for the same reason as getAppUrl().
export function getReturnUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') || undefined
  if (explicit) return explicit
  const branch = process.env.VERCEL_ENV === 'preview' ? process.env.VERCEL_BRANCH_URL?.replace(/\/+$/, '') : undefined
  if (branch) return `https://${branch}`
  return getAppUrl()
}
