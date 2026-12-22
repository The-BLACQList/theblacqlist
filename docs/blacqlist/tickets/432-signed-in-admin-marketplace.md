# Ticket 432: Signed-In Refresh, Admin Marketplace Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built 2026-12-22, waits for the combined Preview walk with 426–431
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

## As Built (2026-12-22)

- **Marketplace, Product Review, Orders, Cases, Stockists, Brand Claims, Brand Directory** and its four form pages use the admin kit: PageHeader, AdminTable, AdminEmpty, StatusPill, real headings and one Primary per area.
- **To Review** has no count at zero and no brackets.
- **Product review** keeps a bare "Approve" on the button. The spec now finds it by `data-decision="approve"`, because the button's accessible name also carries the product.
- **Cases:** each form says what it does and to which order. "Refund This Part" opens in place. Refund choices, notes and errors use the shop form parts.
- **Directory forms:** hints replace boxed examples and brackets, optional fields say so, and a refused save lists each problem as a link to its field.
- **Buttons name their item** for screen readers: "Approve, Oak Market, Atlanta".

### Marketplace Page, Second Pass (founder, 2026-12-22: "The links at the top are unclear")

- The row of bare links is gone. "Needs Your Decision" lists Product Review, Cases and Disputes, Brand Claims and Stockists. "Look Up and Manage" lists Shop Orders and Brand Directory. Each row says what the page is for, and the first four say how many are waiting.
- A count that fails to load says so. It never reads as "None Waiting".
- Recent Products and Recent Services show five rows, with the rest behind "Show 15 More".
- **Fixed in both looks:** the Active and Draft counts only covered the newest 20 rows. They now count every product and service.

### Differs From the Ticket

- There is no board screen for these pages, so they follow the 426–429 patterns.

### Tests

`tests/signed-in-admin-432.test.ts` and `tests/admin-marketplace-page-432.test.ts`. The waiting list in `tests/signed-in-admin-426.test.ts` is gone, so every admin page is now held to "no h1 or table head of its own".

### Checks on the Combined Branch (426–432, 2026-12-22)

- **Walk, flag on:** admin, seller and shopper pages at 320, 390, 768, 1024 and 1440. No sideways scroll, no cut-off table and no target under 44px.
- **Fixed on the walk:** the Tracking Number field was 34px wide at 1024, Department and Type cut off their own words, the All Users table hid its actions, and the stock table hid prices beside the checklist. A refused save now says "Choose a type." and "Changes Not Saved".
- **axe:** 126 admin scans and 111 seller and shopper scans, 0 violations.
- **Specs on staging, flag on:** `product-review`, `admin-case-decide`, `order-detail`, `product-editor`. The AI-edited photo test failed twice, passed on a retry, then passed first time; it likely picks the file before the page is ready.
