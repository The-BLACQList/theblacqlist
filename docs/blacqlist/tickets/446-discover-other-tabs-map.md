# Ticket 446: Creators, Events and the Map

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #700 `b1f8b455`, 2026-12-22; switch off in production
**Depends on:** 443.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_FOR_YOU`.
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

If Businesses knows someone's city and the other tabs don't, the site feels like it forgot.

## Scope

1. **Creators.** One row, Creators in {City}, when it has at least 3. Then the full list as today.
2. **Events.** Events in their city first, by date, then the rest by date. A heading separates the two. No personal rows and no reasons.
3. **The map.** It opens on their city. The pins, counts and results stay the same for everyone.
4. **The place line** shows on all three tabs with the same city.

## Code Facts (main at 3a5d1581)

- `components/map/mapStyle.ts` has `CITY_VIEWS`, the opening view for each city, and `initialCity`, which reads `?city=`. That address **filters** results. Opening on a city must move the camera only, so don't add `?city=`.
- `lib/map/cameraMemory.ts` puts Back where the person was. It wins over the opening city.
- An address with its own city, Near Me, search or a listing to focus also wins over the opening city.
- Event dates are added after the search (`attachEventStartDates`), so the search can't sort by date today. Read the coming events for the city by date first, then the rest, and leave past ones out.
- `/how-ranking-works` changes in this PR too, because the Events order changes.

## Build Rules

From the plan: 1, 6, 8–10, 15.

## Done When

- With the flag off, all three pages give the same HTML as main.
- For the same address, the map shows the same results and counts with and without a city.
- A Back to the map, a shared link and See on Map each open where they do today.
- A city with 2 creators shows no row. A city with no events goes straight to the full list with no empty heading.
- Page 2 of Events doesn't repeat or skip an event.

## Results (2026-12-22)

- **Flag off:** Discover (all three tabs), the map and How Ranking Works give the same HTML as main, signed out and signed in. Only build-generated form action ids differ. Compared with `FEATURE_DISCOVER_REFRESH` on; not compared with it off.
- **Creators:** Atlanta and Chicago each show a row of 4. Houston, with too few, shows none.
- **Events:** staging has no coming events, so this was checked with stand-in dates on 30 staging places (nothing written). 5 Atlanta events came first, then 25 by date. Pages 1 and 2 held all 30 with no repeat. An empty Events tab shows no heading.
- **Map:** same counts on six addresses with and without a city. Search, city, See on Map and Events links open where they did.
- **Back to the map:** it lost the person's place on main too, with or without this work. The page is drawn during the Back event, before `cameBack` knew about it. Fixed in `lib/map/cameraMemory.ts`. **This fix is not behind the flag.**
- **Rows and flagged places:** `listed()` in `lib/discover/rowsData.ts` now leaves out flagged places. 442 missed that.

**Known limits**

- A Sponsored event on page 1 can also appear at its own date on a later page, as today.
- With no city, Events are in date order with no headings.
- Not checked: Safari, a real phone, VoiceOver.
