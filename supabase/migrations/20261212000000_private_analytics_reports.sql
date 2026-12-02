-- =============================================================================
-- Private analytics reports (ticket 306)
-- =============================================================================
-- get_top_search_queries and get_top_listings_by_views (20260515000002) are
-- SECURITY DEFINER with no admin check, and Supabase grants EXECUTE on new
-- functions to anon and authenticated by default. Anyone holding the public
-- browser key could call /rest/v1/rpc/get_top_search_queries and read the raw
-- text visitors typed into search (search_events RLS returns 0 rows to anon;
-- the definer function went around it). Measured 2026-12-02: anon got 10 rows
-- on prod, 8 on staging; get_top_listings_by_views gave anon 59 rows on prod.
--
-- The only caller is app/admin/analytics/page.tsx, through the service-role
-- client, so closing both to everyone but service_role changes nothing in the
-- app. REVOKE FROM PUBLIC alone is not enough: anon and authenticated hold
-- their own direct grants, so each is named.
--
-- Safe to re-run (REVOKE/GRANT are idempotent). Fails loudly if either
-- function is missing, by design.
-- DOWN PLAN: GRANT EXECUTE ON FUNCTION ... TO anon, authenticated; (not wanted)
-- =============================================================================

REVOKE ALL ON FUNCTION public.get_top_search_queries(int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_top_search_queries(int, int) TO service_role;

REVOKE ALL ON FUNCTION public.get_top_listings_by_views(int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_top_listings_by_views(int, int) TO service_role;
