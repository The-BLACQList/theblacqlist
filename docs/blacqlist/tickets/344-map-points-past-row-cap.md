# Ticket 344: Every Map Pin Past the Row Cap

**Status:** Merged #492 `e65060b2` (2026-12-10). Code only, no migration.

## Why

On 10 Dec the founder asked to blend Discover and the Map: one search, two views (tickets 344–352). While planning it, we found that `/api/map/listings` read every published page in one plain select. The hosted API returns at most 1,000 rows and raises no error when it cuts a result short (ticket 278). The read takes every published row before it drops the ones with no coordinates, so once The BLACQList passes 1,000 published pages the map would start losing pins without a word. Prod has 669 pins today.

The blend makes the map show the same results as Discover, so the map's points must be complete, and jobs must follow the same rule as the grid.

## What Changes

| Where | Change |
|---|---|
| `app/api/map/listings/route.ts` | The read goes through `readAllRows` (`lib/supabase/read-all.ts`, ticket 278): pages of 1,000 in id order, and any failed page fails the whole read (the map shows its load-failed state, never part of the map). Jobs are left out while `jobsOpen` is off, the same as Discover's grid and counts. Same fields, same cache. |
| `tests/map-listings-paging.test.ts` (new) | Runs the real route against a stand-in API capped at 1,000 rows: 669 / 1,000 / 1,001 / 2,345 pins all come back; rows with no coordinates still drop on any page; a later failed page gives 500; jobs off then on. Five of the seven fail on the old route. |
| `docs/blacqlist/tickets/343-…` + index | Status: Merged #491 `916368fb`. |

## Left As Is

- The map still loads every pin once and filters on the device. Ticket 345 adds the server search the map will use to show the same results as Discover.
