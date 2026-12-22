# Ticket 430: Signed-In Refresh, Seller Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** the main → staging/shop sync PR (`--merge`), 423.
**Branch:** staging/shop.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

The seller pages exist only on staging/shop.

## Scope

1. Shop Home, Orders and `/shop/settings` move onto the kit. Sell and Import use `FormSection`.
2. **Order Detail:** "Pays Out {Date}". "The BLACQList Fee, 8%", with a hidden "minus". "Choosing Mark Shipped". "Ship in 2 Business Days" as a tag. Carrier and Tracking have hints under their labels and one error style ("Check the number. UPS numbers start with 1Z and have 18 characters."). The money block must add up (U17).
3. **Product editor:** as in 425.
4. **"Visit the Shop"** becomes a Near-Black Primary, with no gold on light (`empty-state.tsx:44`, `cta-button-group.tsx`).
5. The Shop eyebrow moves from 11 to 13px, and the New badge from 11 to 12px. #ECE8E1 becomes #ECEBEF.

## Build Rules

From the plan's numbered rules: 7, 9, 25–31, 36, 37.

## Done When

- PR to staging/shop. Walked on local `next dev` with staging data.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-430-…` covers phone and desktop.
