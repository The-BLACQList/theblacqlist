# Ticket 432: Signed-In Refresh, Admin Marketplace Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** the main → staging/shop sync PR, 428.
**Branch:** staging/shop.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

10 admin marketplace pages exist only on staging/shop.

## Scope

1. They reuse 426–429.
2. "To Review (0)" at `admin/marketplace/review/page.tsx:285` becomes "To Review", with no count at zero and no brackets.
3. Product review keeps the bare "Approve" (`e2e/product-review.spec.ts:181`, exact), or moves the spec to a data hook in the same PR.

## Build Rules

From the plan's numbered rules: 34, 35.

## Done When

- PR to staging/shop.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-432-…` covers phone and desktop.
