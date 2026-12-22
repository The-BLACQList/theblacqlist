# Ticket 438: The Map Leads the Map Page

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #686 `3a5d1581` 2026-12-22 (flag off in prod)
**Depends on:** 436, 437.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** covers their B1 and S7 findings.

## Why

The map starts about 340px down on desktop and gets about a third of a phone screen. The list and the map also give different totals with no reason.

## Scope

1. **Layout 1A.** The compact row from 437 sits above the map, and the map takes the rest of the screen. On a phone that is about twice today's share.
2. **Desktop.** The list panel stays beside the map, using the card from 436.
3. **Phone sheet.** It starts low, opens on a drag or a tap, and never hides the map credit.
4. **Counts (S7).** "671 On the Map", then "94 more have no map location yet. See Them in the List". The second line goes away at zero.
5. **A direct count.** Count matches with no location for the same search and area as the list. Don't subtract one total from the other.
6. **Sort words.** "Trusted first" becomes "Claimed First".
7. **After opening one business,** the list offers "Back to the Businesses in View" instead of "1 in view".

## Code Facts (main at be399efe)

- `components/map/`: `MapExplore`, `MapPanel`, `MapBottomSheet`, `MapDrawer`, `OffMapLine`.
- `offMapCount()` in `lib/map/offMap.ts` subtracts today. The gap also holds service-area businesses, so the new wording must be true for them as well; if it isn't, keep "Not on the Map".
- Phone map padding is measured from the bar and the sheet, so changing either moves the opening view.

## Build Rules

From the plan: 1–3, 9–12, 17, 18.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- The map's share of a 390×844 screen is measured before and after, and matches the board's 1A figure within a few points.
- The two counts add up to the list's total for no search, a search, a city and a filter.
- Short screens (285) still show the Gulf cities above the sheet.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
- `map-short-screens`, `map-view-switch`, `map-frame-padding` and `map-off-map-line-349` pass.

## As Built (2026-12-22)

- **Counts.** `lib/map/mapCounts.ts` words them; `lib/map/offMapServer.ts` finds every published page with no point, and `/api/map/search` sends the matches among them by city. Nothing is subtracted. With a city in the address, both numbers are that city's, as in the list.
- **"yet" is dropped.** The line reads "94 more have no map location. See Them in the List". Some of those pages serve an area or sell online and will never have a point, so "yet" would be untrue for them.
- **In view.** The heading no longer changes as the map moves. On a computer a small "167 in View" sits beside "Claimed First" when fewer are in view.
- **City.** "Atlanta" sits in the top row on a computer and at the right of the sheet on a phone. It moves the map, as before.
- **Sheet.** The whole top is one button: tap, drag up or down, or Enter. On short screens the no-location line waits in the open sheet, so the map keeps its room.
- **Way back.** "Back to the Businesses in View" returns the map to where it was. It goes when the visitor moves the map or searches again.
- **Credit.** It rides above the sheet at every size.
- **Also fixed.** Picking a card on a phone scrolled the whole page, which took the top row away. Now only the cards scroll.
- **Map share of the whole screen, main then now:** 390x844 32% then 62% (board 65%), 390x664 39% then 54%, 320x568 29% then 46%, 844x390 38% then 50%, 667x375 39% then 51%, 1280x800 32% then 55%. At 320x256 it is 34% then 23%, because the top row stays in place at that size; the map box itself still passes the 285 test.
- **Totals checked on staging data:** no search 758 + 202 = 960; coffee 43 + 4 = 47; Atlanta 200 + 100 = 300; coffee in Atlanta 10 + 1 = 11; creators 19 + 7 = 26; Open Now in Atlanta 7 + 1 = 8.
- **Not checked:** a real phone, a screen reader.
