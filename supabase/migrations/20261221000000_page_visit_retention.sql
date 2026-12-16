-- ─── page_visit: 90-day retention (ticket 373) ─────────────────────────────────
-- [Decision — founder, 2026-12-16] Signed-out visitors get an anonymous visit id
-- on page visits so we can see where people drop off (friction review D6).
-- The browser sends a page_visit event with the tab's random id (sessionStorage,
-- gone when the tab closes) and a cleaned path. The route keeps no user id and
-- no IP. This job deletes page_visit rows older than 90 days, nightly at 03:35
-- UTC (after purge-search-events at 03:30), the same window as ticket 142.
--
-- Privacy review: docs/blacqlist/compliance/visit-id-review.md
--
-- No table change: rows live in analytics_events (RLS on, service role only).
-- page_view and every other event are untouched; owner counts don't move.
--
-- Same idempotent pattern as 20261022000000 (purge_search_events):
-- cron.schedule with an existing job name replaces that job, so re-running this
-- file is safe. No-ops cleanly if pg_cron is not enabled (local dev).

CREATE OR REPLACE FUNCTION purge_page_visits()
RETURNS integer
LANGUAGE sql
SET search_path = public
AS $$
  WITH gone AS (
    DELETE FROM analytics_events
    WHERE event_name = 'page_visit'
      AND created_at < now() - interval '90 days'
    RETURNING 1
  )
  SELECT count(*)::integer FROM gone;
$$;

-- Not callable from the API. Only the cron job (running as the owner) and the
-- service role may run it.
REVOKE ALL ON FUNCTION purge_page_visits() FROM PUBLIC;
REVOKE ALL ON FUNCTION purge_page_visits() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION purge_page_visits() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'purge-page-visits',
      '35 3 * * *',
      'SELECT purge_page_visits()'
    );
  ELSE
    RAISE NOTICE 'pg_cron not enabled, skipping purge-page-visits schedule. Enable via Supabase Dashboard > Database > Extensions.';
  END IF;
END $$;

-- ============================================================================
-- DOWN / ROLLBACK
-- ----------------------------------------------------------------------------
-- Removing the job means page_visit rows are kept past 90 days, which breaks
-- the promise in the privacy review. Only roll back alongside removing the
-- VisitBeacon (components/analytics/VisitBeacon.tsx).
--
--   DO $$
--   BEGIN
--     IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
--       PERFORM cron.unschedule('purge-page-visits');
--     END IF;
--   END $$;
--   DROP FUNCTION IF EXISTS purge_page_visits();
