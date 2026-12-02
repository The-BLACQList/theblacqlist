// =============================================================================
// Migration test: 20261212000000_private_analytics_reports.sql (ticket 306)
// =============================================================================
// Grants only, read from the catalog with has_function_privilege(). The real
// definitions (20260515000002) sit behind the initial schema, so stubs with the
// exact signatures are used, as in definer-function-hardening.test.ts. A
// signature typo in the migration fails to resolve and the apply errors.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests
// CREATE and DROP databases; never point the harness at staging or production.
// =============================================================================

import { describe, it, expect } from "vitest"
import path from "node:path"
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from "./helpers"

const MIGRATION = path.join(MIGRATIONS_DIR, "20261212000000_private_analytics_reports.sql")

// Same shape as Supabase's defaults: EXECUTE granted straight to anon and
// authenticated, not only through PUBLIC.
const STUBS = `
  CREATE OR REPLACE FUNCTION public.get_top_search_queries(limit_n int DEFAULT 10, days_back int DEFAULT 30)
  RETURNS TABLE (query text, search_count bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public
  AS $stub$ SELECT 'x'::text, 1::bigint $stub$;
  CREATE OR REPLACE FUNCTION public.get_top_listings_by_views(limit_n int DEFAULT 10, days_back int DEFAULT 30)
  RETURNS TABLE (listing_id uuid, total_views bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public
  AS $stub$ SELECT gen_random_uuid(), 1::bigint $stub$;
  GRANT EXECUTE ON FUNCTION public.get_top_search_queries(int, int) TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.get_top_listings_by_views(int, int) TO anon, authenticated;
`

const SIGS = [
  "public.get_top_search_queries(int, int)",
  "public.get_top_listings_by_views(int, int)",
]

type Grants = { anon: boolean; authed: boolean; pub: boolean; service: boolean }

function grantsFor(url: string, sig: string): Grants | undefined {
  const [row] = query<Grants>(
    url,
    `SELECT has_function_privilege('anon', '${sig}', 'EXECUTE')          AS anon,
            has_function_privilege('authenticated', '${sig}', 'EXECUTE') AS authed,
            has_function_privilege('public', '${sig}', 'EXECUTE')        AS pub,
            has_function_privilege('service_role', '${sig}', 'EXECUTE')  AS service`,
  )
  return row
}

function expectServiceOnly(g: Grants | undefined) {
  expect(g?.anon).toBe(false)
  expect(g?.authed).toBe(false)
  expect(g?.pub).toBe(false)
  expect(g?.service).toBe(true)
}

describe.skipIf(!DB_REACHABLE)("20261212000000_private_analytics_reports", () => {
  it("closes both report functions to anon and authenticated", async () => {
    await withScratchDb("private_analytics_reports", async (url) => {
      exec(url, STUBS)
      for (const sig of SIGS) expect(grantsFor(url, sig)?.anon).toBe(true)

      applyFile(url, MIGRATION)
      for (const sig of SIGS) expectServiceOnly(grantsFor(url, sig))
    })
  })

  it("is idempotent", async () => {
    await withScratchDb("private_analytics_reports_twice", async (url) => {
      exec(url, STUBS)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      for (const sig of SIGS) expectServiceOnly(grantsFor(url, sig))
    })
  })

  it("fails loudly when a target function is absent", async () => {
    await withScratchDb("private_analytics_reports_loud", async (url) => {
      expect(() => applyFile(url, MIGRATION)).toThrow()
    })
  })
})
