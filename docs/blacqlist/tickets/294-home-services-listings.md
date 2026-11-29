# Ticket 294: Black-Owned Home Services Listings

**Status:** Built, PR open. One migration (new subcategory) plus 58 seed rows. Merge, the staging seed and the prod seed each wait for the founder's OK.

## Why

On 2026-11-29 the founder asked for "a comprehensive search and insertion of black owned cleaners, laundry services, home organizers, and home installation specialists (like closets, mounting, landscaping, etc.) definitely in ATL, but across the US as well". Before this ticket the corpus had no listings in these categories.

**Founder picks (2026-11-29):**

- 13 live cities only, no new cities.
- One new subcategory, Laundry & Dry Cleaning. Closets go under Organizing & Staging, TV mounting under Smart Home & Installation, both reached through search words.
- Target about 40 Atlanta + about 10 per other city.
- Strong proof to publish; directory-only evidence comes in as draft.
- Later the same day: add the three Atlanta Instagram leads (drafts).

## What Changed

| #   | Where                                                                                          | Change                                                                                                                                                                                                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `supabase/migrations/20261208000000_laundry_dry_cleaning_subcategory.sql`, `supabase/seed.sql` | New subcategory `laundry-dry-cleaning` under Home & Living (order 9, fixed uuid, `ON CONFLICT (slug) DO NOTHING`). Same pattern as Bath & Body (257).                                                                                                                                     |
| C2  | `lib/search/categoryKeywords.ts`                                                               | Search words for laundry, organizing (closet, pantry, declutter, home staging; never a lone "organizer", which is event planning), smart home (TV mounting, home theater, cameras), handyman (closet install, shelving, furniture assembly) and landscaping (hardscape, irrigation, sod). |
| C3  | `lib/search/understand.ts`                                                                     | Related words: laundromat ↔ laundry ↔ wash and fold; landscaper → landscaping, lawn care.                                                                                                                                                                                                 |
| C4  | `lib/categories/sorting-guide.ts`                                                              | Home guide answer includes Laundry & Dry Cleaning; guide search words for laundry, closet, home organizer, TV mounting, landscaping.                                                                                                                                                      |
| C5  | `lib/listings/jsonLd.ts`                                                                       | Laundry pages use schema.org `DryCleaningOrLaundry`.                                                                                                                                                                                                                                      |
| C6  | `lib/listings/subcategorySuggest.ts`                                                           | `--into=laundry-dry-cleaning` rule for moving existing listings (detergent/soap makers and "money laundering" excluded).                                                                                                                                                                  |
| C7  | `scripts/data/cities.ts`                                                                       | Memphis accepts Mississippi rows as in-metro (Southaven), like New Orleans.                                                                                                                                                                                                               |
| D1  | `scripts/data/listings-*.json` (13 files)                                                      | 58 new rows: 34 published, 24 draft. Every row has `_verified` with sources.                                                                                                                                                                                                              |
| D2  | `docs/blacqlist/data/sourcing/home-services-2026-11-29.md`                                     | Sourcing doc: evidence bar, counts, every row with sources, rows to double-check, research logs with every dropped business.                                                                                                                                                              |

**Tests:** `tests/laundry-category.test.ts` (15): migration and seed row match, guide entry, query routing (laundromat, dry cleaner, wash and fold, house cleaning, maid service, closet organizer, professional organizer, TV mounting, furniture assembly, lawn care), "event organizer" does not route to organizing, `suggestInto` takes a laundromat and excludes a detergent maker.

## Checks (2026-11-29)

- Typecheck clean; vitest 6,297 pass (318 files) with the new corpus.
- Row checker: all keys, category, state, CTA, address rules, `_verified` complete, no duplicates against the corpus or between passes.
- `geocode-dry-run.ts --no-network`: 0 hard failures (the 22 physical rows with no address are all older rows).
- Live geocode of the 9 new street addresses: 9/9 resolve.
- Before merge: 15 rows had hours as day names (`"monday"`) and 5 had free-text `price_range`. Both break a database CHECK, and the seed only warns on a failed hours or details insert, so those rows would have gone live without hours, or without description, address and phone. Fixed to day numbers (0 = Sunday) and `null` (price text moved to the note). `tests/seed-corpus-values.test.ts` now checks day, times, `price_range`, `cta_type` and `founded_year` for every corpus file.

## Not Done Here

- **Quick Mount** (TV mounting): Instagram bio says Black-owned, but no city is known. Not in any city file.
- Volume is under the target (58 vs about 160). The second passes found little under the strict bar; see the sourcing doc.
- Existing listings were not moved into Laundry & Dry Cleaning. Dry-run `suggest-subcategories.ts --into=laundry-dry-cleaning` on staging after the migration.

## Rollout

1. Founder "merge" (GATE-DEPLOY).
2. Staging: apply migration `20261208000000`; `pnpm seed:launch --yes --categories=cleaning-services,laundry-dry-cleaning,organizing-staging,smart-home-installation,landscaping-outdoor,home-repair-renovation`; geocode; embed; spot-check search ("laundromat", "TV mounting", "closet", "house cleaning Houston").
3. Prod (GATE-DATA): same migration, same scoped seed, geocode. Embeddings fill on the daily cron.

**Undo:** the seed is insert-only, so undo is a delete by slug of the 58 new rows (list in the sourcing doc), then `DELETE FROM categories WHERE slug = 'laundry-dry-cleaning'` once it has no listings.
