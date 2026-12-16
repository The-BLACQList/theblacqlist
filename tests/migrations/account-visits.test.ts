// =============================================================================
// Migration test: 20270112000000_account_visits.sql
// =============================================================================
// Ticket 382. What this pins:
//
//   * A member reads their own row only; another member sees none of it.
//   * Members can't write it at all: only the server moves the window.
//   * Signed out gets nothing.
//   * The window never starts after the visit.
//   * Deleting the profile removes the row through the CASCADE alone.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270112000000_account_visits.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${BEN}'), ('${CARA}');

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
    exec(url, `INSERT INTO account_visits (user_id, seen_at, window_from) VALUES ('${BEN}', now(), now() - interval '2 days');`)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270112000000 account visits', () => {
  it('lets a member read their own row and no one else’s', async () => {
    await withMigrated('t382_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM account_visits;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM account_visits;`)))).toBe('0')
    })
  })

  it('keeps members from writing it', async () => {
    await withMigrated('t382_write', (url) => {
      expect(raises(url, as('authenticated', CARA, `INSERT INTO account_visits (user_id) VALUES ('${CARA}');`))).toBe(true)
      expect(
        raises(url, as('authenticated', BEN, `UPDATE account_visits SET window_from = now() - interval '1 year';`))
      ).toBe(true)
      expect(raises(url, as('authenticated', BEN, `DELETE FROM account_visits;`))).toBe(true)
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t382_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM account_visits;`))).toBe(true)
    })
  })

  it('never starts the window after the visit', async () => {
    await withMigrated('t382_check', (url) => {
      expect(
        raises(url, `UPDATE account_visits SET window_from = seen_at + interval '1 minute' WHERE user_id = '${BEN}';`)
      ).toBe(true)
    })
  })

  it('cascades from the profile', async () => {
    await withMigrated('t382_cascade', (url) => {
      exec(url, `DELETE FROM profiles WHERE id = '${BEN}';`)
      expect(last(exec(url, `SELECT count(*) FROM account_visits;`))).toBe('0')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t382_idem', (url) => {
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+DROP TABLE/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'account_visits';`))).toBe('0')
    })
  })
})
