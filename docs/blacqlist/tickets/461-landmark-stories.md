# Ticket 461: Landmarks Open a Story Card

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #704 `7dfec163`
**Depends on:** 439 (map marks and groups a keyboard can reach).
**Branch:** main.
**Gates:** the founder reads the 26 stories before merge. No migration, no flag: it is live on merge, in both the current and the new map design.
**Decision record:** founder, 2026-12-22: "ON the map, landmarks should be clickable and learn-aboutable." Picks: Story Card; our 26 only.

## Why

The gold diamonds named places people know, but tapping one did nothing.

## What Was Done

- Each of our 26 landmarks opens a card: its kind, name and city, a two- or three-sentence story, Black-Owned Nearby, Directions, and a Source link. It opens where a business card does: beside the mark on a computer, in the bottom sheet on a phone.
- Black-Owned Nearby lists up to three of the businesses the map is showing, closest first, within a mile. With none, the section is left out. Tapping one opens its card. It never shows at Roberts Temple or the MLK Jr. park, which are places of mourning (founder, 2026-12-22).
- The diamond and the name both open it. A business wins wherever the two overlap (`pickAt` in `components/map/mapLayers.ts`).
- Landmarks are drawn on a canvas, which can't take keyboard focus, so `MapLandmarks` lays a button over each one in view, as `MapGroups` does for groups.
- The stories and sources are in `lib/map/landmarkStories.ts`, typed so a landmark without one fails the build. [landmark-stories-2026-12.md](../design/landmark-stories-2026-12.md) is the same words for review, with where each fact came from.

## Good to Know

- For a finger that lands between a business and a landmark, the closer one opens, and the business on a tie. Without this, a business 20px away took every tap on Sweet Auburn's diamond.
- Nearby follows the map's filters, so a business it opens always has its pin. Ally pages are left out, because they are not Black-owned.
- The card closes when its place is dragged off the map.
- Landmarks show from zoom 10, as before. On a narrow phone, Chicago and Los Angeles open wider than that, so their landmarks appear after zooming in.
- No photos (rights), and no landmark pages. The base map's own parks and stadiums stay as they were.

## Done When

- Every landmark opens its card by mouse, finger and keyboard at 320, 390 and 1280, in both designs.
- Escape, the close button and bare map close it. After a key closes it, focus returns to the landmark.
- Only one card is open at a time, and a business always wins where it overlaps a landmark.
- The founder has approved the 26 stories.
