# Ticket 440: The Listing Map and the Example Logo Pin

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #688 `c2c0a33e` 2026-12-22 (flag off in prod)
**Depends on:** 439.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** covers their S11 and S12 findings.

## Why

A listing page draws its own pin and its own buttons. For Business sells "Your Logo on the Map" and never shows one.

## Scope

1. **Check first.** On staging, look at a real logo pin on a claimed Starter page, on the map and on its listing page. Nobody has seen one on the live site.
2. **Listing map 7A (S11).** Each business shows the mark it has on the main map, in its selected size: gold with a logo, dark with a letter, or a larger dot. Other places on the same map turn dark.
3. **Buttons.** Zoom and directions match the main map, and Ask Cue stays off the map credit.
4. **For Business 8A (S12).** A large logo pin sits beside "Your Logo on the Map", marked as an example.

## Code Facts (main at be399efe)

- `components/entity-page/`: `EntityLocationMap`, `LocationMapCanvas`, `EntityAtAGlance`, `chapters/parts.tsx`.
- Who gets a logo pin is decided by `hasLogoPin()`: claimed, and on a paid plan. The benefit on `app/(public)/for-business/page.tsx` is already tagged `plan: 'starter'`, but its text says only "once your page is claimed". Keep the plan tag in view beside the example pin.

## Build Rules

From the plan: 2, 6, 9–12, 16, 17.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- One business shows the same mark on the map and on its own page, in all three kinds.
- The example pin is labelled as an example, uses no real business's logo without its OK, and says which plan includes it.
- Listings with several locations still show them all.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
- `entity-location-map` and `multi-location` tests pass.

## As Built (2026-12-22)

- **The logo pin check.** Uploaded logos draw correctly on the gold pin on staging, on the main map and on the listing page. The staging pages used are Verified; nobody has a claimed-only Starter page with a logo there, and the rule (`hasLogoPin()`) treats both the same.
- **One mark in both places.** `lib/map/listingMark.ts` works out a listing's mark by the main map feed's rules, and both maps draw it with the same code (`pinBody()` in `components/map/photoPin.ts`). Gold with a logo, dark with a letter, or a larger dot. Its other places are small dark dots.
- **Buttons.** Zoom is the main map's own stack, and Open in Maps is a 44px pill. The map is a little taller so the pill never sits on the main pin.
- **Map credit.** Bottom left under Open in Maps, always open, on white. Board 7A had it at the right, where Ask Cue floats.
- **Pages in chapters.** Their own link and picture styles hid the words in Open in Maps (they do on main today). Fixed with the flag on.
- **Main map, found on the way.** A neighbour's pin could sit on top of the open preview card and its Directions button. The card now stays on top, and pins stay under the map's own buttons.
- **For Business.** A gold pin with a plain shop icon on a picture of our own map, labelled "Example Pin · Starter and Up", under "Your Logo on the Map". The picture is a still, so the page loads no map.
- **Not checked:** a real phone, a screen reader.
- **After Creative's check:** picking a business on a phone now brings its card to the front of the strip (438 left it where it was), and a mark the keyboard lands on slides fully into view.
