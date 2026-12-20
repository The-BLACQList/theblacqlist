// =============================================================================
// Migration test: 20270115000000_saturday_plans.sql
// =============================================================================
// Ticket 414. What this pins:
//
//   * A member reads, adds, changes and removes only their own plans, and a
//     change never moves a plan to another member or another Saturday.
//   * Signed out gets nothing.
//   * A plan is for a Saturday, is planned or skipped, and a plan names its
//     place while a skip names none. One row per member per Saturday.
//   * Deleting the profile or the listing removes the rows (CASCADE).
//   * notification_prefs.saturday_plan arrives off for everyone, and
//     notification_sends takes the 'saturday_plan' kind.
//   * Without the 361 tables the table still lands.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270115000000_saturday_plans.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'
const KILN = 'b0000000-0000-4000-8000-000000000001'
const LOOM = 'b0000000-0000-4000-8000-000000000002'
const SAT = '2026-12-19'
const NEXT_SAT = '2026-12-26'

const BASE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${BEN}'), ('${CARA}');
  CREATE TABLE listings (id uuid PRIMARY KEY);
  INSERT INTO listings VALUES ('${KILN}'), ('${LOOM}');

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
`

// The 361 tables, as far as this migration touches them.
const NOTIFY = `
  CREATE TABLE notification_prefs (user_id uuid PRIMARY KEY REFERENCES profiles(id), list_alerts boolean NOT NULL DEFAULT false);
  INSERT INTO notification_prefs VALUES ('${BEN}', true), ('${CARA}', false);
  CREATE TABLE notification_sends (
    user_id uuid NOT NULL,
    kind    text NOT NULL,
    ref     text NOT NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT notification_sends_kind CHECK (
      kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder')
    )
  );
