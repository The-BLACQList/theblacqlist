-- ============================================================================
-- Ticket 328: keep daily rate-limit windows until they end
-- ----------------------------------------------------------------------------
-- prune_rate_limit_counters() (20260816000000_rate_limit_counters.sql) deletes
-- every counter row whose window started more than 1 hour ago, and pg_cron runs
-- it every 15 minutes. That was right when every window was 60 seconds. Several
-- limits now use a 24-hour window (anonymous and owner Cue, the Guide, booking
-- requests per email, message reports). Their row was deleted an hour into the
-- day, so the next request started a fresh count and a "per day" limit was
-- really "per hour".
--
-- The fix keeps a row for 25 hours: the longest window in use (86,400 seconds)
-- plus an hour of slack. Shorter windows are unaffected, because a row only
-- counts inside its own window. The table stays small: one row per key per
-- window.
--
-- Only the function body changes. The cron schedule and the grants on the
-- function stay as they are (CREATE OR REPLACE keeps the function's ACL).
--
-- Idempotent: safe to paste directly into the Supabase SQL editor.
-- ============================================================================

CREATE OR REPLACE FUNCTION prune_rate_limit_counters()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Keep a row until its window can no longer be in use. The longest window is
  -- 24 hours; the extra hour is slack for clock skew.
  DELETE FROM rate_limit_counters
  WHERE window_start < now() - interval '25 hours';
END;
$$;

REVOKE ALL ON FUNCTION prune_rate_limit_counters() FROM PUBLIC;
REVOKE ALL ON FUNCTION prune_rate_limit_counters() FROM anon;
REVOKE ALL ON FUNCTION prune_rate_limit_counters() FROM authenticated;

-- ============================================================================
-- DOWN / ROLLBACK
-- ----------------------------------------------------------------------------
-- Restores the 1-hour prune. Daily limits go back to resetting every hour.
--
--   CREATE OR REPLACE FUNCTION prune_rate_limit_counters()
--   RETURNS void
--   LANGUAGE plpgsql
--   SECURITY DEFINER
--   SET search_path = public
--   AS $$
--   BEGIN
--     DELETE FROM rate_limit_counters
--     WHERE window_start < now() - interval '1 hour';
--   END;
--   $$;
-- ============================================================================
