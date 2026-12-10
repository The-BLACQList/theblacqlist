# Ticket 352: See on Map From a Discover Card

**Status:** DONE. Merged #501 `82a7b08f` 2026-12-10 (founder "merge 352"), prod OK: flows 5/5, 0 error logs. Code only, no migration.

## Why

The last ticket of the founder's 10 Dec pick, "One search, two views" (plan: tickets 344–352). The List | Map switch carries the whole search, but a shopper looking at one card had no way to see where that business is without finding its pin by hand.

## What Shows

- **On Discover, a city page and Cue's search page:** each card with a map pin gets a small "See on Map" link at the right of its location line. Cards with no pin (online, service area, not yet placed) don't get one. Job cards don't either.
- **The link:** the map with the same search (`mapHref`) plus `focus=<id>`. Cue's picks (`cue=`) travel too.
- **On the map:** once the pins load, that pin opens the way a pin tap does: on a computer the map eases in (zoom 13 or closer) and the card pops up; on a phone the sheet shows the card and the pin sits in the strip above it. Then `focus` leaves the address (`replaceState`), so Back, Share and the List switch show the search, not one business. A business that isn't on the map leaves the map on the search.
- **Back to the map:** the map keeps its camera in sessionStorage (this tab only) beside its address. Back or Forward to that same address opens where you left it, so card → business page → Back lands on the same view; the city, Near Me and Cue's picks don't move it off. Any other visit opens as before.
- **Calm Map:** no new pin mark, badge or number. The pin uses the existing selected state.

## Files

- `lib/listings/viewHref.ts`: `focusHref(mapViewHref, id)`.
- `components/entities/EntityCard.tsx`: `mapHref` prop, the link (`data-see-on-map`, label "See on Map: <name>", 44px tap area via an ::after box).
- `components/discovery/DiscoveryGrid.tsx`: `mapViewHref` prop; only cards with `lat`/`lng` get the link.
- `app/(public)/discover/(index)/page.tsx`, `app/(public)/discover/[citySlug]/page.tsx`, `app/(public)/search/page.tsx`: pass the page's map link to both grids (results and Cue's picks).
- `lib/map/cameraMemory.ts` (new): the saved camera, keyed by address without `focus`; `cameBack` (a popstate to this address in the last 30 s, or a whole-page Back).
- `components/map/MapExplore.tsx`: opens `focus`, drops it, saves the camera on each move and address change, opens on the saved camera after Back.
- `components/map/MapBottomSheet.tsx`: the phone's card strip centres the chosen card again whenever the cards in view change, not only when the pin is chosen. See on Map picks the pin before the camera gets there, and cards joining on the way used to leave the strip on another card.

## Tests

- `tests/see-on-map-352.test.ts`: `focusHref`, `cameraAddress`, `parseCamera`, `cameBack`, and the wiring on the card, grid, three pages and map.
- Preview: a card's See on Map opens the pin (computer and phone), `focus` leaves the address, business page → Back keeps the camera, cards without a pin have no link.
