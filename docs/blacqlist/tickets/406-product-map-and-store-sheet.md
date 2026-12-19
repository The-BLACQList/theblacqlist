# Ticket 406: Product Map and Store Sheet

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 213 (stores and stockists), 214 (My Stores), 217 (the product page map this grows from).
**Branch:** PR to `staging/shop`, never main.
**Gates:** none. No migration and no flag of its own: it ships inside 405 and 407, which sit behind `FEATURE_MARKETPLACE_OPEN`.
**Decision record:** founder, 2026-12-18, round 8b "B, Mapped" ([workshop doc](../design/marketplace-workshop-2026-11.md#rounds-3-to-8)). Board: https://claude.ai/artifact/CVnDdtcaJBLSkHB4FJ8SBk

## Why

The founder asked for "a version of the map that shows where to find specific products instead of just the locations of the businesses". Today the only real map is the 217 Where to Buy map, desktop only and on the product page. The Shop home has a drawing with no data in it.

## Scope

- **One shared map** (`components/marketplace/map/ProductMap.tsx`), pulled out of `StoresMap` and `StoresMapCanvas`. The product page keeps using it, unchanged in look.
  - **Input:** a list of stores, each with id, name, lat/lng, distance, `picked`, and the items it has for this view.
  - **Pins:** one teardrop per store, in the Calm Map style (244, 266). Picked stores filled, others hollow. No photos, counts or badges on pins.
  - **Selected pin:** stays its normal size and gets a name tag. No grow, bounce or fly. The view fits the pins once per set, as 217 does.
  - **Above the map:** "Near {ZIP} · Change". Change opens the My Stores sheet (214). With no ZIP and no stores, the line reads "Pick Your Stores" and opens the same sheet.
  - **Under the map:** "Map rule: your stores first, then the fewest stops nearby." and "Stock lists come from the brand and can be out of date."
  - **Phones:** the map now loads on phones too, but only when scrolled near (IntersectionObserver) and after the page content. It never asks for the device location.
  - Stores without lat/lng are left off the map and still listed in the rows.
- **Store sheet** (`components/marketplace/map/StoreSheet.tsx`), opened by tapping a pin or a store row's name.
  - **Phone:** a bottom sheet with a handle and ×; Radix Dialog for focus and Escape.
  - **Desktop:** the same content as a floating card over the map's lower left.
  - **Content:** store name, distance and address; **Directions** (primary; opens the maps app link in a new tab); **Save as Your Store** (214's save, or "Your Store" once saved); the heading "{N} Items Listed on The BLACQList"; then item rows with photo, name, price or price range and the freshness line. Seller items get **Add** (the cart's `/api/cart/items`); directory items get "See Where to Buy".
- **Freshness lines**, from `stockistFreshness` (213):
  - current: "Reported by the Brand · Updated {date}"
  - stale: "Older · Not Updated in 3 Months", with a clock icon, in amber
  - reported: "A Shopper Said It's Not There · {date}", with a flag icon, in amber
  - Never "In Stock".
- **Ordering helper** (`lib/marketplace/mapOrder.ts`, pure): the shopper's stores first, in their order; then other stores by how many of the wanted items each covers, then by distance. This is the "fewest stops" rule. Unit-tested.

## Copy

Title Case for headings, buttons, labels and the freshness lines; "The BLACQList"; no em dashes or parentheses in visible strings. Two notes stay in sentence case on purpose, because they are running sentences and the stock note is an R1 to R7 copy fact: "Map rule: your stores first, then the fewest stops nearby." and "Stock lists come from the brand and can be out of date." New strings live in `components/marketplace/map/copy.ts`.

## Not in this ticket

- Map tints beyond today's Calm Map style: Brand Studio's call.
- Amber for the stale and reported status lines: Brand Studio to confirm, because `#8F6600` is also the interactive colour on light. Build with amber plus the icon, as the States board does, and swap the token if Brand Studio says so.
- Real chain names in seed data: wait for counsel. Test data uses made-up names.
- Live shelf checks.

## Acceptance

- The product page map looks and behaves as before on desktop, and now also shows on phones under the store rows.
- A pin tap opens the sheet; Escape and × close it and focus goes back to the pin.
- No geolocation prompt anywhere.
- Unit tests for `mapOrder`; one e2e that opens a store sheet from a pin on staging seed data.
- 390px and 1440px screenshots attached to the PR. No horizontal scroll.
