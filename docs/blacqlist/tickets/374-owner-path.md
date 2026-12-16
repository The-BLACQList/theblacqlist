# Ticket 374: Owner Path

**Status:** Merged #582 `505229e1` (founder OK 2026-12-16). Code only, no migration.

## Why

This is F4 from the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`). The founder approved the order F1 → F2+F5 → F3 → F4 → F6.

F4 covers an owner's road from Pricing to a live, paid page. Each step below was checked against the code before it was built.

## What Changes

**1. Pricing, No Page Yet**
- Paid plans on `/pricing` link to `/dashboard/upgrade`, which needs a page.
- Before: someone with no page was sent to `/account`, with no word about the plan.
- Now: they land on Home (`/dashboard?from=upgrade`). Home says: claim or create your page first, then pick your plan.

**2. `/claim` Search Is Public**
- The proxy now gates only `/claim/<id>`. The search at `/claim` is open to everyone.
- The claim form itself still asks for sign-in, as before.

**3. Claim in Review**
- Home and My Pages show "Your Claim Is in Review" for someone with no page and an open claim (pending or under review). It names the business and says 3–5 business days.
- Before: they saw "Find My Business to Claim" again, as if the claim was lost.

**4. Plan Change**
- An owner with a live plan who picks a bigger plan now gets "Change to <Plan>", which opens Stripe billing.
- Before: a checkout button that the server refuses (409 `SUBSCRIPTION_EXISTS`).
- This is latent on prod today, because only Starter is for sale.
- Upgrade links on the analytics, events, page look and photos screens now carry `?page=`, so a checkout starts on that page.

**5. Home Checklist**
- "Set a Search Title" is gone: pages without one already use their name.
- "Describe Your Business" counts as done at 100+ characters, the same rule as the editor.
- The Next button opens the editor at that step's section (the strength meter's anchors).

**6. Straight to Business**
- "Add My Business" on For Business, the claim search links, and onboarding's "Add my business" now open `/add-business?as=business`. Before, they asked "What Are You Adding?" again.

**7. Hours and Map Pin (Moved In From F3)**
- Unsaved hours start as weekdays 9 to 5 with the weekend closed (was 9 to 5 every day). A line says they are sample hours and not saved yet.
- New "Copy Monday to Weekdays" button.
- When a street address can't be placed on the map, the Contact card now says so after saving. Before, the pin was dropped silently.

**8. Category Suggestion Email**
- The F4 plan said an approved category should send the page for review. **Not built.** The page stays a draft that the owner can send for review at any time, and sending it for them would put half-finished pages in the queue.
- Instead, when the page is still a draft, the email says so and its button reads "Finish Your Page".

## Not Changed

- The `/add-business` city is not passed along: the page takes no city parameter today.
- The Home checklist stays at 5 steps and does not read photos, hours or services. That would need more reads on Home. The editor's strength meter remains the full list.

## Founder Step

- **Stripe portal plan switching.** "Change to <Plan>" opens the Stripe customer portal. Switching plans there is a Stripe Dashboard setting (Settings → Billing → Customer portal → "Customers can switch plans"). It matters once Growth or Premium is for sale.

## Files

- `app/dashboard/upgrade/page.tsx`: no-page redirect to `/dashboard?from=upgrade`.
- `app/dashboard/upgrade/UpgradePlans.tsx`: `viaPortal` for owners with a live plan.
- `app/dashboard/page.tsx`, `app/dashboard/pages/page.tsx`, `components/dashboard/GetListedEmptyState.tsx`: claim-in-review card and the plan line.
- `lib/jobs/postingReadiness.ts`: `openClaimNames`.
- `proxy.ts`: gate `/claim/` only.
- `lib/dashboard/home.ts`, `components/dashboard/home/FinishYourPage.tsx`: checklist.
- `lib/listings/hoursDraft.ts` (new), `components/dashboard/HoursSection.tsx`: hours.
- `lib/actions/dashboard/updateListingContent.ts`, `components/dashboard/ContactSection.tsx`: `noPin`.
- `lib/actions/admin/reviewCategoryRequest.ts`, `lib/email/templates/category-request-update.tsx`: draft line.
- Links: `app/(public)/for-business/page.tsx`, `app/(public)/claim/page.tsx`, `app/onboarding/_components/OnboardingFlow.tsx`, analytics, events, `PageLookPanel`, `MediaGrid`.
- Tests: `tests/owner-path-374.test.ts` (new), `tests/business-home.test.ts`, `tests/signup-keeps-your-place.test.ts` (proxy), `e2e/owner-dashboard.spec.ts`.

## Check

- Typecheck, lint and the full unit suite pass.
- Run locally against staging (never prod):
  - `owner-dashboard.spec.ts` "signed in with no listing": 3 of 3, including the new upgrade test.
  - `claim-workflow.spec.ts`: 5 of 5.
