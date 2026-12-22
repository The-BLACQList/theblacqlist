# Ticket 405: Find It Near You on the Shop Home

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 406 (the map and store sheet), 404 (the slot on the home), 213, 214.
**Branch:** PR to `staging/shop`, never main.
**Gates:** none. No migration.
**Decision record:** founder, 2026-12-18, round 8b "B, Mapped" ([workshop doc](../design/marketplace-workshop-2026-11.md#rounds-3-to-8)). Board: https://claude.ai/artifact/CVnDdtcaJBLSkHB4FJ8SBk

## Why

The founder wants the map to show where to find products, not only where businesses are. This replaces `ShopNearYou`, which is a drawing with no data in it.

## Scope

- **Data** (`lib/marketplace/nearYou.ts`, server): approved stockist rows whose store has lat/lng, joined to their product, for the shopper's stores, else near their ZIP (214's lookup), else the newest approved rows anywhere. Read on the server with the page; the ZIP never leaves the request.
- **"Stocked Near You:"** chips, one per product with a stockist nearby, up to 8. The first is selected.
- **Showing Stores For** strip: the selected product's photo (or No Photo Yet), name, brand and price or price range.
- **Store rows** for that product, in the 406 order: name, distance, address, the freshness line, **Directions**, and **Tell Us It's Not There** (213's report). A picked store shows "Your Store".
- **Ships to You** row, when the same product or brand sells in our cart: price, Ships By and **Add to Cart**.
- **The map** (406) with the selected product's stores. Tapping a pin opens the store sheet.
- **No stockists at all:** the section reads "No Stock Lists Near You Yet." with Pick Your Stores and **Suggest a Store** (217's form). It never hides.

## Acceptance

- Staging today (5 approved rows, 3 stores, 2 with an address) shows the section with real rows.
- Changing the selected chip changes the strip, rows and pins without a page load.
- Tell Us It's Not There thanks the shopper ("Thanks. We'll check with {brand}.") and the row's line becomes the reported line from 406.
- No geolocation prompt. 390px and 1440px screenshots on the PR.
