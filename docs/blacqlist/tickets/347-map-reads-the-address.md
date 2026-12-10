# Ticket 347: The Map Reads and Writes the Address

**Status:** Open PR. Code only, no migration. Preview goes to the founder before merge.

## Why

On 10 Dec the founder picked "One search, two views" for Discover and the Map (plan: tickets 344–352). The links between the views now carry the search (346), but the map only read `?city=` and filtered its pins on the device by its own rules, so the same search showed different results on each page.

Now the map keeps Discover's search in its address and shows exactly the pins Discover would show for it (the ids from `GET /api/map/search`, ticket 345).

## What Changes

| Where | Change |
|---|---|
| `components/discovery/useFacetParams.ts` | `FacetNavContext`: how a filter change moves to its new address. Discover leaves it unset and still uses `router.push`. The map sets it to `history.pushState`: Next keeps `useSearchParams` in step, the page does not reload, and the map canvas is never torn down. |
| `lib/map/urlFilters.ts` (new) | Reads the map's filters from Discover's keys (`q`, `tab`, `open_now`, `trust_tier`, `category`, `lat`/`lng`/`radius`) and writes them back. Builds the server query without `city`, `page`, `focus` or `sort`, and asks nothing when only a tab is set. Tab links keep the words, city and Near Me, the same as Discover's tabs. |
| `components/map/useMapSearch.ts` (new) | Asks `/api/map/search`. A newer search cancels the one still out. The last answer stays while a new one loads, so the pins don't blink. On a failure the map filters on its own and says so. |
| `lib/map/filterListings.ts`, `lib/map/types.ts` | `ids` becomes `cueIds`. New `searchIds`: while set, the pins are the server's ids, less off-tab rows (the grid drops those too). Verified+ becomes `trustTier`, one level as on Discover. The tab is not counted as a filter. The `NearMe` comment now says the position is in the address, rounded. |
| `components/map/MapExplore.tsx` | Everything comes from the address. The search box writes `q` on Enter, and the place lookup still runs on Enter. Emptying the box clears the search at once. The city picker writes `city=` as a history step and the camera follows the address (Back included). A Discover city outside the 13 tabs frames its own pins. Near Me is Discover's `useLocate`, and the map frames the radius when it changes. Cue's picks win until the search changes, and Show All returns to the search. Clear All clears everything except the tab and the city. The way back to Discover carries the address. |
| `components/map/MapFilterControls.tsx` | Businesses · Creators · Events are tabs: one is always on and they no longer switch off. Trust Level is a select (Any, Claimed, Verified, Certified) beside the category, replacing Verified+. |
| `MapPanel.tsx`, `MapPhoneBar.tsx`, `MapSearchInput.tsx` | The search box types into a draft (`onQuery`) and searches on Enter. |
| Tests | New `tests/map-shared-search.test.ts`. Updated `map-ask-cue-335`, `map-popup` and `view-href` for the renamed fields. |
| `docs/blacqlist/tickets/346-…` + index | Status: Merged #494 `6abe21eb`. |

## What the Visitor Sees

- From Discover's "Open the map", the map shows the same search: the same words, tab and filters, with Near Me's ring.
- Back steps through filter changes on the map, then back to Discover.
- A plain `/map` opens on Businesses only, the same as Discover. It used to show every kind.
- The search box no longer filters as you type. Enter searches, as on Discover.
- Verified+ (Verified or Certified) is now Trust Level, one level at a time, as on Discover.

## Left As Is

- The camera (centre and zoom) stays out of the address: `lat`/`lng` already mean Near Me's origin.
- On the map, the city moves the camera and does not narrow the pins, so panning out still shows the neighbours. The search sent to the server leaves the city out.
- The Quick Bar comes to the map in 348. The online-only line comes in 349. The List | Map switch and the phone pill come in 350–351.

## Checks

- `tsc --noEmit` clean. ESLint clean on changed files. Full Vitest suite passes.
- **Preview:** `/discover?q=hair` → Open the map: the same count. The Creators tab: the address and pins change, and Back returns. Near Me writes rounded `lat`/`lng`/`radius` and draws the ring. Cue's picks show, and Show All returns to the search. Phone short screens are unchanged.
- **After merge:** prod `/api/health/flows` 5/5, 0 error logs.
