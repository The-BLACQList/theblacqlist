# Ticket 423: Signed-In Refresh, Owner Page Tools

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

17 page tools repeat the same header, form and save bar.

## Scope

1. A `ToolPage` wrapper: `PageHeader`, back link, `FormSection` body and one Primary save.
2. Every tool moves into it: Edit, Events, Special Hours, Posts and the rest.
3. Special Hours: "Name for This Day" is marked Optional, and under about 360px the time gets its own line (U13).
4. Copy: "Apply Each Day", not "Your Usual Hours Apply Every Day".

## Build Rules

From the plan's numbered rules: 11, 14, 15, 25–31, 33.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-423-…` covers phone and desktop.
