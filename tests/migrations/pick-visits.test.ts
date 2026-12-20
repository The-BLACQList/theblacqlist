// =============================================================================
// Migration test: 20270114000000_pick_visits.sql
// =============================================================================
// Ticket 413. What this pins:
//
//   * A member reads and adds their own rows only, and stamps (or unstamps)
//     only their own, changing nothing but tapped_at.
//   * Nobody adds or stamps a row for someone else, and members delete nothing.
//   * Signed out gets nothing.
//   * One stamp per place per pick week, and the week has its shape.
//   * Deleting the profile or the listing removes the rows (CASCADE).
//   * profiles.hide_progress arrives false for everyone.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270114000000_pick_visits.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'
const SHOP = 'b0000000-0000-4000-8000-000000000001'
const CAFE = 'b0000000-0000-4000-8000-000000000002'

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${BEN}'), ('${CARA}');
  CREATE TABLE listings (id uuid PRIMARY KEY);
  INSERT INTO listings VALUES ('${SHOP}'), ('${CAFE}');

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    exec(url, `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${BEN}', '${SHOP}', '2026-W51');`)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270114000000 pick visits', () => {
  it('lets a member read their own rows and no one else’s', async () => {
    await withMigrated('t413_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM pick_visits;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM pick_visits;`)))).toBe('0')
    })
  })

  it('lets a member add a pick and stamp and unstamp it', async () => {
    await withMigrated('t413_tap', (url) => {
      exec(url, as('authenticated', CARA, `INSERT INTO pick_visits (user_id, listing_id, pick_week, tapped_at) VALUES ('${CARA}', '${CAFE}', '2026-W51', now());`))
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM pick_visits WHERE tapped_at IS NOT NULL;`)))).toBe('1')
      exec(url, as('authenticated', CARA, `UPDATE pick_visits SET tapped_at = NULL WHERE listing_id = '${CAFE}';`))
      expect(last(exec(url, `SELECT count(*) FROM pick_visits WHERE user_id = '${CARA}' AND tapped_at IS NULL;`))).toBe('1')
    })
  })

  it('keeps a member off anyone else’s rows', async () => {
    await withMigrated('t413_others', (url) => {
      expect(
        raises(url, as('authenticated', CARA, `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${BEN}', '${CAFE}', '2026-W51');`))
      ).toBe(true)
      exec(url, as('authenticated', CARA, `UPDATE pick_visits SET tapped_at = now();`))
      expect(last(exec(url, `SELECT count(*) FROM pick_visits WHERE user_id = '${BEN}' AND tapped_at IS NULL;`))).toBe('1')
    })
  })

  it('changes nothing but the stamp, and deletes nothing', async () => {
    await withMigrated('t413_update', (url) => {
      expect(raises(url, as('authenticated', BEN, `UPDATE pick_visits SET pick_week = '2026-W01';`))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE pick_visits SET picked_at = now() - interval '1 year';`))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE pick_visits SET user_id = '${CARA}';`))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `DELETE FROM pick_visits;`))).toBe(true)
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t413_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM pick_visits;`))).toBe(true)
      expect(
        raises(url, as('anon', '', `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${BEN}', '${CAFE}', '2026-W51');`))
      ).toBe(true)
    })
  })

  it('keeps one stamp per place per week, in the week shape', async () => {
    await withMigrated('t413_shape', (url) => {
      expect(raises(url, `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${BEN}', '${SHOP}', '2026-W51');`)).toBe(true)
      expect(raises(url, `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${BEN}', '${SHOP}', '2026-W52');`)).toBe(false)
      expect(raises(url, `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${BEN}', '${CAFE}', 'December');`)).toBe(true)
    })
  })

  it('cascades from the profile and the listing', async () => {
    await withMigrated('t413_cascade', (url) => {
      exec(url, `INSERT INTO pick_visits (user_id, listing_id, pick_week) VALUES ('${CARA}', '${CAFE}', '2026-W51');`)
      exec(url, `DELETE FROM profiles WHERE id = '${BEN}';`)
      expect(last(exec(url, `SELECT count(*) FROM pick_visits;`))).toBe('1')
      exec(url, `DELETE FROM listings WHERE id = '${CAFE}';`)
      expect(last(exec(url, `SELECT count(*) FROM pick_visits;`))).toBe('0')
    })
  })

  it('adds hide_progress as false for everyone', async () => {
    await withMigrated('t413_hide', (url) => {
      expect(last(exec(url, `SELECT count(*) FROM profiles WHERE hide_progress = false;`))).toBe('2')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t413_idem', (url) => {
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+(DROP TABLE|ALTER TABLE)/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'pick_visits';`))).toBe('0')
      expect(
        last(exec(url, `SELECT count(*) FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'hide_progress';`))
      ).toBe('0')
    })
  })
})
