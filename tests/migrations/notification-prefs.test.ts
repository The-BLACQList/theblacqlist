// =============================================================================
// Migration test: 20270107000000_notification_prefs.sql
// =============================================================================
// Ticket 361. What this pins:
//
//   * Every switch is off on a new row: nothing is opted in by default.
//   * A member reads, adds and changes their own prefs row only. Another
//     member sees none of it and can't change it; signed out gets nothing.
//   * The send log is server-only: members and signed out can't read or write
//     it. The same (user, kind, ref) can't be logged twice.
//   * The CHECKs: an IANA-shaped time zone, a known kind, a ref of 1 to 200.
//   * Deleting the profile removes both rows through the CASCADE alone.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270107000000_notification_prefs.sql')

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
    exec(url, `INSERT INTO notification_prefs (user_id) VALUES ('${BEN}');`)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270107000000 notification prefs', () => {
  it('starts every switch off', async () => {
    await withMigrated('t361_defaults', (url) => {
      expect(
        last(
          exec(
            url,
            `SELECT (weekly_edit OR owner_weekly OR list_alerts OR back_in_stock OR business_replied OR reorder)::text
               FROM notification_prefs WHERE user_id = '${BEN}';`
          )
        )
      ).toBe('false')
    })
  })

  it('lets a member read, add and change their own row', async () => {
    await withMigrated('t361_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM notification_prefs;`)))).toBe('1')
      exec(
        url,
        as(
          'authenticated',
          BEN,
          `UPDATE notification_prefs SET weekly_edit = true, timezone = 'America/Chicago' WHERE user_id = '${BEN}';`
        )
      )
      expect(last(exec(url, `SELECT weekly_edit || ' ' || timezone FROM notification_prefs WHERE user_id = '${BEN}';`))).toBe(
        'true America/Chicago'
      )
      expect(
        raises(url, as('authenticated', CARA, `INSERT INTO notification_prefs (user_id, reorder) VALUES ('${CARA}', true);`))
      ).toBe(false)
    })
  })

  it("keeps one member out of another's row", async () => {
    await withMigrated('t361_other', (url) => {
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM notification_prefs;`)))).toBe('0')
      exec(url, as('authenticated', CARA, `UPDATE notification_prefs SET weekly_edit = true WHERE user_id = '${BEN}';`))
      expect(last(exec(url, `SELECT weekly_edit FROM notification_prefs WHERE user_id = '${BEN}';`))).toBe('f')
      expect(
        raises(url, as('authenticated', CARA, `INSERT INTO notification_prefs (user_id) VALUES ('${BEN}');`))
      ).toBe(true)
      expect(
        raises(url, as('authenticated', BEN, `UPDATE notification_prefs SET user_id = '${CARA}' WHERE user_id = '${BEN}';`))
      ).toBe(true)
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t361_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM notification_prefs;`))).toBe(true)
      expect(raises(url, as('anon', '', `INSERT INTO notification_prefs (user_id) VALUES ('${CARA}');`))).toBe(true)
      expect(raises(url, as('anon', '', `SELECT count(*) FROM notification_sends;`))).toBe(true)
    })
  })

  it('keeps the send log server-only and once per user, kind and ref', async () => {
    await withMigrated('t361_sends', (url) => {
      const log = `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'weekly_edit', '2027-W03');`
      expect(raises(url, as('authenticated', BEN, log))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `SELECT count(*) FROM notification_sends;`))).toBe(true)
      expect(raises(url, log)).toBe(false)
      expect(raises(url, log)).toBe(true)
      expect(
        raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'weekly_edit', '2027-W04');`)
      ).toBe(false)
    })
  })

  it('holds the shape: time zone, kind and ref', async () => {
    await withMigrated('t361_checks', (url) => {
      const tz = (v: string) => `UPDATE notification_prefs SET timezone = '${v}' WHERE user_id = '${BEN}';`
      expect(raises(url, tz('America/Argentina/Buenos_Aires'))).toBe(false)
      expect(raises(url, tz('Etc/GMT+5'))).toBe(false)
      expect(raises(url, tz('UTC'))).toBe(false)
      expect(raises(url, tz('not a zone'))).toBe(true)
      expect(raises(url, tz("x'; DROP"))).toBe(true)
      expect(
        raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'marketing', 'x');`)
      ).toBe(true)
      expect(raises(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'reorder', '');`)).toBe(true)
    })
  })

  it('cascades from the profile', async () => {
    await withMigrated('t361_cascade', (url) => {
      exec(url, `INSERT INTO notification_sends (user_id, kind, ref) VALUES ('${BEN}', 'reorder', 'l1:2027-01-10');`)
      exec(url, `DELETE FROM profiles WHERE id = '${BEN}';`)
      expect(last(exec(url, `SELECT count(*) FROM notification_prefs;`))).toBe('0')
      expect(last(exec(url, `SELECT count(*) FROM notification_sends;`))).toBe('0')
    })
  })

  it('runs twice and comes down clean', async () => {
    await withMigrated('t361_idem', (url) => {
      expect(raises(url, fs.readFileSync(MIGRATION, 'utf8'))).toBe(false)
      const header = fs.readFileSync(MIGRATION, 'utf8')
      const down = header
        .split('\n')
        .filter((l) => /^--\s+DROP TABLE/.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      expect(
        last(exec(url, `SELECT count(*) FROM pg_tables WHERE tablename IN ('notification_prefs', 'notification_sends');`))
      ).toBe('0')
    })
  })
})
