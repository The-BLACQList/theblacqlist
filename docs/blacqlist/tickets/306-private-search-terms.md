# Ticket 306: Keep Search Terms and View Counts Private

**Status:** Merged #451 (`847412d`) 2026-12-02, founder "merge #451 and #452". Migration applied on staging, then prod, 2026-12-02 (founder "yes run the 306 migration on staging then prod"): anon and authenticated now get "permission denied"; service_role still reads (prod 10 search rows, 59 view rows).

## Why

Two admin report functions could be called by anyone holding the public browser key:

- `get_top_search_queries(limit_n, days_back)` returns the raw text visitors typed into search.
- `get_top_listings_by_views(limit_n, days_back)` returns page views per business. Owners' own analytics are a paid feature.

Both are `SECURITY DEFINER` with no admin check, so they read around the RLS on `search_events` and `analytics_events`. Supabase grants `EXECUTE` to `anon` and `authenticated` on new functions, so `/rest/v1/rpc/get_top_search_queries` answered for signed-out visitors, with no cap on `limit_n`.

Read-only check, 2026-12-02 (`set local role anon`): 10 rows on prod and 8 on staging for search terms, 59 rows on prod for views. `anon` reading `search_events` directly gets 0, so the table itself was locked; only the functions leaked.

The only caller is the admin analytics page (`app/admin/analytics/page.tsx`), and it uses the service client.

## What Changed

| Where | Change |
| --- | --- |
| `supabase/migrations/20261212000000_private_analytics_reports.sql` | Revokes `EXECUTE` on both functions from `PUBLIC`, `anon` and `authenticated`; grants it to `service_role`. Each role is named because `REVOKE ... FROM PUBLIC` alone leaves Supabase's direct grants in place. Safe to run twice. |

No app code changes. The admin page keeps working through the service client.

**Tests:** `tests/migrations/private-analytics-reports.test.ts` (3 tests): anon can run both functions before; after the migration anon, authenticated and public can't and service_role can; a second run changes nothing; the migration fails loudly if a function is missing. Run against a scratch Postgres 14 with `MIGRATION_TEST_DB_URL` (CI doesn't run migration tests), together with `definer-function-hardening.test.ts`: 7/7 passing.

## Applying

Staging first, then prod, each with the founder's OK:

1. `supabase db query --linked --project-ref <ref> -f supabase/migrations/20261212000000_private_analytics_reports.sql`
2. Check: `set local role anon; select count(*) from get_top_search_queries(1000, 3650);` must fail with permission denied. Same for `get_top_listings_by_views`.
3. Check the admin Analytics page still loads.

Applied 2026-12-02 on both, in that order, with the checks above passing. Like the 23 migrations before it, this one is applied by SQL and not recorded in the migration ledger (known drift).

## Left As Is

- Other anon-callable `SECURITY DEFINER` functions (16 on prod) were checked. They are triggers, yes/no checks on the caller's own access (`has_role`, `is_admin`, `owns_*`), public search (`search_listings_faceted`, `facet_counts`), `review_author_names` (public by design) and `sponsored_placement_delivery` (has its own admin check). None return private data.
- `account_can_post(uuid)` and `has_role(uuid, role)` answer yes/no for any user id you already know. Low; post-launch.
