# Ticket 437: Top Row and Switch on Discover and the Map

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #685 `b1767433` 2026-12-22 (flag off in prod)
**Depends on:** 434.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** covers their B4, S4 and S6 findings.

## Why

On a phone, floating buttons cover View Page, tags, tabs and the map credit, and keyboard focus reaches the Map button first.

## Scope

1. **One top row.** Search, Filters and the List and Map switch share one row, in the same place on both pages.
2. **Phones.** The switch is icons only, with spoken names. The floating Map and List pills go.
3. **Ask Cue** is the only thing that floats, as a small round button.
4. **Tabs.** On Discover, Businesses, Creators and Events stay as tabs. On the phone map they move into Filters with categories.
5. **Clear space.** Lists and the map sheet end with enough room that the last View Page is always free of Ask Cue.
6. **Report a Problem and back-to-top** stop covering cards on these pages. Report stays reachable.
7. **City isn't a filter (S6).** Choosing only a city no longer lights up or counts in Filters. The city still shows, and can still be changed.
8. **Tab order (S4).** Search, Filters, switch, then results.

## Code Facts (main at be399efe)

- `components/discovery/`: `SearchRow`, `ViewSwitch`, `ViewPill`, `DiscoverTabs`, `QuickBar`, `AllFiltersSheet`. `components/map/`: `MapTopBar`, `MapExplore`.
- `/map` is Discover with the Map view on, so the header is shared.
- The stacking rules for floating buttons are in `app/globals.css` (`.lift-over-map-sheet`, `.stack-over-assistant`).
- 419 already moved Report a Problem into the menu on signed-in phone pages. Use the same report bridge.

## Build Rules

From the plan: 9–12, 17, 18.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- At 320 and 390, nothing floats over a card button, a tag, a tab or the map credit, at the top, middle and end of the list.
- Switching views keeps the search, the filters and the city.
- Tab order matches the screen on both pages.
- The Tester Tour still finds search, results and the map.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
- `view-switch`, `discover-*`, `map-top-bar-348`, `map-ask-cue-335` and the map e2e specs pass.

## As Built (2026-12-22)

- **The row:** `SearchRow` draws search, Filters, then List | Map, 44px high, at the same height on Discover, city pages, `/search` and the map. `/search` has no Filters button, since it loads no filter data.
- **Filters** (`TopRowFilters.tsx`): an icon with a number on phones, "Filters (2)" from tablets up. It is on the page before the search answers, and the sheet fills in when the answer lands. The city has its own place, so it is not counted or cleared there.
- **The map's top bar** is the one row. Below `lg` the Businesses, Creators and Events tabs sit at the top of the Filters sheet.
- **The quick filters** stay on Discover from tablets up. Phones have them in the sheet, which gained a Professionals box so nothing was lost.
- **The search hint** on a phone is one word, "Search", because the longer hint was cut off. The spoken name did not change.
- **The results line** reads "765 Businesses" at the left and "Best Match" at the right. A screen reader still hears "Sort".
- **Ask Cue** is the one floating button: round on phones, at the left above the sheet on the phone map, and lined up with the zoom buttons above the credit on the wide map. Report a Problem moved into the site menu on these pages (`ReportMenuItem.tsx`).
- **Known limit:** part-way down a list, the round button can rest on a card's Save or See on Map. Scrolling moves it off, and keyboard focus never lands under it. Today's wider pill does the same.
