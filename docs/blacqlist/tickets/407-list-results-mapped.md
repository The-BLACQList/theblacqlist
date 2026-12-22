# Ticket 407: List Results, Grouped by Where You Buy, With the Map

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 218 (Shop My List), 406 (the map and store sheet), 216 (Suggest a Brand form).
**Branch:** PR to `staging/shop`, never main.
**Gates:** none. No migration. Behind `marketplaceOpen` and `aiAssistant`, like `/marketplace/list` today.
**Decision record:** founder, 2026-12-18, round 8b "2": results on their own page ([workshop doc](../design/marketplace-workshop-2026-11.md#rounds-3-to-8)). Board: https://claude.ai/artifact/CVnDdtcaJBLSkHB4FJ8SBk

## Scope

On `/marketplace/list` (`ShopMyList`, `lib/ai/cue/shopList.ts`):

- **Group order:** In Your Stores, Near You, Ships to You, We Don't Have These Yet. `groupRows` keeps its shape; the render order and `GROUP_COPY` change. "Still Open" becomes **We Don't Have These Yet**.
- **Summary line** (`summaryLine`): "{found} of {total} Found · {N} Stops Near You · {M} Can Ship to You". Parts with 0 drop out. Stops counts stores, not items.
- **Near You stores** follow the 406 order: your stores first, then the fewest stops. Store rows show the freshness line and Tell Us It's Not There.
- **We Don't Have These Yet:** shows 2 rows, then "Show {N} More". Each row has **Suggest a Brand** (216's form) and **Remove from List**, in amber, with "Cue shows items from our listings." Nothing about the line is stored (Q3).
- **Actions:** Add {N} to Cart and Save List (or Save Changes for a saved list) under the summary, as 218 and 219 do now.
- **The map** (406): on a phone right after the store groups; on desktop in the right column, sticky. Pins are the stores in the In Your Stores and Near You groups.
- **One item:** a list with one line works like a search: the product strip, then its stores, then the map, with no group headings.
- **Pick Your Stores:** unchanged. The one-time My Stores sheet still opens before the first check for a shopper with no stores (`askForMyStores`).
- **Mostly empty is normal for now.** With today's catalog most grocery lines land in We Don't Have These Yet. The page still shows what ships, and Suggest a Brand is right there.

## Acceptance

- Unit tests: the new summary line, group order, the collapse at 2.
- e2e: paste a 6-line list on staging, see the summary, the groups in order, Show More, and a store sheet from a pin.
- Back from a product page returns to the same results; a saved list opens by its own link.
- 390px and 1440px screenshots on the PR; no horizontal scroll.
