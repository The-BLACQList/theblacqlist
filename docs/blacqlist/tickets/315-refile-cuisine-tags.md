# Ticket 315: Re-file Listings and Cuisine Tags

**Status:** Applied 2026-12-03 (founder approved the pre-marked sheet, "yes, approve the sheet as marked"). Re-file run on staging (57 moves, 346 Cuisine tags, run `315-8ac38c210466`) then prod (53 moves, 300 tags on 218 listings, run `315-7417d06512fc`); prod has 0 published non-job listings on a group and 0 on retired categories. Founder added one move: Wadada Healthy Market & Juice Bar → Grocery & Markets (a listing holds one category). Guard migration `20261215000000` live on staging + prod (staging test: a move onto a group is refused). Re-embed: no manual run needed; the daily embeddings cron (07:00 UTC) re-embeds every listing whose text changed (776 pending on prod after 317's place-text change, under its 1,000 limit).

## Why

Founder 2026-12-03: every listing belongs on a subcategory, not on a group like "Food & Dining", and Food & Dining listings get the new Cuisine values (ticket 313 made the group and its 15 values).

Ticket 313 reshaped the tree. That left three problems:

- Staging has 58 published listings still on a group.
- Some listings sit in the wrong group: Papa Rozier Farms (body care) is under Beauty & Grooming, the wineries Boyd Cru and Chapelton are on a farm category, and five law and finance firms are on the Legal & Financial group.
- The launch corpus (`scripts/data/listings-*.json`) had 230 rows on a group.

Ticket 314 stops the app from publishing onto a group. This ticket moves what is already there, and then adds the same rule to the database.

## What Changed

| Where | Change |
| --- | --- |
| `lib/listings/refileAudit.ts` (new) | `auditListing`: reads a listing's own words against the tree after 313 (`supabase/seed.sql`) and suggests a subcategory, either within its group or in another group. A move to another group needs a hit in the name or tagline and a clear lead. Generic words ("black", "family", "studio", "art", "it"…, `AUDIT_WEAK_TERMS`) don't count on their own. **High** means: no tie, the current category doesn't match, at least two words matched, at least one in the name or tagline, and a lead of 2 or more. Everything else is **low**. `suggestCuisines`: the 15 Cuisine values from their own word lists. "African American-owned" is read as ownership, not cuisine. |
| `lib/listings/refilePlan.ts` (new) | Writes the CSV sheets: low rows first, APPLY filled in only on high rows. `planRefile` checks every APPLY row before any SQL exists. It refuses a target that is a group, retired or unknown; a bad id; a listing marked for two places; and a value that isn't a Cuisine value. `emitApplySql` writes one transaction that does four things. It refuses to run again for the same run id. It stops if any listing has moved since the export (drift). It logs moves and tags to `admin_audit_log` (`ops_refile_apply`). It adds tags with `ON CONFLICT DO NOTHING`. `emitRollbackSql` undoes only what that run logged, leaves alone any listing an owner moved since, and refuses to run twice. |
| `scripts/ops/sql/refile-export.sql` (new) | Read-only export of every published, non-job listing with its category, group and current cuisines. |
| `scripts/ops/suggest-subcategories.ts` | New flags. `--audit` and `--cuisine` write `refile-audit-<date>.csv` / `refile-cuisine-<date>.csv`. `--from-json=<export>` works offline. `--print-export-sql` prints the export query. `--out=<dir>` sets where the CSVs go. Ticket 170's mode is unchanged. |
| `scripts/ops/apply-subcategories.ts` | Reads the 315 sheets by their header and won't mix them with a 170 sheet. Dry run is the default. `--emit-sql=<file>` writes the apply file and `<file>-rollback.sql` and touches no database. `--apply --yes` with `DATABASE_URL` writes the rollback file first, then runs. `--rollback-run=<run id>` undoes a run. |
| `scripts/ops/embed-listings.ts` | `--ids-from=<csv>` (can be repeated) re-embeds only the APPLY rows of the sheets. Moved listings go stale because the embed text includes "Group > Category". |
| `supabase/migrations/20261215000000_listings_on_subcategories.sql` (new) | Trigger `listings_on_subcategory_guard`. A non-job listing that is published or pending (in review) can't be inserted onto a group, or updated onto one through `status` or `category_id`. Rows already there are left alone. Other edits don't fire it. Safe to run twice. Rollback is in the header. |
| `scripts/data/listings-*.json` | All 230 group rows are now on a subcategory (list below). Only `category_slug` changed. |
| `scripts/seed-launch-listings.ts` | Refuses any row on a group. It checks every city file before the first write, exits, and names each row. Each row is checked again as a backstop for runs scoped with `--categories`. |
| `supabase/seeds/001_listings.sql` | All 73 rows were on a group. Each one now uses its corpus subcategory, so a local `db reset` passes the new trigger. |
| `e2e/global-setup.ts`, `e2e/analytics-emission.spec.ts`, `e2e/vendor-storefront.spec.ts` | Fixture listings take the first active subcategory, not the first category. `scripts/add-replacement-listings.ts` now defaults to `restaurants`. |

### Launch Corpus Placements (230 Rows)

- **How placed:** 17 rows kept the audit's high suggestion. The other 213 were placed by hand from their own text. A plain sit-down or takeout food place went to Restaurants.
- **Where they went:**
  - Restaurants 64, Museums & Galleries 22, Clothing Boutiques 10, Bookstores 9, Bars & Lounges 8.
  - 6 each: Cafes & Coffee, Hair Salons, Yoga & Pilates, Gift Shops.
  - 5 each: Bakeries, Fitness Studios, Cultural Organizations, Branding & Brand Strategy, Plant Shops, Beauty Supply & Products.
  - The rest are spread out.
- **High suggestions overruled:**
  - Happy Mango Baby Boutique → Gift Shops (not Eco-Friendly Services)
  - Souk Bohemian → Clothing Boutiques (not Handmade)
  - Loyd Visuals → Commercial Photography (not Photo & Video Booths)
  - All Flavor No Grease → Food Trucks (not Social Media Management)
  - Ubuntu Fine Art → Museums & Galleries (not General Photography)

**Closest honest pick (no subcategory fits exactly):**

| Row | From | Now |
| --- | --- | --- |
| Myavana (AI hair-care platform) | technology | software-development |
| Goodr (food-rescue logistics app) | technology | eco-friendly-services |
| GigEasy (insurtech for gig workers) | technology | insurance |
| Images USA, Liquid Soul, Burrell Communications (multicultural marketing agencies) | social-media-marketing | brand-strategy |
| Happy Mango Baby Boutique (baby and maternity products) | retail-gifts | gift-shops |
| JB's Record Lounge, Crates ATL (record stores) | arts-culture, retail-gifts | gift-shops |
| Lucyja Hygge (metaphysical shop, Reiki) | spiritual-community | gift-shops |
| ILoveBaltimore Personal Tours, Soul of DFW Tours (guided tours) | events-entertainment, travel-transportation | travel-agencies |
| DUPP and SWAT (creative studio, shop and event space) | arts-culture | visual-art-illustration |
| ASÉ Wrestling (pro wrestling shows) | events-entertainment | theater-performing-arts |
| Note and Accord (perfumery) | beauty-grooming | beauty-supply |
| CitySwing (indoor golf studio) | events-entertainment | fitness-studios |

**Cuisine tags are not in the corpus.** The seeder has no `listing_attributes` path, so launch rows get Cuisine through the staging/prod cuisine sheet, not from the JSON.

## Run Order

Every database step needs the founder's OK. Do staging first, then prod.

1. Apply the 313 migration (`20261213000000_category_reshape.sql`).
2. Apply the 317 migration (`20261214000000_search_match_first.sql`, branch `feat/317-search-cleanup`).
3. Export:

   ```
   npx tsx scripts/ops/suggest-subcategories.ts --print-export-sql > export.sql
   supabase db query --linked --project-ref <ref> -o json "$(cat export.sql)" > export.json
   ```

4. Write the sheets:

   ```
   npx tsx scripts/ops/suggest-subcategories.ts --audit --from-json=export.json --out=<dir>
   npx tsx scripts/ops/suggest-subcategories.ts --cuisine --from-json=export.json --out=<dir>
   ```

5. The founder marks the sheets: APPLY or SKIP in DECISION. On a low row, type a slug into `suggested_slug` / `suggested_cuisine` if needed.
6. `npx tsx scripts/ops/apply-subcategories.ts <audit.csv> <cuisine.csv> --emit-sql=<dir>/refile-<ref>.sql`. This writes the apply file and its rollback.
7. Apply on staging: run the file, or use `--apply --yes` with `DATABASE_URL`.
8. Check:
   - The migration header's count query returns 0 (or only rows the founder skipped).
   - Spot-check pages and the search.
9. Apply on prod (steps 3–8 against the prod export; the run id differs).
10. Apply the 315 migration on each database. Any rollback must run **before** this step.
11. Re-embed: `npx tsx scripts/ops/embed-listings.ts --ids-from=<audit.csv> --ids-from=<cuisine.csv>`.

## Staging Dry Run (2026-12-03, read-only export of `fmbohsloskqbmlwbzpjm`)

- **Export:** 965 published non-job listings.
- **Audit sheet (80 rows):**
  - 58 on a group (21 of these with no suggestion), 33 moves to another group, 11 within a group.
  - 21 high (APPLY), 59 low.
  - Results for the named cases:
    - Boyd Cru and Chapelton → Wine, Beer & Spirits (high).
    - Merritt, Sneed and Embry → Law & Legal Services (high).
    - Slauson → Financial Planning (low).
    - Maltbia Agency → Insurance (low, tie).
    - Papa Rozier Farms is low.
- **Cuisine sheet:**
  - 366 Food & Dining listings, 527 rows.
  - 329 high (APPLY), 104 low, 94 listings with nothing suggested.
- **Emitted SQL** (not run): 21 moves, 329 tags, run id `315-9f4c31dfd251`.
- The sheets were not committed.

**Founder decisions:**

- Mark the low rows in both sheets.
- 16 E2E test leftovers on staging are published on a group: E2E Analytics Fixture ×6, Plain ×3, Selling ×3, Starter Seller ×2, Vendor Fixture ×2. Either SKIP them, or clean them up before the migration.
- 94 Food & Dining listings got no cuisine suggestion: tag them by hand, or leave them.
- Check the closest-honest corpus picks above. Record stores and tours have no subcategory of their own.

**Tests:**

- `tests/refile-audit.test.ts` (15) covers:
  - the target tree
  - a group row moved to a subcategory
  - a law firm, and a winery moved to another group
  - a listing left where it is
  - a no-words row
  - the weak words
  - the 15 values
  - the ownership phrase
  - values already carried
  - a low row when one word is in the description only
  - `isFoodDining`
  - reading the export
- `tests/refile-plan.test.ts` (11) covers:
  - sheet order and APPLY
  - cuisine rows
  - CSV quoting
  - APPLY/MOVE/SKIP
  - the six refusals
  - double moves
  - split cuisine slugs
  - run id stability
  - the SQL guards
  - comment escaping
  - the rollback guards
- `tests/migrations/listings-on-subcategories.test.ts` (6, Postgres 14) covers:
  - the trigger refuses and allows the right rows
  - a legacy row can be edited but not re-published
  - safe to run twice
  - the emitted SQL: apply, second run refused, rollback leaves an owner's move alone, rollback twice refused
  - drift, a bad target or a bad value write nothing
  - rollback is refused after the migration
- `tests/category-reshape-313.test.ts`:
  - The cap on corpus rows on a group is now 0.
  - New check: every city stays at or above `minPublished` (Atlanta 150).
- Also run: `subcategory-suggest`, `subcategory-apply-plan`.

## Left As Is

- `supabase/seeds/002*.sql` (legacy, not in `config.toml`'s seed list) still name groups.
- `tests/fixtures/cue.ts` uses group categories in memory only.
- `e2e/discovery-pages.spec.ts` still opens the group page `/atlanta-ga/food-dining`. That is a page, not a filing.
- Job listings stay on groups by design. The trigger skips them.
- Drafts and other unpublished rows on a group are left for 314's category requests.
