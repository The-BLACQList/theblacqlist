# Ticket 335: Ask Cue on the Map

**Status:** Merged #484 `8000e1cd` 2026-12-08 (founder "merge both", in the freeze). Code only, no migration.

## Why

The founder on 8 Dec (D0), before the coming-soon gate opens: "On the map page, I want the Ask Cue button to sit beside, to the left of the location button. When a user asks cue and is on the map, the map page should move, act with cue's search."

Founder picks:

- **Map action:** move to Cue's businesses and show only them, with a Show All chip that brings everything back.
- **Phone:** Cue covers the screen, so it stays open; a See on Map button under the answer closes it onto the map, which has already moved.

The Calm Map rules (244) still hold: no new markers, badges or labels on the map. The chip goes in the filter row.

## What Changes

| Where | Change |
|---|---|
| `components/assistant/Assistant.tsx` | On /map at `lg`+ the Ask Cue button is `lg:bottom-8 lg:right-[68px]`: its bottom lines up with the location button and it sits 8px to the left (16 + 44 + 8). `md:bottom-48` stays for md–lg, where the map uses the phone layout. The phone sheet passes See on Map to the newest answer the map is showing. |
| `components/assistant/AssistantAnswer.tsx` | Optional gold **See on Map** button after Cue's text. Tapping it closes Cue. |
| `lib/map/cuePicks.ts` (new) | `cueMapPicks(reply, listings)`: the businesses in Cue's answer that have a pin, in Cue's order. Matches come first; Related Businesses are used only when there are no matches. Stopped, fallback or card-less answers give none. |
| `lib/assistant/mapBridge.ts` (new) | Memory-only store `{ turnId, count }` that the map writes and the Cue sheet reads. The map clears it when it leaves, so See on Map never shows on another page. |
| `lib/map/types.ts`, `lib/map/filterListings.ts` | New `MapFilters.ids` (Cue's picks, null = off). While set, only those listings show. It counts as a filter, so the Filters badge and Clear All include it. |
| `components/map/MapExplore.tsx` | A new Cue answer with pinned businesses clears other filters and the city, shows only Cue's picks, and fits the map around them (street zoom 13 at most, like a card tap; no animation with reduced motion). On a computer the padding keeps the picks clear of the open Cue panel. A screen-reader status line says how many businesses show. Answers given before the map opened are ignored. |
| `components/map/MapFilterControls.tsx` | A **Show All** chip leads the chip row while Cue's picks show (computer panel and phone bar). Tapping it shows every business again and leaves the view where it is. |
| `tests/map-ask-cue-335.test.ts` (new) | Picks, filter and wiring. |
| `docs/blacqlist/tickets/334-hero-monogram-column.md` + index | Status: Merged #483 `1663fc3b` (standing order: fold into the next real PR). 333 was already folded in by #483. |

## Checks

- `npx tsc --noEmit`, eslint on the changed files, and Vitest (new test + map-near-me, map-popup, creator-crafts-326, discover-tabs, cue: 142 pass).
- Local dev against staging with Cue's mock answers, Playwright at 1440×900 and 390×844:
  - Computer: Ask Cue sits 8px left of the location button with the bottoms lined up, clear of the zoom buttons. "barbers in Atlanta" → the map narrows to the one barber with a pin, the Show All chip and Filters badge appear, and Show All brings every business back.
  - Phone: the button position is unchanged above the sheet. The same ask → See on Map under the answer → the sheet closes onto the framed pick → Show All works.
  - "what is Cue?" (no businesses) → the map doesn't move, no chip, no button.
  - Ask on /search, then go to /map → the map opens normally.

## Left As Is

- Cue's businesses without a pin (online-only) stay in the chat; the map shows the ones it can.
- The phone layout of the Ask Cue button (above the card sheet) is unchanged.
