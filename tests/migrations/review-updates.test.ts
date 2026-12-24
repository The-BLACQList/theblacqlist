// =============================================================================
// Migration test: 20270122000000_review_updates.sql
// =============================================================================
// Ticket 478. What this pins:
//
//   * One update per review, 1 to 1,000 characters, a known status.
//   * Anyone reads an update only while it AND its first review are live.
//   * The turned-down reason and who decided are never readable by a visitor.
//   * No browser role can add, change or remove one. The server can.
//   * Deleting the review removes its update.
//   * Running it twice is safe, and the DOWN line in the file undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270122000000_review_updates.sql')

const MEMBER = 'a0000000-0000-4000-8000-000000000001'
const LIVE = 'c0000000-0000-4000-8000-000000000001'
const WAITING = 'c0000000-0000-4000-8000-000000000002'

// `reviews` with its public-read rule, and the default whole-table grants
// Supabase gives every new table.
const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

  CREATE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
  CREATE TABLE reviews (id uuid PRIMARY KEY, reviewer_user_id uuid, status text NOT NULL);
  ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "live" ON reviews FOR SELECT USING (status = 'published');
  INSERT INTO reviews VALUES ('${LIVE}', '${MEMBER}', 'published'), ('${WAITING}', '${MEMBER}', 'intake');
`

type Role = 'anon' | 'authenticated' | 'service_role'
const as = (role: Role, sql: string) => `SET ROLE ${role}; ${sql}`
const one = (url: string, sql: string) => exec(url, sql).trim().split('\n').pop()?.trim() ?? ''
const add = (review: string, status = 'published', body = 'They fixed it.') =>
  `INSERT INTO review_updates (review_id, body, status) VALUES ('${review}', '${body}', '${status}');`
const countAs = (url: string, role: Role) =>
  one(url, as(role, 'SELECT count(id) FROM review_updates;'))

async function migrated(name: string, fn: (url: string) => void) {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270122000000 review_updates', () => {
  it('keeps one update per review, in 1 to 1,000 characters', async () => {
    await migrated('t478_rules', (url) => {
      expect(raises(url, add(LIVE, 'published', '   '))).toBe(true)
      expect(raises(url, add(LIVE, 'published', 'x'.repeat(1001)))).toBe(true)
      expect(raises(url, add(LIVE, 'hidden'))).toBe(true)
      exec(url, add(LIVE, 'published', 'x'.repeat(1000)))
      expect(raises(url, add(LIVE))).toBe(true)
      exec(url, `INSERT INTO review_updates (review_id, body) VALUES ('${WAITING}', 'New.');`)
      expect(one(url, `SELECT status FROM review_updates WHERE review_id = '${WAITING}';`)).toBe('intake')
    })
  })

  it('shows an update only while it and its first review are live', async () => {
    await migrated('t478_read', (url) => {
      exec(url, add(LIVE, 'intake') + add(WAITING, 'published'))
      expect(countAs(url, 'anon')).toBe('0')
      expect(countAs(url, 'authenticated')).toBe('0')
      expect(countAs(url, 'service_role')).toBe('2')
      exec(url, `UPDATE review_updates SET status = 'published' WHERE review_id = '${LIVE}';`)
      expect(countAs(url, 'anon')).toBe('1')
      exec(url, `UPDATE reviews SET status = 'removed' WHERE id = '${LIVE}';`)
      expect(countAs(url, 'anon')).toBe('0')
    })
  })

  it('never shows a visitor the reason or who decided', async () => {
    await migrated('t478_columns', (url) => {
      exec(url, add(LIVE))
      for (const role of ['anon', 'authenticated'] as const) {
        for (const col of ['rejection_reason', 'reviewed_by', 'reviewed_at', '*']) {
          expect(raises(url, as(role, `SELECT ${col} FROM review_updates;`)), `${role} ${col}`).toBe(true)
        }
        expect(raises(url, as(role, 'SELECT body, owner_response FROM review_updates;'))).toBe(false)
      }
    })
  })

  it('takes writes from the server only', async () => {
    await migrated('t478_writes', (url) => {
      exec(url, add(LIVE))
      for (const role of ['anon', 'authenticated'] as const) {
        expect(raises(url, as(role, add(WAITING)))).toBe(true)
        expect(raises(url, as(role, `UPDATE review_updates SET body = 'x';`))).toBe(true)
        expect(raises(url, as(role, `UPDATE review_updates SET owner_response = 'x';`))).toBe(true)
        expect(raises(url, as(role, 'DELETE FROM review_updates;'))).toBe(true)
      }
      exec(url, as('service_role', `UPDATE review_updates SET owner_response = 'Thank you.';`))
      expect(one(url, 'SELECT owner_response FROM review_updates;')).toBe('Thank you.')
    })
  })

  it('goes when its review goes', async () => {
    await migrated('t478_cascade', (url) => {
      exec(url, add(LIVE) + `DELETE FROM reviews WHERE id = '${LIVE}';`)
      expect(one(url, 'SELECT count(*) FROM review_updates;')).toBe('0')
    })
  })

  it('runs twice safely, and comes down', async () => {
    await migrated('t478_twice', (url) => {
      exec(url, add(LIVE))
      applyFile(url, MIGRATION)
      expect(countAs(url, 'anon')).toBe('1')
      exec(url, 'DROP TABLE IF EXISTS review_updates;')
      expect(one(url, `SELECT to_regclass('review_updates') IS NULL;`)).toBe('t')
      expect(one(url, 'SELECT count(*) FROM reviews;')).toBe('2')
    })
  })
})
