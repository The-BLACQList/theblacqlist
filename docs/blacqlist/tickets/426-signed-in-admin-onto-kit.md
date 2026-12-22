# Ticket 426: Signed-In Refresh, Admin Onto the Kit

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built 2026-12-22, waits for the combined Preview walk with 430–432
**Depends on:** 417.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

The same table header is copied across 17 admin pages. Moving them onto the kit first makes 427–429 small.

## Scope

1. `app/admin/layout.tsx` sets `data-look="new"` when the flag is on. The ground becomes #F4F4F7 (was #F5F5F7).
2. Every admin page moves to `PageHeader`, `FilterTabs`, `DataTable` and a new `ReviewCard`, with today's look as the default.
3. `AdminStatusBadge` maps onto `StatusPill`, adding the missing `active` and `draft` entries.

## Build Rules

From the plan's numbered rules: 35. This ticket is structure only.

## Done When

- Flag-off screenshots of every admin page match the before shots, pixel for pixel where possible.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-426-…` covers phone and desktop.

## As Built (2026-12-22)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. `app/admin/layout.tsx` sets `data-look="new"`, and every admin page draws from the kit through `components/admin/AdminKit.tsx`.

- **Shared parts:** `AdminTable`, `AdminReviewCard`, `AdminTabs`, `AdminPager`, `AdminEmpty`, `AdminCount` and `AdminRow`, with the class names in `components/admin/adminClasses.ts`.
- **Statuses:** `AdminStatusBadge` maps onto `StatusPill`. `active` and `draft` have entries.
- **One markup, two looks:** plain classes are today's look, `look-new:` is the new one. A kit part takes a `plain` prop where an admin page differs from the kit's default.
- **Moved to later tickets:** tab counts and decision buttons (428), form fields and gold buttons (429).

### Changes Today's Look Also Gets

Title Case on status words, "None", and the Back links.

### Tests and Walk

`tests/signed-in-admin-426.test.ts`, 13 tests. The walk for 426–429 is one kit, described in ticket 429.
