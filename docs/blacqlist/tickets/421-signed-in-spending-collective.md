# Ticket 421: Signed-In Refresh, My Spending and The Collective

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Both pages use the Data template.

## Scope

1. Tiles move to `StatTile`. Bars are ink on the #DDDCE2 track with a 1px outline and the value in text.
2. Charts follow rule 22.
3. The Collective threshold rules (≥5 receipts) are unchanged.

## Build Rules

From the plan's numbered rules: 9, 22, 23, 38, 40.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-421-…` covers phone and desktop.
