# The BLACQList Friction Review

**Status:** Reviewed, not built. Written 2026-12-15.
**Source:** Production code on `main` at 244d398b (live since D0, 2026-12-08), plus read-only, count-only prod queries the founder approved on 2026-12-15. The Shop (`staging/shop`) is out of scope.
**Goal:** Find the places where shoppers and owners lose time, lose their place, or hit a dead end, and rank the fixes.

---

## What Prod Data Says (Last 30 Days, Counts Only)

- **Accounts:**
  - 13 in total, all email and password.
  - 4 new. **None of the 4 came back after their first hour.**
  - 1 of 13 has saved interests; 0 have a saved city.
- **Site tour:**
  - Shown 148 times. 25 picked a path (17%). 11 completed it.
  - **28 of the 39 closes happened on the first "welcome" screen.**
- **Activity:**
  - About 5.8k listing page views.
  - 8 saves, 5 reviews, 2 approved claims.
  - 0 saved lists, 0 receipts, 0 messages.
- **Measurement (corrected 2026-12-15, see "Corrections"):**
  - Only **1 search was logged in 30 days**. That is by design: since ticket 142, only zero-result searches are logged.
  - Page views carry the user for signed-in visitors, but nothing ties together one signed-out visit.
  - So we can't yet follow a signed-out visitor from page to page.

---

## 1. Sign-Up Loses Your Place (Biggest)

**What happens:** someone taps Save, Review, Message, a paid plan or Claim. They sign up, confirm their email and finish onboarding. Then they land on `/onboarding`, then `/account/saved` or `/account`, and the page they wanted is gone.

**Why:**
- `lib/actions/auth/signUp.ts:48`: the confirmation link is a bare `/auth/callback`, with no `next`.
- `app/auth/callback/route.ts:52`: falls back to `/onboarding`.
- The Supabase confirm-email template hard-codes `next=/onboarding`.
- `app/onboarding/_components/OnboardingFlow.tsx:100`: pushes `?_save=`, but nothing reads it.
- `proxy.ts:219`: keeps only the path in `next`, so query strings like `?share=` and `?as=creator` are lost.
- `app/(auth)/sign-in/page.tsx:33-35`: signing in to save doesn't save.
- Sign-in for reviews and messages drops `#write-review` and `#send-message`, so the form comes back closed.
- **Owners:**
  - Sign-up defaults to the "supporter" role.
  - `lib/dashboard/guard.ts:26` sends a user with no page from `/dashboard/upgrade` to `/account`.
  - The plan they picked on `/pricing` is lost.
- **Confirmation:**
  - No "Resend Confirmation" on `verify-email`, or after the sign-in "verify your email first" error.
- **Welcome email:**
  - Sent before confirmation (`signUp.ts:130-136`), so it competes with the confirm link.
  - Its button is "Explore Businesses" even for owners.

---

## 2. The Site Tour Blocks the First Visit

- `lib/site-tour/state.ts:128-140`: a full-screen modal opens on `/` and `/for-business`.
- `lib/site-tour/motion.ts:16`: the opener holds for 2.4s.
- ~~There is no visible close button~~ (wrong, see "Corrections"): a 44px close button shows on every tour screen, and the question has "Not Now".
- **The data:** 28 of 39 closes happen at the welcome screen.

---

## 3. Small Fixes (Size S Each)

**Shoppers:**
- **Mobile quick bar:** no Call or Directions (`components/entity-page/EntityQuickActionBar.tsx:79-143`). Desktop has both.
- **Saved page empty state:**
  - It says "heart icon", but the icon is a bookmark.
  - It points to a "list button" that doesn't exist (`app/account/saved/page.tsx:164,192`).
- **Write a Review:** hidden from signed-out visitors once a listing has reviews (`components/entity-page/EntityReviewsSection.tsx:166-195`).
- **Cue limits:** the daily, monthly and budget caps all say "a lot this minute… try again" (`app/api/cue/route.ts:263,290-303`).
- **Events:**
  - Sorted by relevance, not date (`app/(public)/events/page.tsx:40`).
  - Calendar is .ics only; add a Google Calendar link.
- **Tap targets under 44px:** Save, Share, review stars, review submit, Discover tabs.

**Owners:**
- **Free plan:** owners are told to "Reply to Reviews" (`lib/dashboard/home.ts:51`), then hit a plan error after typing (`lib/actions/owner/submitReviewResponse.ts:47`).
- **After Send for Review:** the buttons are "Explore the Directory" and "My Account" (`app/add-business/submitted/page.tsx:112-123`). Lead with "Keep Building Your Page" instead.
- **Hours:** show 9–5 every day when nothing is saved (`components/dashboard/HoursSection.tsx:24-31`). Add "Copy Monday to Weekdays".
- **Websites:** a URL without `https://` is rejected (`lib/actions/dashboard/updateListingContent.ts:141`, `lib/actions/listings/createListing.ts:360`). Reuse `normalizeUrl` from `lib/import/siteImportCore.ts:52`.
- **Map pin:** an address that can't be placed drops the pin silently.
- **Edit page status:** shows raw values like "draft" instead of `statusLabel`.
- **Emails:**
  - Payment-failed lands one click short of the billing portal.
  - Claim-rejected links to `/for-business`, not `/claim`.
- **Claim form:** the business email isn't prefilled from the account (`components/claim/ClaimForm.tsx:136`).

---

## 4. Owner Path to a Live, Paid Page (Size S–M)

- **Pricing to checkout for new visitors:**
  - Preselect "owner" when `next` starts with `/claim`, `/add-business` or `/dashboard`.
  - Send a user with no page to `/claim?plan=&cycle=` instead of `/account`.
