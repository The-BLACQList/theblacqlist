# Ticket 418: Signed-In Refresh, the Shell

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 417.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Today the phone stacks two dark bars (116px) and the grounds differ: warm #F2F0EE on account and business, #F5F5F7 on admin, and #F4F4F7 inside the My Account home.

## Scope

1. `SignedInFrame` sets `data-look="new"` when the flag is on, and the ground becomes #F4F4F7 (F3). The My Account home then has one ground.
2. One 56px phone bar holds the page name with an ellipsis, and the drawer opens from it (Q6, S12). The founder decides whether the bar title drops where an h1 exists (U15).
3. The rail keeps its live look: Jost caps, gold group name and dot, chevron, no counts in Empty. Group order, `aria-expanded` and `Close Menu` stay.
4. Page headers use `PageHeader`.

## Build Rules

From the plan's numbered rules: 6, 8, 15, 16, 17, 32.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-418-…` covers phone and desktop.
