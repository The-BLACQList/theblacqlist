# Ticket 419: Signed-In Refresh, Member List Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

These pages use the List template. M1 rows are the strongest link to the live My Account home.

## Scope

1. Saved, Reviews, Receipts and its 5 subpages, Activity, Claims and Recommended move to `PageHeader`, `FilterTabs` and `ListRow`.
2. A row with no photo is type-led (DR-002). Real photos get alt text by `photoAlt`.
3. Stars say "4 of 5" in text (rule 23). Facts are tags.
4. Empty and Thin follow rule 39.

## Build Rules

From the plan's numbered rules: 10–14, 18–20, 23, 24, 33–36, 39.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-419-…` covers phone and desktop.
