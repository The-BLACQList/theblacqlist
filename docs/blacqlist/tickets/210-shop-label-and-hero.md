# Ticket 210: Call it Shop, and fix the Marketplace hero line

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #510 `66193ab4` into `staging/shop` (not main), 2026-12-11
**Depends on:** none
**Gates:** none. No migration, no new dependency. Copy only, so it can ship before `FEATURE_MARKETPLACE_OPEN`. Merges on the founder's word.
**Decision record:** [Shop workshop](../design/marketplace-workshop-2026-11.md), Q8 A, plus the copy rules from the same doc.

## Where It Lands

The founder, 11 Dec: "our goal is to get this onto a staging branch for testing without merging to production". Every Shop ticket from 210 on merges into the long-lived branch `staging/shop`, cut from main `7ac6249d`, never into main. Vercel builds that branch as a Preview, which runs on the staging database and Stripe test keys. Production is not touched until the founder says so.

## Why

- The founder picked "Shop" as the label (Q8 A).
- The `/marketplace` hero says "Products and services from verified Black-owned businesses." That breaks two rules. We never say "Verified", and the trust ladder doesn't verify ownership.

## Scope

In:
- **Public labels.** "Marketplace" becomes "Shop" everywhere a shopper sees it:
  - the footer link (`components/nav/public-footer.tsx`);
  - the page `<title>` and metadata on `/marketplace`, `/marketplace/products` and `/marketplace/services`;
  - breadcrumbs.
  The route stays `/marketplace`, so there are no redirects.
- **The hero subhead** in `app/(public)/marketplace/(index)/page.tsx`. Suggested line: "Products and services from Black-owned businesses, in one place." The founder picks the final words in the PR.
- **A sweep of the marketplace routes** for "verified", "all", "every", "only" and "100%" in shopper-facing strings. Fix any hits the same way.

Out:
- Admin labels. `/admin/marketplace` keeps "Marketplace".
- Any layout change. The new home is ticket 215.
- The cart. That's 225. The 2026-11-13 one-cart decision doesn't change this ticket.

## Checks

- The words "verified" and "Marketplace" don't appear in any shopper-facing string under `app/(public)/marketplace` or in the public nav and footer. A grep in CI or the PR description shows this.
- The footer link still goes to `/marketplace` and keeps its "soon" state while the flag is off.
- No em dashes or parentheses in the changed strings.

## Built (2026-12-11)

- "Marketplace" becomes "Shop" in the page titles, breadcrumbs and back links on `/marketplace`, `/marketplace/products`, `/marketplace/services` and their item pages, and on the storefront pages `/vendors` and `/vendors/<slug>`. Shoppers reach the storefronts from the Shop, so they get the same name.
- The footer link and the opening-soon cover ("The Shop isn't open yet.") say Shop.
- Hero: the kicker reads "The BLACQList Shop" and the subhead is the suggested line, "Products and services from Black-owned businesses, in one place." The old "Every purchase is a vote for the community." is dropped (an "every" claim). The founder can change the words on the staging preview.
- Left as is:
  - Seller-facing wording (`/for-vendors`, the dashboard's selling notices, the not-open error) keeps "Marketplace" until seller onboarding (224) rewrites it.
  - The storefronts' "Verified" badge is the trust-level name used on every business page, not an ownership claim. Its green pill is a layout matter for 215 and 217.
- Checks: `tests/shop-label-210.test.ts` (12 tests; it fails on the old code) and `e2e/opening-soon.spec.ts` updated. Full unit suite (7,299) and tsc pass.