`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

const plan = (user: string, saturday: string, status: string, listing: string | null) =>
  `INSERT INTO saturday_plans (user_id, saturday, status, listing_id) VALUES ('${user}', '${saturday}', '${status}', ${listing ? `'${listing}'` : 'NULL'});`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, BASE + NOTIFY)
    applyFile(url, MIGRATION)
    exec(url, plan(BEN, SAT, 'planned', KILN))
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270115000000 saturday plans', () => {
  it('lets a member read their own plans and no one else’s', async () => {
    await withMigrated('t414_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM saturday_plans;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM saturday_plans;`)))).toBe('0')
    })
  })

  it('lets a member plan, change, skip and clear their own', async () => {
    await withMigrated('t414_cycle', (url) => {
      exec(url, as('authenticated', CARA, plan(CARA, SAT, 'planned', LOOM)))
      exec(url, as('authenticated', CARA, `UPDATE saturday_plans SET listing_id = '${KILN}', updated_at = now();`))
      expect(last(exec(url, `SELECT listing_id FROM saturday_plans WHERE user_id = '${CARA}';`))).toBe(KILN)
      exec(url, as('authenticated', CARA, `UPDATE saturday_plans SET status = 'skipped', listing_id = NULL;`))
      expect(last(exec(url, `SELECT status FROM saturday_plans WHERE user_id = '${CARA}';`))).toBe('skipped')
      exec(url, as('authenticated', CARA, `DELETE FROM saturday_plans;`))
      expect(last(exec(url, `SELECT count(*) FROM saturday_plans;`))).toBe('1')
    })
  })

  it('keeps a member off anyone else’s plans', async () => {
    await withMigrated('t414_others', (url) => {
      expect(raises(url, as('authenticated', CARA, plan(BEN, NEXT_SAT, 'planned', LOOM)))).toBe(true)
      exec(url, as('authenticated', CARA, `UPDATE saturday_plans SET listing_id = '${LOOM}';`))
      exec(url, as('authenticated', CARA, `DELETE FROM saturday_plans;`))
      expect(last(exec(url, `SELECT listing_id FROM saturday_plans WHERE user_id = '${BEN}';`))).toBe(KILN)
    })
  })

  it('never moves a plan to another member or Saturday', async () => {
    await withMigrated('t414_columns', (url) => {
      expect(raises(url, as('authenticated', BEN, `UPDATE saturday_plans SET saturday = '${NEXT_SAT}';`))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE saturday_plans SET user_id = '${CARA}';`))).toBe(true)
    })
  })

  it('refuses the PostgREST upsert, so the action updates then inserts', async () => {
    await withMigrated('t414_upsert', (url) => {
      // What supabase-js upsert sends: every column in DO UPDATE SET. Refused by the column grant.
      const upsert = `INSERT INTO saturday_plans (user_id, saturday, status, listing_id) VALUES ('${CARA}', '${SAT}', 'planned', '${LOOM}')
        ON CONFLICT (user_id, saturday) DO UPDATE SET user_id = EXCLUDED.user_id, saturday = EXCLUDED.saturday, status = EXCLUDED.status, listing_id = EXCLUDED.listing_id;`
      expect(raises(url, as('authenticated', CARA, upsert))).toBe(true)
      // What saturdayPlanAction sends: update this Saturday's row, insert when none.
      exec(url, as('authenticated', CARA, `UPDATE saturday_plans SET status = 'planned', listing_id = '${LOOM}', updated_at = now() WHERE user_id = '${CARA}' AND saturday = '${SAT}';`))
      exec(url, as('authenticated', CARA, plan(CARA, SAT, 'planned', LOOM)))
      exec(url, as('authenticated', CARA, `UPDATE saturday_plans SET status = 'skipped', listing_id = NULL, updated_at = now() WHERE user_id = '${CARA}' AND saturday = '${SAT}';`))
      expect(last(exec(url, `SELECT status FROM saturday_plans WHERE user_id = '${CARA}';`))).toBe('skipped')
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t414_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM saturday_plans;`))).toBe(true)
      expect(raises(url, as('anon', '', plan(CARA, SAT, 'planned', LOOM)))).toBe(true)
    })
  })

  it('holds the shape: a Saturday, a status, a place only when planned, one a week', async () => {
    await withMigrated('t414_shape', (url) => {
      expect(raises(url, plan(CARA, '2026-12-18', 'planned', LOOM))).toBe(true)
      expect(raises(url, plan(CARA, SAT, 'maybe', LOOM))).toBe(true)
      expect(raises(url, plan(CARA, SAT, 'planned', null))).toBe(true)
      expect(raises(url, plan(CARA, SAT, 'skipped', LOOM))).toBe(true)
      expect(raises(url, plan(BEN, SAT, 'skipped', null))).toBe(true)
      expect(raises(url, plan(BEN, NEXT_SAT, 'skipped', null))).toBe(false)
    })
  })

  it('cascades from the profile and the listing', async () => {
    await withMigrated('t414_cascade', (url) => {
      exec(url, plan(CARA, SAT, 'planned', LOOM))
      exec(url, `DELETE FROM notification_prefs WHERE user_id = '${BEN}'; DELETE FROM profiles WHERE id = '${BEN}';`)
      expect(last(exec(url, `SELECT count(*) FROM saturday_plans;`))).toBe('1')
      exec(url, `DELETE FROM listings WHERE id = '${LOOM}';`)
      expect(last(exec(url, `SELECT count(*) FROM saturday_plans;`))).toBe('0')
    })
  })

  it('adds the reminder switch off for everyone, and the send kind', async () => {
    await withMigrated('t414_notify', (url) => {
      expect(last(exec(url, `SELECT count(*) FROM notification_prefs WHERE saturday_plan = false;`))).toBe('2')
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'saturday_plan', 'saturday:${SAT}');`)).toBe(false)
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'new_post', 'post:1');`)).toBe(false)
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'saturday', 'x');`)).toBe(true)
    })
  })

  it('lands without the 361 tables', async () => {
    await withScratchDb('t414_bare', (url) => {
      exec(url, BASE)
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'saturday_plans';`))).toBe('1')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t414_idem', (url) => {
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      exec(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'saturday_plan', 'saturday:${SAT}');`)
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+(DROP TABLE|DELETE FROM|ALTER TABLE)/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'saturday_plans';`))).toBe('0')
      expect(
        last(exec(url, `SELECT count(*) FROM information_schema.columns WHERE table_name = 'notification_prefs' AND column_name = 'saturday_plan';`))
      ).toBe('0')
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'saturday_plan', 'x');`)).toBe(true)
    })
  })
})
