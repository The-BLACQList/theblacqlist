// =============================================================================
// Migration test: 20261220000000_rate_limit_prune_daily_windows.sql (ticket 328)
// =============================================================================
// The prune job used to delete counter rows an hour after their window started,
// which reset every 24-hour limit each hour. These cases apply the original
// ledger migration, then this one, and check:
//   1. prune keeps a row for 25 hours and deletes it after.
//   2. A daily limit stays spent after a prune, two hours into its window.
//   3. The function is still SECURITY DEFINER with a pinned search_path, and
//      still not executable by anon or authenticated.
//   4. Re-applying the migration changes nothing.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases: never point the harness at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'

const LEDGER = path.join(MIGRATIONS_DIR, '20260816000000_rate_limit_counters.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261220000000_rate_limit_prune_daily_windows.sql')

function applyBoth(url: string) {
  applyFile(url, LEDGER)
  applyFile(url, MIGRATION)
}

describe.skipIf(!DB_REACHABLE)('20261220000000_rate_limit_prune_daily_windows', () => {
  it('keeps a row for 25 hours and deletes it after', async () => {
    await withScratchDb('rate_limit_prune_daily', async (url) => {
      applyBoth(url)

      exec(
        url,
        `INSERT INTO rate_limit_counters (bucket, key_hash, window_start, hits) VALUES
           ('cue_day', 'stale',   now() - interval '26 hours', 1),
           ('cue_day', 'day_old', now() - interval '23 hours', 1),
           ('cue_day', 'hours',   now() - interval '2 hours',  1),
           ('search',  'fresh',   now(),                       1);`
      )
      exec(url, `SELECT prune_rate_limit_counters();`)

      const remaining = query<{ key_hash: string }>(
        url,
        `SELECT key_hash FROM rate_limit_counters ORDER BY key_hash`
      )
      expect(remaining.map((r) => r.key_hash)).toEqual(['day_old', 'fresh', 'hours'])
    })
  })

  it('keeps a daily limit spent after a prune', async () => {
    await withScratchDb('rate_limit_prune_daily_spent', async (url) => {
      applyBoth(url)

      // Spend a 2-per-day budget, then age its window two hours, the way the
      // clock would before the next request.
      for (let i = 0; i < 2; i++) {
        exec(url, `SELECT check_rate_limit('cue_day', 'visitor', 2, 86400);`)
      }
      exec(url, `UPDATE rate_limit_counters SET window_start = window_start - interval '2 hours';`)
      exec(url, `SELECT prune_rate_limit_counters();`)

      const [row] = query<{ hits: number }>(
        url,
        `SELECT hits FROM rate_limit_counters WHERE key_hash = 'visitor'`
      )
      // Under the old 1-hour prune this row was gone, and the next request
      // started a fresh day.
      expect(Number(row?.hits)).toBe(2)
    })
  })

  it('stays SECURITY DEFINER, pinned, and closed to public callers', async () => {
    await withScratchDb('rate_limit_prune_daily_definer', async (url) => {
      applyBoth(url)

      const [fn] = query<{ prosecdef: boolean; proconfig: string | null }>(
        url,
        `SELECT prosecdef, array_to_string(proconfig, ',') AS proconfig
           FROM pg_proc WHERE proname = 'prune_rate_limit_counters'`
      )
      expect(fn?.prosecdef).toBe(true)
      expect(fn?.proconfig ?? '').toContain('search_path=public')

      const [p] = query<{ anon: boolean; authed: boolean }>(
        url,
        `SELECT has_function_privilege('anon', 'prune_rate_limit_counters()', 'EXECUTE') AS anon,
                has_function_privilege('authenticated', 'prune_rate_limit_counters()', 'EXECUTE') AS authed`
      )
      expect(p?.anon).toBe(false)
      expect(p?.authed).toBe(false)
    })
  })

  it('is idempotent', async () => {
    await withScratchDb('rate_limit_prune_daily_idem', async (url) => {
      applyBoth(url)
      applyFile(url, MIGRATION)

      const [src] = query<{ src: string }>(
        url,
        `SELECT prosrc AS src FROM pg_proc WHERE proname = 'prune_rate_limit_counters'`
      )
      expect(src?.src).toContain("interval '25 hours'")
    })
  })
})
