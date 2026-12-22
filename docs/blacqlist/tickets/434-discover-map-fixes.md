# Ticket 434: Discover and Map Fixes With No Pick, and the Flag

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #682 `efed8eaf` 2026-12-22 (flag off in prod)
**Depends on:** nothing.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** covers their B3, B5, S5, S8 and S10 findings.

## Why

These are plain fixes. None of them depended on a founder pick, and the flag has to exist before the other six tickets.

## Scope

1. **The flag.** Add `discoverRefresh: 'FEATURE_DISCOVER_REFRESH'` to `lib/env.ts` with the default rule (on in Preview, off in Production).
2. **No-results link (B3).** The map link gets an underline and Amber text, and reads "Open the Map".
3. **Zoom on phones (B5).** Plus and minus show on phones too, 44px each. They clear the sheet, the map credit and Ask Cue, including on short screens (285).
4. **Text (S5).** Tags, badges and pills on Discover and the map are 12px or more, and no weight is above 600.
5. **Gold on light (S8).** The selected card in the map list gets an Ink border. The focus ring on pins turns white and black. Yellow hovers on these pages go.
6. **How You Get It (S10).** The choices get checkboxes like the rows below them in the filter sheet.
7. **Copy.** "View page" becomes "View Page" in the map preview. "Comes to you" becomes "Comes to You".

## Code Facts (main at be399efe)

- No-results link: `components/discovery/SearchAssist.tsx`. The tour has its own "Open the map" button in `lib/tour/targets.ts`; leave it alone.
- `components/map/MapControls.tsx` is desktop only today.
- Preview button text: `components/map/popupContent.ts`.
- "Comes to you" is in `EntityCard.tsx` and `TemplateInfoRail.tsx`. The second is a listing page and has to change with the first, or the two disagree. `tests/location-type-labels.test.ts` covers these labels.
- How You Get It: `components/discovery/FacetSidebar.tsx`.

## Build Rules

From the plan: 4, 6, 9–12, 17, 18.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- The no-results link can be told apart without color.
- Zoom works by touch and by keyboard at 320 and 390, and covers nothing.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
- The map, Discover and `quick-fixes-371` tests pass, updated only where the copy changed.

## As Built (2026-12-22)

- **Flag:** pages read `isFeatureEnabled('discoverRefresh')` on the server and pass `refresh` down (default false). CSS-only rules sit under `[data-discover='new']`, an attribute that is only there when the flag is on. `/map` is static, so its flag is fixed at build time: turning it on in Production needs a redeploy.
- **Phone zoom:** `MapPhoneControls` in `MapControls.tsx`, top right, Near Me and then a 44px plus and minus. The pair hides while the sheet is open.
- **Selected card on the map:** a 3px Ink ring drawn inside the card, so the scroller does not cut it off.
- **Save button:** `SaveIconButton` has its own `refresh` prop, because `save-controls` tests do not let callers restyle it.
- **Also raised to 44px or 12px, beyond the list above:** card tags, the sort menu, Where to Buy rows, the ZIP box and Go, the filter sheet's Close, the city breadcrumb and the map's city select. "See in List", "Show All" and "How Ranking Works" are underlined.
- **Left under 44px on purpose:** the business name on a card (the 44px View Page button beside it opens the same page), "Open the Map" inside a sentence, and the map credit links and toggle.
- **No-results line:** reads "Or browse by area. Open the Map". The old "every business at once" was not true: the map leaves out listings with no location (Creative check, 22 Dec).
- **Near Me sits above zoom on phones** (below it on desktop), because zoom hides when the sheet opens and Near Me should not move.
- **Not changed:** the home map band and the cards on the home page and in Related.
- **Seen, same on main:** on phones the "Map imagery is taking a while" message sits behind the List pill. Ticket 437 removes the floating pills.
