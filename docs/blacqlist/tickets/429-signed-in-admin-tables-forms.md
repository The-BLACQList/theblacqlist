# Ticket 429: Signed-In Refresh, Admin Content Tables, Forms, Users, Testers and Email Preview

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 426.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

The rest of admin: about 17 tables, 12 forms, 6 detail pages, Testers and Email Preview.

## Scope

1. Tables follow Q4 through `DataTable`.
2. Forms use `FormSection`.
3. Detail pages use real headings. The proof title and pill stack on phone, with the description full width (S10).
4. Keep "Make Link" and "Make a Link" (Testers), "Mark Triaged" (problem reports), "Couldn't load the list." (unlisted businesses), and the problem-report status keys with no em dash.

## Build Rules

From the plan's numbered rules: 13, 14, 18–20, 25–31, 34, 35.

## Done When

- Admin e2e specs pass locally against staging.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-429-…` covers phone and desktop.