- **`/claim` search:** it's a public search but sits behind sign-in (`proxy.ts:17-24`). Ask for sign-in only at "Claim This".
- **Claim in review:** the dashboard shows "Find My Business to Claim" again. Show a "Claim in Review" card instead (`loadOpenClaims`).
- **Category request:** after the admin decides, the page is never sent for review (`lib/actions/admin/reviewCategoryRequest.ts:198-260`). Call `transitionToPendingReview`.
- **Plan change:** a Starter owner sees a Growth checkout button that errors (`app/api/stripe/create-checkout-session/route.ts:114`).
  - Route plan changes through the billing portal.
  - Pass `?page=` on upgrade links.
- **Two checklists:** Home counts 6 items; the editor counts about 13.
  - Use `computePageChecklist` on Home.
  - Drop "Set a Search Title", which is already filled automatically.
  - Link "Next:" to the item's anchor (`lib/listings/finishItems.ts`).
- **Asked twice:** `/for-business` and onboarding link to a bare `/add-business`, which asks "What are you adding?" again. Pass `?as=business` and the city.

---

## 5. Speed (Size M)

- **The header makes every route dynamic** (`app/layout.tsx:97`).
  - It reads the user, admin role, unread count and `ownsAnyPage` outside Suspense.
  - That is about 6 auth round trips per signed-in view (103 `auth.getUser()` calls overall).
- **Listing page:**
  - About 6 awaits run one after another.
  - `getEntityPageFromDB` isn't `cache()`'d, so it runs twice per view.
- **Home** reads the whole listings table with no limit (`app/page.tsx:86-90`), so it will hit the 1000-row cap.
- **No `loading.tsx`** for the home, listing or city pages.

---

## Already Good (Don't Redo)

- `safeNext` keeps the path, query and hash.
- `/auth/confirm` resists email link scanners.
- Forms keep what was typed after an error.
- Turnstile refreshes after each try.
- Empty search results always offer help.
- The QuickStart draft autosaves and catches duplicates.
- Photos are compressed in the browser, with "Upload Anyway".
- Account delete cancels the plan first.
- "Soon" pages stay on the same URL.

---

## Tickets

Numbers are given when work starts; the next free number is 370 (361–369 are the habit tickets on `staging/shop`).

| # | Ticket | Size | Order |
|---|---|---|---|
| F1 | **Sign-Up Keeps Your Place.** `next` passes through the confirm link, the callback and onboarding. A pending Save completes. Proxy keeps query and hash. Owner role is preselected. Resend Confirmation. Welcome email sent after confirmation, with a button for each role. | M | 1 |
| F2 | **Gentler Site Tour.** ~~Visible close button, shorter hold~~, a non-blocking prompt on `/`. Now a founder decision (D5). | S | 2 |
| F5 | **Measure Friction.** ~~Fix search logging~~; a visit id on page views. Now a founder decision (D6). The weekly-users line is already ticket 369. | S | 2 |
| F3 | **Quick-Fix Batch.** Everything in §3. | S × ~14 | 3 |
| F4 | **Owner Path.** Everything in §4. Built as ticket 374; the category item became an email line instead (see the ticket). | M | 4 |
| F6 | **Speed.** Built as ticket 375: one cached user read per page view, `cache()` on the listing page, Home counts past the row cap. No `loading.tsx` (soft-404 rule) and the header stays outside Suspense (see the ticket). | M | 5 |

- **Overlap:** using the onboarding city and interests is ticket 362 and the weekly-users line is 369. Both are built on `staging/shop` and reach prod with the Shop, so they aren't repeated here.
- ~~**Founder dashboard step (with F1):** change the Supabase confirm-email template.~~ Not needed: ticket 370 keeps the place in the account instead.

---

## Founder Decisions

All six answered by 2026-12-16.


- ~~**D1:** Add magic-link sign-in alongside the password?~~ **Yes** (founder, 2026-12-16): ticket 376, existing accounts only. Merged #590.
- ~~**D2:** Hide The Collective from the main nav while it's closed?~~ **No** (founder, 2026-12-16): The Collective stays in the main nav. Don't propose it again.
- ~~**D3:** Email owners when a new review arrives?~~ **Yes** (founder, 2026-12-16): live on `main` now, always on for every owner, no setting. Ticket 377, merged #589.
- ~~**D4:** Drop the Turnstile check on sign-in, keeping it on sign-up?~~ **No** (founder, 2026-12-16): Turnstile stays on sign-in, and on the new email-link form too.
- ~~**D5:** On `/`, show the small "Take the Tour" prompt instead of the full-screen welcome?~~ **Yes** (founder, 2026-12-16): ticket 372.
- ~~**D6:** Give signed-out visitors an anonymous visit id on page views, so we can see where they drop off?~~ **Yes** (founder, 2026-12-16), with a privacy review like ticket 142's first: ticket 373.

---

## Corrections (2026-12-15, while starting F2 and F5)

Three findings above were wrong when checked against the code:

- **Close button:** the tour already shows a 44px close button on every screen (`components/site-tour/SiteTour.tsx:1144`, `app/globals.css:555`), and the question has "Not Now".
- **Hold length:** the 2.4s opening hold was the founder's own ask on 2026-12-10 (ticket 354, "hold each frame a little longer"). It stays.
- **Search logging:** not broken. Since ticket 142 (founder, 2026-10-20) only zero-result searches are logged, anonymously, for 90 days (`lib/search/zeroResultLog.ts`). One row means one search came up empty. Logging every search again needs its own privacy review (`lib/analytics/constants.ts`).

One new finding:

- **The "no sign-ups" health alert can't fire.** It counts distinct `session_id` values on `page_view` rows (`lib/health/canary.ts:59`), but the listing page writes `page_view` without one. At today's traffic it wouldn't trip anyway (it needs 50 visitors in 2 hours). If D6 is a yes, the visit id fixes this too.
