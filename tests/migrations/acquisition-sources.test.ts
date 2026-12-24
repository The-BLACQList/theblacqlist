// =============================================================================
// Migration test: 20270119000000_acquisition_sources.sql (ticket 485)
// =============================================================================
//   * Nobody signed in or out can read or write it; the service role can.
//   * One row per claim and per page, each tied to exactly one of the two.
//   * Deleting the claim or the page removes the row (CASCADE).
//   * Running it twice is safe, and the DOWN line in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270119000000_acquisition_sources.sql')

const PAGE = 'b0000000-0000-4000-8000-000000000001'
const OTHER = 'b0000000-0000-4000-8000-000000000002'
const CLAIM = 'c0000000-0000-4000-8000-000000000001'

const FIXTURE = `
  CREATE TABLE listings (id uuid PRIMARY KEY);
  INSERT INTO listings VALUES ('${PAGE}'), ('${OTHER}');
  CREATE TABLE claims (id uuid PRIMARY KEY, listing_id uuid REFERENCES listings(id) ON DELETE CASCADE);
  INSERT INTO claims VALUES ('${CLAIM}', '${OTHER}');
  DO $$
  DECLARE r text;
  BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('CREATE ROLE %I', r); END IF;
    END LOOP;
  END $$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  -- Supabase grants new tables to these roles by default; the migration undoes it.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
`

const last = (out: string) => out.trim().split('\n').pop()
const count = (url: string) => last(exec(url, `SELECT count(*) FROM acquisition_sources;`))

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270119000000 acquisition sources', () => {
  it('is closed to everyone but the service role', async () => {
    await withMigrated('t485_access', (url) => {
      for (const role of ['anon', 'authenticated']) {
        expect(raises(url, `SET ROLE ${role}; SELECT count(*) FROM acquisition_sources;`)).toBe(true)
        expect(
          raises(url, `SET ROLE ${role}; INSERT INTO acquisition_sources (listing_id) VALUES ('${PAGE}');`)
        ).toBe(true)
      }
      expect(last(exec(url, `SELECT relrowsecurity FROM pg_class WHERE relname = 'acquisition_sources';`))).toBe('t')
      expect(last(exec(url, `SELECT has_table_privilege('service_role', 'acquisition_sources', 'INSERT, SELECT');`))).toBe('t')
    })
  })

  it("keeps one row per claim or page, with 'none' as the default source", async () => {
    await withMigrated('t485_shape', (url) => {
      exec(url, `INSERT INTO acquisition_sources (claim_id) VALUES ('${CLAIM}');`)
      exec(url, `INSERT INTO acquisition_sources (listing_id, utm_source) VALUES ('${PAGE}', 'instagram');`)
      expect(last(exec(url, `SELECT utm_source FROM acquisition_sources WHERE claim_id = '${CLAIM}';`))).toBe('none')
      expect(raises(url, `INSERT INTO acquisition_sources (claim_id) VALUES ('${CLAIM}');`)).toBe(true)
      expect(raises(url, `INSERT INTO acquisition_sources (utm_source) VALUES ('x');`)).toBe(true)
      expect(
        raises(url, `INSERT INTO acquisition_sources (claim_id, listing_id) VALUES ('${CLAIM}', '${OTHER}');`)
      ).toBe(true)
      expect(
        raises(url, `INSERT INTO acquisition_sources (listing_id, utm_content) VALUES ('${OTHER}', repeat('a', 65));`)
      ).toBe(true)
    })
  })

  it('goes with the claim and the page', async () => {
    await withMigrated('t485_cascade', (url) => {
      exec(url, `INSERT INTO acquisition_sources (claim_id) VALUES ('${CLAIM}');`)
      exec(url, `INSERT INTO acquisition_sources (listing_id) VALUES ('${PAGE}');`)
      exec(url, `DELETE FROM claims WHERE id = '${CLAIM}';`)
      expect(count(url)).toBe('1')
      exec(url, `DELETE FROM listings WHERE id = '${PAGE}';`)
      expect(count(url)).toBe('0')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t485_idem', (url) => {
      const sql = fs.readFileSync(MIGRATION, 'utf8')
      expect(raises(url, sql)).toBe(false)
      const down = sql
        .split('\n')
        .filter((l) => /^--\s+DROP TABLE/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      expect(down).not.toBe('')
      exec(url, down)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'acquisition_sources';`))).toBe('0')
    })
  })
})
