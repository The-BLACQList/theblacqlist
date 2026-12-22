# Ticket 438: The Map Leads the Map Page

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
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
