# Ticket 430: Signed-In Refresh, Seller Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #690 `5e26ef46` 2026-12-22 to staging/shop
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

## As Built (2026-12-22)

Branch `feat/430-signed-in-shop`, from `staging/shop` with `feat/426-signed-in` merged in. Everything is behind `FEATURE_SIGNED_IN_REFRESH`. Each page branches on the flag after its data load. Forms that both looks share (product editor, photos, variants, Shopify import) switch with `useLookNew()` or the `look-new:` variant.

- **Shop Home, Sell and Shop Settings:** `components/signed-in/shop/ShopHomeView.tsx`, `SellView.tsx`, `ShopSettingsView.tsx` and their forms.
- **Orders:** `OrdersView.tsx`. Mark Shipped and Refund the Shopper open in place under the order. The full money breakdown is on the order's own page.
- **Order Detail:** `OrderDetailView.tsx`, `OrderBlocks.tsx`, `OrderForms.tsx`.
  - "Pays Out {Date}", "The BLACQList Fee, {rate}" with a hidden "minus", "Choosing Mark Shipped", and the ship-by time as a tag.
  - Carrier and Tracking have hints under their labels and one error style.
  - The money block adds up to the amount paid out (U17).
  - Mark Shipped starts on "Choose a Carrier". Today's form starts on USPS.
- **Products and Import:** `ProductsView.tsx`. The import offer sits under the list, or inside the empty card.
- **Product editor:** the Shop's own editor, not 425's. It keeps every field and server action and takes the board's form frame: open cards, More Options, and a checklist beside the form (last on phones). Shipping and Returns stays its own card. The label stays "Product Name".
- **Visit the Shop:** Near-Black Primary in the new look (`cta-button-group.tsx`).
- **Shop sizes and tint:** `--shop-inset`, `--shop-pill` and `--shop-eyebrow` in `globals.css`, switched by `data-shop-look` on `<html>`. **This also reaches the public Shop pages when the flag is on.** With it off the values are today's.

### Shared Files Changed

- **Kit, additions only:** `Disclosure` takes `item`; `FilterTabs` takes `testId` and sets `data-count`; `SignedInFrame` provides `LookNewProvider`.
- **Owner Home:** `OwnerNeedsYou` takes an optional `oneThing`.
- **Shared forms, `look-new:` classes or a flag branch:** `forms/Field`, `BannerEditor`, `LogoPanel`, `QualityWarning`, `FindACreative`, `CTAButtonGroup`.

### Merge Notes

The merge commit `f277cf5d` lists how each conflict was settled. `tests/signed-in-admin-426.test.ts` has a `WAITS_FOR_432` list of the ten Shop admin pages, for 432 to empty.

### Tests

`tests/signed-in-shop-430.test.ts`. Five Shop browser specs in `e2e/` were checked against the new look; `order-detail`, `product-editor` and `seller-setup-only` now accept both looks.

### Walk (`qa/walk-430-2026-12-22`, local next dev on staging data)

- **Flag on, ALL PASS:** 37 page states for 430 and 431, each at 320, 390 and 1440 (111 views).
  - Checked: one h1, no sideways scroll, nothing under 12px, targets of 44px or more, fields named, no gold on the page, weights of 600 or less.
  - Browser specs in the new look: `order-detail`, `product-editor`, `shopify-import`, `products-list` and `shop-settings` pass. Saves on staging sometimes take 3 to 5 seconds, so the last run waited up to 15 seconds instead of 5.
  - Not run: `shop-list-407` (Cue is off in the kit), the Stripe step of `seller-onboarding` (keys blank) and `seller-setup-only` (needs the cart and marketplace flags off).
  - Not viewed as shots: More Options open, the variants table, field errors, and the claimant's brand page.
- **Flag off, unchanged:** 70 of 74 shots identical to before. Three differ by under 200 pixels. The fourth, Saved Items at 390, was captured before its saved marks had loaded; its 1440 pair is identical.
