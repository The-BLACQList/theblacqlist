// =============================================================================
// Migration test: 20270115000000_day_plans.sql
// =============================================================================
// Ticket 414 (Plan Your Day). What this pins:
//
//   * A member reads, adds, changes and removes only their own plans, and a
//     change never moves a plan to another member or another date.
//   * Signed out gets nothing.
//   * A plan has a From-Until window (Until after From, Midnight allowed),
//     drives or walks, holds 1 to 8 well-formed stops and up to 4 Busy times
//     that are {starts, ends} and nothing else (no label). One row per member
//     per date, any weekday.
//   * Deleting the profile removes the rows (CASCADE).
//   * notification_prefs.day_plan arrives off for everyone, and
//     notification_sends takes the 'day_plan' kind.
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

const MIGRATION = path.join(MIGRATIONS_DIR, '20270115000000_day_plans.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'
const KILN = 'b0000000-0000-4000-8000-000000000001'
const LOOM = 'b0000000-0000-4000-8000-000000000002'
const SAT = '2026-12-19'
const TUE = '2026-12-22'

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

const stop = (listing: string, starts = '10:00', minutes = 45, kind = 'place') => ({ listing_id: listing, starts, minutes, kind })
const json = (v: unknown) => `'${JSON.stringify(v)}'::jsonb`

type Opts = { from?: string; until?: string; busy?: unknown }
/** A plan with these stops (a listing id is one 45-minute stop at 10:00), 10:00 to 18:00 by default. */
const plan = (user: string, date: string, stops: string | unknown, o: Opts = {}) => {
  const list = typeof stops === 'string' ? [stop(stops)] : stops
  return `INSERT INTO day_plans (user_id, plan_date, start_time, end_time, busy, stops) VALUES ('${user}', '${date}', '${o.from ?? '10:00'}', '${o.until ?? '18:00'}', ${json(o.busy ?? [])}, ${json(list)});`
}
const setStops = (stops: unknown[]) => `stops = ${json(stops)}`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, BASE + NOTIFY)
    applyFile(url, MIGRATION)
    exec(url, plan(BEN, SAT, KILN))
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270115000000 day plans', () => {
  it('lets a member read their own plans and no one else’s', async () => {
    await withMigrated('t414_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM day_plans;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM day_plans;`)))).toBe('0')
    })
  })

  it('lets a member plan, change and clear their own, on any weekday', async () => {
    await withMigrated('t414_cycle', (url) => {
      exec(url, as('authenticated', CARA, plan(CARA, TUE, LOOM, { from: '17:00', until: '22:00' })))
      exec(
        url,
        as(
          'authenticated',
          CARA,
          `UPDATE day_plans SET ${setStops([stop(KILN, '17:30'), stop(LOOM, '19:00', 60)])}, start_time = '17:00', end_time = '24:00', busy = ${json([{ starts: '20:00', ends: '21:00' }])}, travel_mode = 'walk', updated_at = now();`
        )
      )
      expect(last(exec(url, `SELECT stops->1->>'listing_id' || ' ' || travel_mode || ' ' || end_time FROM day_plans WHERE user_id = '${CARA}';`))).toBe(
        `${LOOM} walk 24:00:00`
      )
      exec(url, as('authenticated', CARA, `DELETE FROM day_plans;`))
      expect(last(exec(url, `SELECT count(*) FROM day_plans;`))).toBe('1')
    })
  })

  it('keeps a member off anyone else’s plans', async () => {
    await withMigrated('t414_others', (url) => {
      expect(raises(url, as('authenticated', CARA, plan(BEN, TUE, LOOM)))).toBe(true)
      exec(url, as('authenticated', CARA, `UPDATE day_plans SET ${setStops([stop(LOOM)])};`))
      exec(url, as('authenticated', CARA, `DELETE FROM day_plans;`))
      expect(last(exec(url, `SELECT stops->0->>'listing_id' FROM day_plans WHERE user_id = '${BEN}';`))).toBe(KILN)
    })
  })

  it('never moves a plan to another member or date', async () => {
    await withMigrated('t414_columns', (url) => {
      expect(raises(url, as('authenticated', BEN, `UPDATE day_plans SET plan_date = '${TUE}';`))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE day_plans SET user_id = '${CARA}';`))).toBe(true)
    })
  })

  it('refuses the PostgREST upsert, so the action updates then inserts', async () => {
    await withMigrated('t414_upsert', (url) => {
      // What supabase-js upsert sends: every column in DO UPDATE SET. Refused by the column grant.
      const upsert = `INSERT INTO day_plans (user_id, plan_date, start_time, end_time, travel_mode, stops) VALUES ('${CARA}', '${SAT}', '10:00', '18:00', 'drive', ${json([stop(LOOM)])})
        ON CONFLICT (user_id, plan_date) DO UPDATE SET user_id = EXCLUDED.user_id, plan_date = EXCLUDED.plan_date, stops = EXCLUDED.stops;`
      expect(raises(url, as('authenticated', CARA, upsert))).toBe(true)
      // What the save action sends: update this date's row, insert when none.
      exec(
        url,
        as('authenticated', CARA, `UPDATE day_plans SET start_time = '10:00', end_time = '18:00', busy = '[]', travel_mode = 'drive', ${setStops([stop(LOOM)])}, updated_at = now() WHERE user_id = '${CARA}' AND plan_date = '${SAT}';`)
      )
      exec(url, as('authenticated', CARA, plan(CARA, SAT, LOOM)))
      expect(last(exec(url, `SELECT count(*) FROM day_plans WHERE user_id = '${CARA}';`))).toBe('1')
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t414_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM day_plans;`))).toBe(true)
      expect(raises(url, as('anon', '', plan(CARA, SAT, LOOM)))).toBe(true)
    })
  })

  it('holds the window: Until after From, Midnight allowed, one plan a date', async () => {
    await withMigrated('t414_window', (url) => {
      expect(raises(url, plan(CARA, SAT, LOOM, { from: '18:00', until: '18:00' }))).toBe(true)
      expect(raises(url, plan(CARA, SAT, LOOM, { from: '18:00', until: '10:00' }))).toBe(true)
      expect(raises(url, plan(BEN, SAT, LOOM))).toBe(true)
      expect(raises(url, plan(CARA, SAT, LOOM, { from: '23:30', until: '24:00' }))).toBe(false)
      expect(raises(url, `UPDATE day_plans SET travel_mode = 'fly' WHERE user_id = '${BEN}';`)).toBe(true)
      expect(raises(url, `INSERT INTO day_plans (user_id, plan_date, start_time, stops) VALUES ('${CARA}', '${TUE}', '10:00', ${json([stop(LOOM)])});`)).toBe(true)
    })
  })

  it('holds Busy to up to 4 {starts, ends}, no label', async () => {
    await withMigrated('t414_busy', (url) => {
      const busy = (b: unknown) => plan(CARA, TUE, LOOM, { busy: b })
      const ok = (b: unknown) => {
        const r = raises(url, busy(b))
        exec(url, `DELETE FROM day_plans WHERE user_id = '${CARA}';`)
        return !r
      }
      expect(ok([{ starts: '13:00', ends: '15:00' }])).toBe(true)
      expect(ok([{ starts: '22:00', ends: '24:00' }])).toBe(true)
      expect(ok(Array.from({ length: 4 }, (_, i) => ({ starts: `1${i}:00`, ends: `1${i}:30` })))).toBe(true)
      expect(ok(Array.from({ length: 5 }, (_, i) => ({ starts: `1${i}:00`, ends: `1${i}:30` })))).toBe(false)
      expect(ok([{ starts: '13:00', ends: '15:00', label: 'Soccer Practice' }])).toBe(false)
      expect(ok([{ starts: '15:00', ends: '13:00' }])).toBe(false)
      expect(ok([{ starts: '13:00', ends: '13:00' }])).toBe(false)
      expect(ok([{ starts: '24:00', ends: '24:00' }])).toBe(false)
      expect(ok([{ starts: '9:00', ends: '10:00' }])).toBe(false)
      expect(ok([{ starts: '13:00' }])).toBe(false)
      expect(ok([{ starts: 13, ends: 15 }])).toBe(false)
      expect(ok(['Busy'])).toBe(false)
      expect(ok({ starts: '13:00', ends: '15:00' })).toBe(false)
      // A member's own write is checked the same way.
      expect(raises(url, as('authenticated', BEN, `UPDATE day_plans SET busy = ${json([{ starts: '13:00', ends: '15:00', note: 'x' }])};`))).toBe(true)
    })
  })

  it('holds each stop to its shape, 1 to 8', async () => {
    await withMigrated('t414_stops', (url) => {
      const day = (stops: unknown[]) => plan(CARA, SAT, stops)
      expect(raises(url, day([stop(KILN), stop(LOOM, '11:15', 90, 'event')]))).toBe(false)
      exec(url, `DELETE FROM day_plans WHERE user_id = '${CARA}';`)
      expect(raises(url, day([]))).toBe(true)
      expect(raises(url, day(Array.from({ length: 9 }, () => stop(KILN))))).toBe(true)
      expect(raises(url, day([stop('not-a-uuid')]))).toBe(true)
      expect(raises(url, day([stop(KILN, '25:00')]))).toBe(true)
      expect(raises(url, day([stop(KILN, '9:00')]))).toBe(true)
      expect(raises(url, day([stop(KILN, '10:00', 10)]))).toBe(true)
      expect(raises(url, day([stop(KILN, '10:00', 300)]))).toBe(true)
      expect(raises(url, day([stop(KILN, '10:00', 45, 'party')]))).toBe(true)
      expect(raises(url, day([{ listing_id: KILN, starts: '10:00', minutes: '45', kind: 'place' }]))).toBe(true)
      expect(raises(url, day([{ listing_id: KILN, starts: '10:00', kind: 'place' }]))).toBe(true)
      expect(raises(url, day(['x']))).toBe(true)
      expect(raises(url, plan(CARA, SAT, { a: 1 }))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE day_plans SET ${setStops([stop(KILN, '10:00', 5)])};`))).toBe(true)
    })
  })

  it('cascades from the profile', async () => {
    await withMigrated('t414_cascade', (url) => {
      exec(url, plan(CARA, SAT, LOOM))
      exec(url, `DELETE FROM notification_prefs WHERE user_id = '${BEN}'; DELETE FROM profiles WHERE id = '${BEN}';`)
      expect(last(exec(url, `SELECT count(*) FROM day_plans;`))).toBe('1')
    })
  })

  it('adds the reminder switch off for everyone, and the send kind', async () => {
    await withMigrated('t414_notify', (url) => {
      expect(last(exec(url, `SELECT count(*) FROM notification_prefs WHERE day_plan = false;`))).toBe('2')
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'day_plan', 'plan:${SAT}');`)).toBe(false)
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'new_post', 'post:1');`)).toBe(false)
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'saturday_plan', 'x');`)).toBe(true)
    })
  })

  it('lands without the 361 tables', async () => {
    await withScratchDb('t414_bare', (url) => {
      exec(url, BASE)
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'day_plans';`))).toBe('1')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t414_idem', (url) => {
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      exec(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'day_plan', 'plan:${SAT}');`)
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+(DROP TABLE|DROP FUNCTION|DELETE FROM|ALTER TABLE)/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      expect(last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'day_plans';`))).toBe('0')
      expect(last(exec(url, `SELECT count(*) FROM pg_proc WHERE proname IN ('day_stops_ok', 'day_busy_ok');`))).toBe('0')
      expect(
        last(exec(url, `SELECT count(*) FROM information_schema.columns WHERE table_name = 'notification_prefs' AND column_name = 'day_plan';`))
      ).toBe('0')
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'day_plan', 'x');`)).toBe(true)
    })
  })
})
