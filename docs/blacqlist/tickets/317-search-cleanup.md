# Ticket 317: Search Clean-Up

**Status:** Merged #462 (`267888a`) 2026-12-03, founder "yes 1, 2, 3". Migration `20261214000000_search_match_first.sql` applied on staging, then prod, 2026-12-03, after 313's (prod: "cafe" finds Café, exact names rank first). Prod deploy success; `/api/health` 200.

## Why

Founder 2026-12-03: BEST MATCH FIRST. "Ordering by match band first: exact name 40, name starts with query 30, name/tagline/category words 20, description/place 10, typo similarity below; inside a band ts_rank, then featured / activity_score / tier as tie-breakers only."

Before this ticket:

- Featured, activity and plan sat above ts_rank, so a busier or paid page could beat a closer match. Typing a business's whole name did not always put it first.
- The second search ("Showing results for …") only ran when the typed search found nothing. One or two weak matches meant no help.
- Typos like "barbr" never reached the category.
- "near me", "nearby" and "open now" were searched as words.
- "cafe" missed "Café". "metro" matched every page with a city. "LA" alone matched every Los Angeles and Louisiana page.
- Held pages and closed jobs were dropped after the count, so "Showing 24 of 31" could promise rows that never came.
- Rescued searches were not logged.

## What Changed

| Where | Change |
| --- | --- |
| `supabase/migrations/20261214000000_search_match_first.sql` | Match bands 40/30/20/10/typo, then ts_rank, then featured / activity / plan. `unaccent` (IMMUTABLE wrapper `search_unaccent`). `metro` out of the place words. Cuisine values (313's `cuisine` group) join the document at weight B, with a re-index trigger on `listing_attributes`. A lone two-letter state code skips place words. `discover_hold` rows and (when the app asks) jobs leave both RPCs, through a new last argument `p_include_jobs boolean DEFAULT true`. Full `search_vector` rebuild at the end. |
| `lib/listings/facets.ts` | Sends `p_include_jobs: false` while jobs are closed (left out when open). If the database does not know the argument yet (PGRST202), retries once without it. |
| `lib/search/rescue.ts`, `lib/search/rescueCategories.ts` (new) | Rescue when the search as typed finds fewer than 3. Tries the understood form first, then a typo-to-category match (`matchCategories`, category plus the other words, then the category alone). Rescued rows follow the typed ones with no repeats; page 2 continues page 1. A category picked in the filters is never overridden. |
| `lib/search/understand.ts` | `stripFillerPhrases`: drops "near me", "nearby", "near by" and "open now" (not inside quotes). |
| `lib/listings/query.ts`, `lib/services/search.ts` | Both use `withTechIt`, filler stripping and the same rescue. Totals come from the SQL, which now excludes held pages and closed jobs. |
| `components/discovery/UnderstoodNote.tsx` (new) | One note on `/search`, `/discover` and `/discover/[citySlug]`. |
| `lib/search/zeroResultLog.ts`, `app/(public)/search/page.tsx` | Logs zero-result and rescued searches. `result_count` = found as typed; `filters` gets `rescued`, `shown` and `rescue_category`. No new columns. |
| `lib/listings/showing.ts`, `components/discovery/DiscoveryGrid.tsx` | "Showing X of Y": X = earlier pages plus the non-sponsored cards on this page, never above Y. |
| `app/(public)/how-ranking-works/page.tsx` | Ranking copy matches the new order. |
| `tests/fixtures/grid-relevance-evals.ts`, `scripts/eval/grid-relevance.ts` | 40-case grid eval (founder's 30 queries, 5 more, 5 exact staging names), read-only. |

**What a visitor sees:**

- Found nothing as typed: "Nothing matched every word, so here are results for “X”." (or "… here are results in {Category}.")
- Found 1 or 2: "Only 1 business matched every word, so results for “X” follow." (or "… so more in {Category} follow.")
- Typing a business's whole name puts it first.

## Eval

Run: `EVAL_SUPABASE_URL=… EVAL_SUPABASE_ANON_KEY=… npx tsx --tsconfig scripts/eval/tsconfig.json scripts/eval/grid-relevance.ts`. Prints the target project ref first and refuses prod without `--allow-prod`. A case passes when a top-3 card is in the expected category (or its parent), or the named business is first.

Baseline 2026-12-03, staging, this branch's app code on the database before 313 and 317: **32/40 (80%)**. Failures:

- `funeral home`, `doula`, `tattoo`, `roofing`, `coworking`: the categories do not exist until 313.
- `plumber near me`: `plumbing` has no listings on staging (handymen come back).
- `CPA`: the three CPA firms are filed under `tax-services`, not `accounting-tax-preparation`.
- `Atlanta Sound Studios`: second behind Patchwerk Recording Studios. The exact-name band (this migration) fixes it.

Re-run after both migrations reach staging.

## Tests

- `tests/migrations/search-match-first.test.ts` (9, local Postgres): exact name first over a busier paid page, held pages and closed jobs out of rows and counts, accents, metro, lone state code, cuisine re-index, browse order unchanged, "or" in any case, safe to run twice.
- `tests/search-rescue.test.ts` (new): threshold, typos to category, plans, merge with no repeats, page 2, note copy, filler stripping, "Showing X of Y".
- `tests/search-understand.test.ts`: "never runs a second search when the first found something" is now "… found three or more" (founder: rescue below 3). New: 1 typed match plus the understood form; "plumber near me".
- `tests/discover-type-relevance.test.ts`: type-fallback tests pin `p_include_jobs: null` so they test only the type keys; 4 new tests for the jobs fallback.
- `tests/zero-result-log.test.ts`: rescued search logged with `result_count` 1 and the rescue filters; 3 found, no rescue, not logged.
- `tests/search-basic-answer.test.ts`, `tests/search-evals.test.ts`: mocks gain `literalTotal: 0` (type only).
- `tests/how-ranking-works.test.ts`: copy and migration name.

## Left As Is

- The admin zero-result list still reads `result_count = 0`, so rescued searches with 1 or 2 found are logged but not shown there yet.
- `/discover` pages show the note but do not log; only `/search` and the search service log.
- "open now" is dropped, not turned into an hours filter.
- `CPA` filing (`tax-services` vs `accounting-tax-preparation`) and empty `plumbing` on staging are data, not search.
- Deploy order: apply the migration before the app deploy. The old app works on the new database (`p_include_jobs` defaults to true); the new app on the old database retries once per call without the argument.
