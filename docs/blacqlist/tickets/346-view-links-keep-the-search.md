# Ticket 346: Links Between the List and the Map Keep the Search

**Status:** Merged #494 `6abe21eb` (2026-12-10). Code only, no migration.

## Why

The founder's pick on 10 Dec was "One search, two views": moving between Discover and the Map keeps the whole search (plan: tickets 344–352). Today the two links between them drop it:

- On a thin Discover search, "Open the map" went to a bare `/map`.
- When the map can't load, "Browse on Discover Instead" went to a bare `/discover`, even with a city picked.

This ticket adds the one helper every link between the views will use (the List | Map switch and the phone pill too, first planned as 350 and 351 and built in 347) and points the two existing links at it.

## What Changes

| Where | Change |
|---|---|
| `lib/listings/viewHref.ts` (new) | `mapHref(query, citySlug?)` and `listHref(query)`. Everything in the search travels: words, tab, sort, every filter, Near Me. `page` and `focus` stay behind (a place in one view), as do empty values. The city moves between Discover's path (`/discover/atlanta-ga`) and the map's `?city=atlanta-ga`; the slugs are the same. On a city page its own slug wins. The map's `all` and anything that isn't a slug never become a path. |
| `components/discovery/SearchAssist.tsx` | Takes `mapHref`; both "Open the map" links use it (default `/map`). |
| Discover index, city page, Search | Pass `mapHref(params)` (city page: `mapHref(params, city.slug)`). |
| `components/map/MapResultsList.tsx`, `lib/map/types.ts`, `MapExplore.tsx` | "Browse on Discover Instead" uses `discoverHref = listHref(window.location.search)`, so a picked city lands on that city's Discover page. |
| `tests/view-href.test.ts` (new) | Every Discover key round-trips; the city moves path ↔ query; page/focus/empty dropped; bad slugs; repeated keys; encoding; call sites. |
| `docs/blacqlist/tickets/345-…` + index | Status: Merged #493 `91be0f6b`. |

## Left As Is

- The map still reads only `?city=` until 347, so for now a carried search opens the map on its city only. Nothing looks different on either page.

## Checks

- `npx tsc --noEmit` clean. ESLint clean on the changed files. Vitest: full suite passes.
- **Preview:** a thin search on Discover (e.g. `/discover/atlanta-ga?q=zzz`) links to `/map?q=zzz&city=atlanta-ga`.
- **After merge:** prod `/api/health/flows` 5/5.
