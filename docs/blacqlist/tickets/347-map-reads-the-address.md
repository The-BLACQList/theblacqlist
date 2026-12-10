# Ticket 347: The Map Reads and Writes the Address, With a List | Map Switch

**Status:** DONE. Merged #495 `e535018b` 2026-12-10 (founder "merge 347"), prod OK: flows 5/5, 0 error logs. Round 3 folds in 348. Code only, no migration. Tickets 350 (List | Map switch) and 351 (phone pill) are folded in here.

## Why

On 10 Dec the founder picked "One search, two views" for Discover and the Map (plan: tickets 344–352). The links between the views now carry the search (346), but the map only read `?city=` and filtered its pins on the device by its own rules, so the same search showed different results on each page.

Now the map keeps Discover's search in its address and shows exactly the pins Discover would show for it (the ids from `GET /api/map/search`, ticket 345).

**Round 2.** The founder's notes on the first Preview (10 Dec):

1. "I liked the filter as you type. I'd rather keep that."
2. "A Map View visible on the Discover page to easily switch back and forth." The founder wants it on computers and phones, in this Preview.
3. "Make sure Cue is included." The founder picked all three:
   - the switch on Cue's search page;
   - Cue's picks carry across the views;
   - Cue knows the search.

## What Changes

| Where | Change |
|---|---|
| `components/discovery/useFacetParams.ts` | Adds `FacetNavContext`: how a filter change moves to its new address. Discover leaves it unset and still uses `router.push`. The map sets it to `history.pushState`, so the page does not reload and the map canvas is never torn down. |
| `lib/map/urlFilters.ts` (new) | Reads the map's filters from Discover's keys and writes them back. The keys are `q`, `tab`, `open_now`, `trust_tier`, `category`, `lat`/`lng`/`radius` and `cue`. The server query leaves out `city`, `page`, `focus`, `sort` and `cue`, and nothing is asked when only a tab (or `list`) is set. Any filter or tab change lets Cue's picks go. `typedQueryHref` and `cuePicksHref` build the typing and Cue addresses. |
| `components/map/useMapSearch.ts` (new) | Asks `/api/map/search`. A newer search cancels the one still out. The last answer stays while a new one loads. On a failure the map filters on its own and says so. |
| `components/map/MapExplore.tsx` | **Filter as you type:** the pins follow the box at every key, using the device match. After a 300 ms pause `q` goes into the address with `replaceState`, so a word is never a Back step per letter. The server's answer then takes over. An empty box clears `q` at once. Enter writes `q` and runs the place lookup. **Cue:** an answer with picks pushes `cue=` (one Back step), and Show All or Back returns to the search. **Other:** the city picker, Near Me (Discover's `useLocate`), Clear All and the phone pill. |
| `lib/listings/cuePicksParam.ts` (new) | `cue=<id>.<id>…` holds at most 6 listing ids in Cue's order. Anything malformed is ignored. Only ids travel, never the words of the conversation. |
| `lib/listings/viewHref.ts`, `app/api/map/search/route.ts` | `cue` travels between the views. A map opened from `/search` carries `list=search`: its List goes back to `/search`, and the server reads it the way `/search` does (no tabs, every kind). |
| `components/discovery/ViewSwitch.tsx` (new) | List \| Map from `md` up, with the current view marked. Shown in the grid's controls row on Discover, the city pages and `/search`, and in the map panel's heading. |
| `components/discovery/ViewPill.tsx` (new) | The phone switch: a dark pill at the bottom centre, "Map" on the lists and "List" on the map (where it rides on the card sheet). Under 400px wide it steps left, between Report and Ask Cue. Under 360px it shows its icon alone. |
| `components/map/MapBottomSheet.tsx` | The sheet's own "List" button becomes **All Cards**, so a phone never shows two "List" buttons. |
| `lib/listings/query.ts` | `loadListingsByIds` loads Cue's picks in Cue's order. It is published only, keeps the `discover_hold` rule and the jobs rule, and has the grid's levels, chips and saved state. |
| Discover index, city page, `/search`, `DiscoveryGrid.tsx` | With `cue=`, the grid shows Cue's picks under "Cue's Picks · Show All". Show All is the same address without `cue`. Each page passes `viewHref` to the switch and the pill. |
| `lib/assistant/viewPicks.ts` (new), `CueSearchAnswer.tsx`, `lib/map/cuePicks.ts` | On `/search`, Cue's latest answer hands its picks (matched cards first, else related) to the switch and the pill, so Map View shows them as pins. It lives in memory only. |
| `lib/assistant/page.ts` | Cue's page facts add the tab, trust level, "within N mi of the visitor" (never the point), the map or list view, and whether the page shows Cue's earlier picks. Show Only Open Now lets the picks go and stays on the map. |
| `lib/assistant/near.ts`, `ask.ts` | When the address already holds Near Me's `lat`/`lng`, Cue gets them as `near` (rounded to about 100 m, and the server rounds again), so Cue never asks for a location the visitor already gave. |
| `lib/map/filterListings.ts`, `lib/map/types.ts`, `MapFilterControls.tsx` | `searchIds` (the server's answer) and `cueIds`. Businesses · Creators · Events are tabs. Trust Level is a select, as on Discover. |
| `lib/site-tour/steps.ts` | The map step keeps the pill out of its way (`off`). |
| Tests | `map-shared-search` (typing, `cue`, `list`), new `cue-picks-param`, `view-switch`, `cue-page-context`, updated `view-href` and `discover-quick-bar`, and e2e `map-view-switch.spec.ts`. |

## What the Visitor Sees

- **Computer:** List | Map at the top right of the results on Discover, a city page and Cue's search page, and in the map's panel. The search goes with it both ways.
- **Phone:** a dark "Map" pill at the bottom of the lists, and "List" on the map. The card sheet's button reads All Cards.
- **Map search box:** the pins narrow as you type, as before. After a pause the words are in the address, so Back leaves the map rather than stepping through letters.
- **Cue:**
  - Cue's picks on the map show on the list as "Cue's Picks", and the reverse also works. Show All returns to the search.
  - On Cue's search page, Map shows the businesses Cue named.
  - Cue knows the tab, trust level, Near Me distance and view, and uses the Near Me point the visitor already gave.
- **Other:** a plain `/map` opens on Businesses, the same as Discover. Verified+ is now Trust Level.

## Left As Is

- The camera (centre and zoom) stays out of the address: `lat`/`lng` already mean Near Me's origin.
- On the map, the city moves the camera and does not narrow the pins. The search sent to the server leaves the city out.
- The Calm Map gets no new pin marks, badges or numbers.
- The online-only line comes in 349.

## Round 3: One Top Bar (348 Folded In)

Founder 10 Dec: "I love the new switch, but now my eyes get confused switching to a filter system on the map page that doesn't match what I just did on the discover page." Picks: **Same Top Bar** on computers, **Same, Minus Categories** on phones.

- **One header, both views:** the map's top band is Discover's own: the title, the search row with List \| Map at its right end (`SearchRow`), the tabs, the Quick Bar and the chips. Only what sits under it changes: the card grid on Discover, the panel and map on the map.
- **Phones:** the same white band, without the category rows (categories stay in All Filters). A tiny sideways phone (under 640 × 360) keeps the search row alone.
- **The search box** is Discover's `SearchBar` in a controlled mode: the map still filters as you type, and Search still offers Go to a place.
- **The filters** write the address without a page load (`FacetNavContext`); a filter tap lets Cue's picks go, as before.
- **A bare map** asks `GET /api/map/search?only=facets` so the Quick Bar has its counts; the answer also carries the Deals and Order Where Sold flags, since `/map` is a static page.
- **The panel** keeps only the map's own: the count in view, a city picker (it moves the camera), and Cue's Picks · Show All.
- **Gone:** the map's pill tabs, radius chips, Filters popover, city tab row, phone bar and its own search box. Trust Level, category and Near Me radius live in the Quick Bar and All Filters, as on Discover.
- **Switch and pill:** List \| Map shows from `md` on both views; the pill is phones only (`md:hidden`).

## Checks

- `tsc --noEmit` is clean, and ESLint is clean on the changed files. The full Vitest suite passes (371 files, 7,241 tests).
- **Preview:**
  1. Typing narrows the pins, `q` lands after the pause, and one Back leaves the map.
  2. Discover → Map → List keeps the search.
  3. On `/search`, Cue's answer → Map shows `cue=` pins → Show All → List returns to `/search`.
  4. On the map, Ask Cue → List shows Cue's Picks.
  5. At 360×740 and 360×560 the pill overlaps nothing.
- **After merge:** prod `/api/health/flows` 5/5, 0 error logs.
