# Ticket 349: Results With No Pin Get a Line on the Map

**Status:** Open PR. Code only, no migration. The Preview goes to the founder before merge.

## Why

The founder's pick on 10 Dec was "One search, two views", with no result hidden silently (plan: tickets 344–352). Since 347 the map shows exactly Discover's results for the same address, but only the ones with a map point can be pins. On "hair", Discover lists 32 and the map draws 23; nothing said where the other 9 went.

## The Label: "Not on the Map", Not "Online-Only"

The plan called for "Online-Only", pending a staging check. Read-only staging SQL (10 Dec), published pages that Discover shows, jobs out:

| Location type | No pin | All |
|---|---|---|
| Physical | 98 | 865 |
| Service area | 65 | 65 |
| Virtual (online) | 14 | 16 |
| Hybrid | 7 | 15 |
| Traveling | 3 | 3 |

Only 14 of 187 pages with no pin are online. Most are storefronts without a map point yet, or businesses that serve an area. "Online-Only" would be wrong for them, so the line says **Not on the Map**, as the plan's rule said.

## What Shows

- **On a computer:** under the panel's count, "23 on the Map · 9 Not on the Map · See in List". See in List opens Discover with the same search (`listHref`).
- **On a phone:** the same line under the sheet's heading on a tall screen (760px and up). On a shorter one the map keeps its room: the heading reads "23 in view · 9 Not on the Map", and the List pill is the way to the rest. A separate line there cost 30px of map (360×560 went from 177px to 147px).
- **The numbers:** "on the Map" is the search's pins (all of them, not only those in view); "Not on the Map" is Discover's total less those. The two add up to Discover's count.
- **When it shows:** only on a search the server answered. Not with no search (a bare map or a tab alone), while typing ahead of the server, for Cue's picks (Cue keeps pinless picks in the chat, ticket 335), with Near Me on (the existing "Only businesses with a map pin show here." line covers it), or when every result has a pin.
- **Calm Map:** text only. No new pin mark, badge or number on the map.

## Files

- `lib/map/offMap.ts`: `offMapCount(total, onMap)`, null when nothing is off the map.
- `components/map/OffMapLine.tsx`: the line (`data-off-map`).
- `components/map/MapExplore.tsx`: counts it from the search answer and passes `offMap` to the panel and sheet.
- `components/map/MapPanel.tsx`, `components/map/MapBottomSheet.tsx`: show it once loaded.
- `lib/map/types.ts`: `offMap` on `MapResultsProps`.

## Tests

- `tests/map-off-map-line-349.test.ts`: the count (total less pins, never zero or below), the line's words and link, and where it shows.
- `e2e/map-view-switch.spec.ts`: with 2 of 5 results pinned, the line shows on a computer and a phone with See in List to `/discover?q=hair`; with every result pinned, no line.

## Left As Is

- A bare map (no search) shows no line, though about 94 Businesses have no pin. It is a browse, not a result set; Discover's count isn't on screen to compare.
- The counts are the whole search, not the city: on the map the city moves the camera only (347).
