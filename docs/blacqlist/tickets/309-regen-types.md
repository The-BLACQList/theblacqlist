# Ticket 309: Regenerate Supabase Types From Prod

**Status:** Merged #453 (`feeba31`) 2026-12-02, founder "merge #453". Prod deploy success; `/api/health` and `/api/health/flows` 200. Typegen diff vs prod re-checked after 305 and 308 merged: 0 lines. Types only, no migration, no runtime change.

## Why

Launch check C-05 (Mon 7 Dec) runs a typegen diff for launch blocker ⑤: `lib/supabase/types.ts` must be generated from the prod schema, not hand-edited. The last regen was #310 (7 Nov). Since then the file had fallen behind prod. Measured 2026-12-02, it was missing:

- tables `listing_embeddings`, `us_places`;
- column `profiles.home_place_geoid`;
- functions `listing_embedding_text`, `listing_embeddings_pending`, `listing_embeddings_prune`, `nearest_us_place`, `plan_coverable`, `plan_page_cap`, `plan_rank`, `review_author_names`, `search_listings_semantic`, `short_display_name`, `suggest_us_places`.

It also had hand edits: `Json` where the generator now writes `NonNullable<Json>` for NOT NULL json columns, and `p_queue_item_id: string | null` on `admin_ban_account` / `admin_restrict_account`.

Code reached the missing objects through untyped casts (`as unknown as SupabaseClient`).

## What Changed

| Where | Change |
| --- | --- |
| `lib/supabase/types.ts` | Plain output of `supabase gen types typescript --project-id <prod-ref> --schema public`, as in #310. No header, no post-processing. |
| `lib/supabase/database.ts` | The overlay now also makes three function arguments nullable. The generator types every argument as non-null, but these take NULL on purpose: `p_queue_item_id` on `admin_restrict_account` / `admin_ban_account` (no queue item) and `p_city_id` on `search_listings_semantic` (any city). |
| `lib/actions/ai/rejectSuggestion.ts`, `lib/ai/markUsed.ts`, `lib/analytics/server.ts` | The json casts say `as NonNullable<Json>` to match the NOT NULL columns. |
| `lib/geo/placeQueries.ts`, `app/api/places/suggest/route.ts`, `app/api/places/nearest/route.ts` | `suggest_us_places` and `nearest_us_place` are called on the typed client. |
| `lib/actions/account/setOnboardingRole.ts` | `saveHomePlace` takes the typed client (`us_places`, `profiles.home_place_geoid`). |
| `lib/listings/entityPage.ts` | `review_author_names` is called on the typed client. |
| `lib/services/relatedListings.ts` | `search_listings_semantic` is called on the typed service client. |
| `lib/services/listingEmbeddings.ts`, `app/api/cron/embeddings/route.ts` | The embedding store takes the typed client (`listing_embeddings`, `listing_embeddings_pending`, `listing_embeddings_prune`). |

**Proof:** regenerating from prod into a temp file and running `diff` against the committed `types.ts` prints nothing. Staging gives the same output.

**Tests:** `tsc` clean, eslint 0 errors (the 2 old warnings), full unit suite 6,497 passing (300 skipped). `next build` compiles locally; CI runs the full build with staging keys.

## Left As Is

- **Older untyped casts.** 33 `as unknown as SupabaseClient` casts in `app/` and `lib/` (and `untyped()` in `lib/actions/saved-lists/shared.ts`, the rpc casts in `lib/security/rate-limit.ts` and `lib/listings/facets.ts`) point at tables and functions that were already in the types before this PR, such as `listing_faqs`, `saved_lists`, `job_posting_purchases`, `attribute_groups` and `check_rate_limit`. Their comments are out of date, but removing them is a wider clean-up for a later ticket.
- **Rule for later migrations:** after any migration lands on prod, regenerate `types.ts` with the command above, so C-05 stays green.
