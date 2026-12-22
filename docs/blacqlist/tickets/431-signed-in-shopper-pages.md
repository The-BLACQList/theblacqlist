# Ticket 431: Signed-In Refresh, Shopper Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #690 `5e26ef46` 2026-12-22 to staging/shop
**Depends on:** the main → staging/shop sync PR, 419.
**Branch:** staging/shop.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

The shopper pages exist only on staging/shop.

## Scope

1. My Orders, Saved Lists and Saved Items move to `PageHeader`, `ListRow` and `EmptyState`.
2. Product photos are the seller's own photos, or none.

## Build Rules

From the plan's numbered rules: 10–14, 24, 39.

## Done When

- PR to staging/shop.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-431-…` covers phone and desktop.

## As Built (2026-12-22)

Built with 430 on `feat/430-signed-in-shop`, behind `FEATURE_SIGNED_IN_REFRESH`.

- **My Orders:** `MyOrdersView` in `components/signed-in/member/ShopperViews.tsx`. One row per order: seller, status tag, reference, date and total. The page's Primary is Visit the Shop.
- **Saved Lists:** today's `SavedLists.tsx`, with `PageHeader`, `EmptyState`, `Notice` and `Switch` from the kit. The Primary is Write a New List. Repeated buttons name their list for screen readers.
- **Saved Items:** `SavedItemsView`. Rows instead of the card grid.
- **Photos:** a row shows the seller's own photo or no photo at all, never a stand-in.
- **Save button on Shop items:** the saved state is Near-Black in the new look.

### Tests

`tests/signed-in-shopper-431.test.ts`.

### Walk

One kit covers both tickets: `qa/walk-430-2026-12-22`. Results are in [430](430-signed-in-seller-pages.md).
