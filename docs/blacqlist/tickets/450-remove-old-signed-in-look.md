# Ticket 450: Remove the Old Signed-In Pages and Their Flag

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #706 `f5bed7de`
**Depends on:** 417–432 (Signed-In Refresh), 449 (last two owner pages moved over).
**Branch:** main.
**Gates:** none. No migration. Live on merge.
**Decision record:** founder, 2026-12-22: "pass, remove the old look code".

## Why

The new signed-in look has been on for the live site since 2026-12-22, and the founder passed it. The old pages behind the flag can no longer show, but every change still had to work around them.

## What Was Done

- `signedInRefresh` is gone from `lib/env.ts` and from every page, component and action on main. The new view stays; the old view, its imports and any data only it read are removed.
- 30 files that nothing used any more are deleted.
- `SignedInFrame` and the admin layout always set the new look. Ticket 451 removes that switch.
- The look preview page lost its New Look / Today switch.
- Tests: flag-off cases are gone. Every check of the new look stays.

## What Does Not Change

- No page should look or behave differently. A before-and-after comparison proves it.
- The `accountRefresh` and `accountForYou` flags are separate and stay.
- `BillingCycleToggle`, `PlanCompareTable` and `UnlistedInvite` keep both looks, because public pages use them.
- `FEATURE_SIGNED_IN_REFRESH` stays set in Vercel until 452, because staging/shop still reads it.

## No Quick Switch Back

Turning the flag off no longer restores the old look. Going back means promoting an earlier deployment.

## Done When

- No `signedInRefresh` in `app`, `components`, `lib`, `tests` or `e2e`.
- The same pages, with the same staging data, match before and after at 390, 1024 and 1440.
- CI is green and the founder says OK.
