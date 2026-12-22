// =============================================================================
// Migration test: 20270113000000_import_held.sql
// =============================================================================
// Ticket 399. What this pins:
//
//   * The owner reads, adds and deletes rows for their own page only.
//   * Another member sees none of it and can't add to someone else's page.
//   * A deleted page's rows are hidden from its owner.
//   * Signed out gets nothing.
//   * One row per (page, kind, key); unknown kinds and non-object payloads fail.
//   * Deleting the page removes its rows through the CASCADE alone.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270113000000_import_held.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'
const BEN_PAGE = 'b0000000-0000-4000-8000-000000000001'
const CARA_PAGE = 'b0000000-0000-4000-8000-000000000002'
const GONE_PAGE = 'b0000000-0000-4000-8000-000000000003'

const FIXTURE = `
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE TABLE listings (id uuid PRIMARY KEY, owner_user_id uuid, deleted_at timestamptz);
  INSERT INTO listings VALUES
    ('${BEN_PAGE}', '${BEN}', NULL),
    ('${CARA_PAGE}', '${CARA}', NULL),
    ('${GONE_PAGE}', '${BEN}', now());

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
  GRANT SELECT ON listings TO authenticated;
`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

const held = (page: string, key: string) =>
  `INSERT INTO import_held (listing_id, kind, item_key, payload)
   VALUES ('${page}', 'social', '${key}', '{"network":"instagram","url":"https://instagram.com/x"}');`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    exec(url, held(BEN_PAGE, 'instagram'))
    exec(url, held(GONE_PAGE, 'instagram'))
    exec(url, held(CARA_PAGE, 'instagram'))
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270113000000 import held', () => {
  it('lets the owner read their own page’s rows only', async () => {
    await withMigrated('t399_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM import_held;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM import_held;`)))).toBe('1')
    })
  })

  it('lets the owner add and delete, and no one else', async () => {
    await withMigrated('t399_write', (url) => {
      expect(raises(url, as('authenticated', BEN, held(BEN_PAGE, 'facebook')))).toBe(false)
      expect(raises(url, as('authenticated', CARA, held(BEN_PAGE, 'tiktok')))).toBe(true)
      expect(raises(url, as('authenticated', BEN, held(GONE_PAGE, 'tiktok')))).toBe(true)
      exec(url, as('authenticated', CARA, `DELETE FROM import_held WHERE listing_id = '${BEN_PAGE}';`))
      expect(last(exec(url, `SELECT count(*) FROM import_held WHERE listing_id = '${BEN_PAGE}';`))).toBe('2')
      exec(url, as('authenticated', BEN, `DELETE FROM import_held WHERE listing_id = '${BEN_PAGE}';`))
      expect(last(exec(url, `SELECT count(*) FROM import_held WHERE listing_id = '${BEN_PAGE}';`))).toBe('0')
    })
  })

  it('has no update path for members', async () => {
    await withMigrated('t399_update', (url) => {
      expect(raises(url, as('authenticated', BEN, `UPDATE import_held SET item_key = 'x';`))).toBe(true)
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t399_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM import_held;`))).toBe(true)
    })
  })

  it('keeps one row per key and checks the shape', async () => {
    await withMigrated('t399_check', (url) => {
      expect(raises(url, held(BEN_PAGE, 'instagram'))).toBe(true)
      expect(
        raises(
          url,
          `INSERT INTO import_held (listing_id, kind, item_key, payload) VALUES ('${BEN_PAGE}', 'video', 'v', '{}');`
        )
      ).toBe(true)
      expect(
        raises(
          url,
          `INSERT INTO import_held (listing_id, kind, item_key, payload) VALUES ('${BEN_PAGE}', 'faq', 'q', '[1]');`
        )
      ).toBe(true)
    })
  })

  it('cascades from the page', async () => {
    await withMigrated('t399_cascade', (url) => {
      exec(url, `DELETE FROM listings WHERE id = '${BEN_PAGE}';`)
      expect(last(exec(url, `SELECT count(*) FROM import_held WHERE listing_id = '${BEN_PAGE}';`))).toBe('0')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t399_idem', (url) => {
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+DROP TABLE/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'import_held';`))).toBe('0')
    })
  })
})
