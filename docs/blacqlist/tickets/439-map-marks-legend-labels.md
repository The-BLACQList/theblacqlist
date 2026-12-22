# Ticket 439: Map Marks, Legend and Labels

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #687 `3ddef619` 2026-12-22 (flag off in prod)
**Depends on:** 434.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** the dark outline on the gold pin holds (13.6:1 on the map); check it over a park and over water.

## Why

Dots nearly vanish on built-up areas, the legend shows a pin nobody has yet and leaves out one that is there, and road numbers look like our groups.

## Scope

1. **Dots (S3).** Dark with a white edge. Landmarks turn white, so gold only means a claimed business with a logo.
2. **Selected (S8).** The pin or dot gets bigger, with a white ring, a thin dark edge and its name beside it.
3. **Legend 5A (S2).** Only the marks in view, drawn like the marks on the map.
4. **Labels (S9).** Place names get darker and road shields get quieter.
5. **Keyboard (S4).** Groups can be reached and opened. Single dots are reached through the list.
6. **Brand font on labels,** if the map can load the glyphs. Otherwise keep today's font and note it here.

## Code Facts (main at be399efe)

- `components/map/`: `mapStyle.ts` (SAND colors and labels), `photoPin.ts`, `usePinMarkers.ts`, `MapLegend.tsx`. Pin CSS is `.blacq-pin*` in `app/globals.css`.
- The name beside a selected pin shows on phones only today.
- The home map band shares the map style. It is out of scope, so check that it doesn't change by accident.
- `tests/map-landmarks.test.ts` covers landmarks.

## Build Rules

From the plan: 1, 2, 4, 6, 10–12, 17.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- Dots reach 3:1 against land, buildings, parks and water.
- The legend matches the marks on screen at country, city and street zoom.
- A keyboard user can open a group, reach a business and get back out.
- Zooming is no slower than on main (`map-zoom-perf`).
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.

## As Built (2026-12-22)

- **Dots.** Solid dark, a white ring and a hairline of dark outside it, so they no longer fade on built-up areas. The dark against land, buildings, parks and water computes to 10.8:1 or better.
- **Landmarks.** A white diamond with a charcoal edge. Gold now only means a claimed business with a logo.
- **Selected.** The pin or dot grows, with a white ring and a thin dark edge. On a phone its name sits beside it, on the left, because the map's buttons run down the right. On a computer the preview card beside the mark names it.
- **Legend.** Only the marks in view, drawn as the map draws them: a gold pin when a logo pin is in view, a dark pin when a plain one is. Computers only, as before.
- **Labels.** Inter for names and Jost for the counts in groups. The site serves the letters itself from `public/map-fonts` (`scripts/build-map-glyphs.mjs` makes them). Italics and other alphabets stay in the host's Noto. Nothing on the map is under 12px. Road numbers sit in a small quiet sign.
- **Keyboard.** Each group in view is a button, in reading order. Enter opens it and moves to the first pin or group inside, or to the list when there are only dots. Escape goes back to the view before. Escape on a preview card closes it and returns to its pin.
- **Fingers.** A tap within 22px of a dot or group now picks it. A dot is 13px across.
- **Zoom.** Against ticket 438, where the map is the same size, the new marks cost nothing measurable (best of 7 rounds: 2,524 ms then 2,542 ms of browser work). Against main it is about 15% more work (2,150 ms then 2,501 ms), because ticket 438 made the computer map much bigger. Measured on a local build without a graphics card, so check the feel on a real phone.
- **Font files skip the sign-in check** in `proxy.ts`, as images do.
- **Not checked:** a real phone, a screen reader.
