# Ticket 375: Speed

**Status:** Merged #587 `101e0c10` (founder OK 2026-12-16). Code only, no migration.

## Why

This is F6 from the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`), the last ticket in the approved order F1 → F2+F5 → F3 → F4 → F6.

Every page on the site renders on demand. The header reads the signed-in user, which needs cookies. Within one page view, the same answers were fetched again and again.

## What Changes

**1. One User Read per Page View**
- New `getRequestUser()` (`lib/supabase/requestUser.ts`): `auth.getUser()` wrapped in React `cache()`, so a single render shares one answer.
- Before, a signed-in page asked the Auth server separately from:
  - the header
  - the footer
  - the site tour
  - the Report a Problem button
  - the section layout
  - the page itself
- That was up to 6 Auth round trips per signed-in view. It is now 1.
- Signed out costs the same as before: with no session cookie there is no network call.
- Applies to the root-layout chrome, the account and dashboard layouts, the render guards (`requireOwner`, `requireAdmin`), the tour resolvers, the listing page and 26 page files.
- **Server actions and the action guards (`getOwnerSession`, `getAdminSession`) are not changed.** `cache()` does not memoise outside a render, so an action that signs someone in or out still reads fresh.

**2. Listing Page Loads Once**
- `getEntityPageFromDB` is now `cache()`d. Before, `generateMetadata` and the page each ran the full page read, which is about a dozen queries.
- The page and the viewer are read side by side.
- Four reads now run at the same time instead of one after another:
  - the tour witness
  - saved/reviewed
  - messaging
  - the chapters look
- Send As still waits for messaging, because it depends on it.

**3. Home Counts Past 1,000 Pages**
- The Home door and category counts read every published page with no limit. The API stops at 1,000 rows without saying so, so past that the counts would quietly come up short.
- They now use `readAllRows` (ticket 278), page by page in id order.
- Today this is a single request, the same as before.

## Not Changed

- **No `loading.tsx` for Home, city or listing pages.** A loading boundary makes the route stream. A streamed response has already sent 200, so a `notFound()` under it becomes a soft 404 (the rule in `app/(public)/discover/(index)/loading.tsx`). The listing and city pages call `notFound()`, and `app/loading.tsx` would cover every route. A guard test now checks that these files don't exist.
- **The header stays outside Suspense.** Streaming it would make it pop in after the page on every view. With one cached user read, the wait it causes is a single Auth call.
- **`lib/listings/query.ts` is not changed.** Its loaders take a client from the caller, so a shared user could read the wrong person's saves.
- **Pages stay dynamic.** Making them static would mean moving the header's signed-in parts to the browser, which is a bigger change.

## Files

- `lib/supabase/requestUser.ts` (new).
- Chrome: `components/nav/public-header.tsx`, `components/nav/public-footer.tsx`, `components/site-tour/SiteTourMount.tsx`, `components/feedback/ReportProblemMount.tsx`.
- Guards and tour: `lib/dashboard/guard.ts`, `lib/admin/guard.ts`, `lib/tour/witness.ts`, `lib/tour/freeMonth.ts`.
- Layouts and pages: `app/account/layout.tsx`, `app/dashboard/layout.tsx`, the listing page, and the account, add-*, claim, jobs, flow-map, onboarding and dashboard pages that read the user.
- `lib/listings/entityPage.ts`: `cache()`.
- `app/page.tsx`: `readAllRows` for the facet read.
- Tests:
  - `tests/speed-375.test.ts` (new).
  - Source-text updates in `tests/constraint-drift.test.ts`, `tests/onboarding-role.test.ts` and `tests/read-errors-342.test.ts`.

## Check

- Typecheck, lint and the full unit suite pass (382 files, 7,380 tests).
- Local e2e against staging (never prod): 7 specs, 40 passed.
  - Specs: route guards, save, account surfaces, owner dashboard, thin listing, report a problem, review form.
  - 3 tests failed and fail the same way on `main` `90a14a12` without this change. They are not from 375:
    - owner-dashboard "uploaded logo shows in the page hero"
    - review-form-intent "no Cloudflare request"
    - save-affordance "saved and unsaved differ"
  - 1 test was flaky: report-problem "owner sends a report".
