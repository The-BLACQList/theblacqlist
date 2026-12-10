# Ticket 345: One Search for the List and the Map

**Status:** Merged #493 `91be0f6b` (2026-12-10). Code only, no migration. Nothing visible changes yet; the map starts using this in 347.

## Why

On 10 Dec the founder asked to blend Discover and the Map, and picked "One search, two views": the same words, tab, filters, city and Near Me on both pages, with a List | Map switch between them (plan: tickets 344–352).

Today the map filters its cached pins on the device. Those pins carry no search index, typo matching, rescue, attributes, price or deals, so a copy of Discover's filters on the device would drift from Discover's counts. Instead the server answers **which listings Discover would show** for a URL, and the map shows only those pins, the way it already shows Cue's picks.

## What Changes

| Where | Change |
|---|---|
| `lib/listings/query.ts` | `searchArgs(params)`: the search words (`stripFillerPhrases(withTechIt(q))`) and every filter, as `resolveFacetParams` takes them, pulled out of `queryListings` unchanged. `isDeepFilter(resolved)`: the filters the fallback query cannot answer (levels, partners, deals, order-on, sold-near, attributes, price, Open Now, Near Me radius), pulled out the same way. |
| `lib/listings/query.ts` | `matchListingIds(params)`: every matching id in Discover's order, read 1,000 at a time (the API's row cap) up to 5,000, with the full total. Same rules as the grid: an unknown slug answers 0 without searching; with the search down it falls back to the old query only when no deep filter is on, otherwise it says the filters are unavailable (never a wider answer); a search with under 3 results runs the same rescue; filter counts are counted again after a rescue. |
| `app/api/map/search/route.ts` (new) | `GET /api/map/search?<Discover's own params>` → `{ ids, total, understood?, radiusUnavailable?, filtersUnavailable?, groups, counts, categories, cities }`. Reads params with `parseDiscoverParams` (tabs on, so a bare call is the Businesses tab, as on Discover). Shared cache `s-maxage=300, stale-while-revalidate=900`; `private, no-store` when the call carries a visitor's position (`lat`) or the search is down. 120 calls a minute per IP. |
| `lib/security/rate-limit.ts` | New bucket `map_search`. |
| `tests/map-search-345.test.ts`, `tests/map-search-route-345.test.ts` (new) | Paging at 0/24/763/1,000/1,001/2,345 matches with no ask over 1,000; the 5,000 stop; unknown slug; fallback vs unavailable; rescue + recount; both functions build from `searchArgs`/`isDeepFilter`/`runRescue`; params parsed like Discover; cache headers; 429. |
| `tests/discover-filter-forwarding.test.ts` | Reads the deep-filter list from `isDeepFilter`. |
| `docs/blacqlist/tickets/344-…` + index | Status: Merged #492 `e65060b2`. |

## Left As Is

- The grid's results are unchanged: `queryListings` builds the same arguments and makes the same checks, only through the two helpers.
- An off-tab row (say an event under a business category) can be in the ids, as in the grid's raw search; the grid drops it when it loads cards, and the map will drop it by kind in 347.

## Checks

- `npx tsc --noEmit` clean. ESLint clean on the changed files. Vitest: full suite passes.
- **Preview** (`vercel curl`): `?q=hair&open_now=1` gives the same total as Discover's results line for that URL; a second bare call is a cache HIT; a `lat` call is `no-store`; `?city=nope` gives 0.
- **After merge:** prod `/api/health/flows` 5/5.
