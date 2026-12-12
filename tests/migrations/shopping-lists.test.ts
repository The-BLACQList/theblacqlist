// =============================================================================
// Migration test: 20270102000000_shopping_lists.sql
// =============================================================================
// Ticket 219. What this pins:
//
//   * A shopper reads, adds, changes and deletes their own lists only. Another
//     shopper sees none of them and can't change or delete them; nobody can
//     save a list as someone else or hand a list to someone else.
//   * Signed out reads and writes nothing.
//   * The CHECKs: 1 to 30 lines, a name of 1 to 60 characters, a weekly label
//     with a day 0 to 6 or neither, a snapshot object.
//   * Deleting the profile removes the lists through the CASCADE alone: no
//     trigger sits on shopping_lists (the 245 gotcha).
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270102000000_shopping_lists.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'
const LIST_BEN = 'f0000000-0000-4000-8000-000000000001'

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

const ITEMS = `'[{"text":"eggs","chosen_kind":null,"chosen_id":null},{"text":"hot sauce","chosen_kind":"seller","chosen_id":"e0000000-0000-4000-8000-000000000001"}]'`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

const save = (uid: string, name = 'Weekly Groceries', items = ITEMS, extra = '', extraValues = '') =>
  `INSERT INTO shopping_lists (profile_id, name, items${extra}) VALUES ('${uid}', '${name}', ${items}::jsonb${extraValues});`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    exec(
      url,
      `INSERT INTO shopping_lists (id, profile_id, name, items) VALUES ('${LIST_BEN}', '${BEN}', 'Ben Weekly', ${ITEMS}::jsonb);`
    )
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270102000000 shopping lists', () => {
  it('lets a shopper read, add, change and delete their own lists', async () => {
    await withMigrated('t219_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM shopping_lists;`)))).toBe('1')
      expect(raises(url, as('authenticated', BEN, save(BEN)))).toBe(false)
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM shopping_lists;`)))).toBe('2')
      exec(
        url,
        as(
          'authenticated',
          BEN,
          `UPDATE shopping_lists SET name = 'Sunday Run', repeat_label = 'weekly', repeat_day = 0 WHERE id = '${LIST_BEN}';`
        )
      )
      expect(last(exec(url, `SELECT name || ' ' || repeat_day FROM shopping_lists WHERE id = '${LIST_BEN}';`))).toBe('Sunday Run 0')
      exec(url, as('authenticated', BEN, `DELETE FROM shopping_lists WHERE id = '${LIST_BEN}';`))
      expect(last(exec(url, `SELECT count(*) FROM shopping_lists WHERE id = '${LIST_BEN}';`))).toBe('0')
    })
  })

  it("keeps one shopper out of another's lists", async () => {
    await withMigrated('t219_other', (url) => {
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM shopping_lists;`)))).toBe('0')
      exec(url, as('authenticated', CARA, `UPDATE shopping_lists SET name = 'Mine Now' WHERE id = '${LIST_BEN}';`))
      exec(url, as('authenticated', CARA, `DELETE FROM shopping_lists WHERE id = '${LIST_BEN}';`))
      expect(last(exec(url, `SELECT name FROM shopping_lists WHERE id = '${LIST_BEN}';`))).toBe('Ben Weekly')
      // Not as someone else, and not handed to someone else.
      expect(raises(url, as('authenticated', CARA, save(BEN)))).toBe(true)
      expect(
        raises(url, as('authenticated', BEN, `UPDATE shopping_lists SET profile_id = '${CARA}' WHERE id = '${LIST_BEN}';`))
      ).toBe(true)
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t219_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM shopping_lists;`))).toBe(true)
      expect(raises(url, as('anon', '', save(BEN)))).toBe(true)
      expect(raises(url, as('anon', '', `DELETE FROM shopping_lists;`))).toBe(true)
    })
  })

  it('holds the shape: lines, name, repeat and snapshot', async () => {
    await withMigrated('t219_checks', (url) => {
      const lines = (n: number) =>
        `'${JSON.stringify(Array.from({ length: n }, (_, i) => ({ text: `item ${i}`, chosen_kind: null, chosen_id: null })))}'`
      expect(raises(url, save(BEN, 'Thirty', lines(30)))).toBe(false)
      expect(raises(url, save(BEN, 'Thirty One', lines(31)))).toBe(true)
      expect(raises(url, save(BEN, 'Empty', `'[]'`))).toBe(true)
      expect(raises(url, save(BEN, 'Object', `'{}'`))).toBe(true)
      expect(raises(url, save(BEN, '   '))).toBe(true)
      expect(raises(url, save(BEN, 'x'.repeat(61)))).toBe(true)
      expect(raises(url, save(BEN, 'Sun', ITEMS, ', repeat_label, repeat_day', `, 'weekly', 0`))).toBe(false)
      expect(raises(url, save(BEN, 'Sat', ITEMS, ', repeat_label, repeat_day', `, 'weekly', 6`))).toBe(false)
      expect(raises(url, save(BEN, 'Day 7', ITEMS, ', repeat_label, repeat_day', `, 'weekly', 7`))).toBe(true)
      expect(raises(url, save(BEN, 'No Day', ITEMS, ', repeat_label', `, 'weekly'`))).toBe(true)
      expect(raises(url, save(BEN, 'No Label', ITEMS, ', repeat_day', `, 2`))).toBe(true)
      expect(raises(url, save(BEN, 'Daily', ITEMS, ', repeat_label, repeat_day', `, 'daily', 2`))).toBe(true)
      expect(
        raises(url, save(BEN, 'Snap', ITEMS, ', last_snapshot', `, '{"v":1,"items":[],"stores":[]}'::jsonb`))
      ).toBe(false)
      expect(raises(url, save(BEN, 'Bad Snap', ITEMS, ', last_snapshot', `, '[]'::jsonb`))).toBe(true)
      expect(raises(url, save(BEN, 'Bad Source', ITEMS, ', source', `, 'import'`))).toBe(true)
    })
  })

  it('removes the lists when the profile is deleted, with no trigger involved', async () => {
    await withMigrated('t219_cascade', (url) => {
      exec(url, as('authenticated', CARA, save(CARA) + save(CARA, 'Party')))
      const triggers = query<{ n: number }>(
        url,
        `SELECT count(*) AS n FROM pg_trigger WHERE tgrelid = 'shopping_lists'::regclass AND NOT tgisinternal`
      )[0]!
      expect(Number(triggers.n)).toBe(0)

      exec(url, `DELETE FROM profiles WHERE id = '${CARA}';`)
      expect(last(exec(url, `SELECT count(*) FROM shopping_lists WHERE profile_id = '${CARA}';`))).toBe('0')
      expect(last(exec(url, `SELECT count(*) FROM shopping_lists;`))).toBe('1')
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t219_down', (url) => {
      applyFile(url, MIGRATION)
      expect(last(exec(url, `SELECT count(*) FROM shopping_lists;`))).toBe('1')
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+(DROP|ALTER) /.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: number }>(
        url,
        `SELECT count(*) AS n FROM information_schema.tables WHERE table_name = 'shopping_lists'`
      )[0]!
      expect(Number(left.n)).toBe(0)
      expect(last(exec(url, `SELECT count(*) FROM profiles;`))).toBe('2')
    })
  })
})
