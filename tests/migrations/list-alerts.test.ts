// =============================================================================
// Migration test: 20270108000000_list_alerts.sql
// =============================================================================
// Ticket 364. What this pins:
//
//   * A list's new columns: Remind Me off by default and only with a repeat
//     day; the two snapshots are objects or null. The shopper still changes
//     their own list under the 219 policies.
//   * A variant that can be bought again writes one stock_events row: from 0,
//     from off, from unpriced. A change that leaves it sellable (or not)
//     writes none, and a second restock before the cron runs adds none.
//   * A seller's own client can restock (the trigger is SECURITY DEFINER) but
//     members and signed out can't read or write stock_events.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, withScratchDb } from './helpers'

const LISTS = path.join(MIGRATIONS_DIR, '20270102000000_shopping_lists.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20270108000000_list_alerts.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const PRODUCT = 'b0000000-0000-4000-8000-000000000001'
const V_ZERO = 'c0000000-0000-4000-8000-000000000001'
const V_OFF = 'c0000000-0000-4000-8000-000000000002'
const V_UNPRICED = 'c0000000-0000-4000-8000-000000000003'
const V_ON = 'c0000000-0000-4000-8000-000000000004'
const LIST = 'd0000000-0000-4000-8000-000000000001'

// product_variants as 221 left it, the columns the trigger reads. RLS lets
// any signed-in user update here: the real table limits it to the seller,
// which is beside the point of this test.
const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${BEN}');
  CREATE TABLE marketplace_products (id uuid PRIMARY KEY);
  INSERT INTO marketplace_products VALUES ('${PRODUCT}');
  CREATE TABLE product_variants (
    id          uuid PRIMARY KEY,
    product_id  uuid NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
    price_cents integer,
    stock_mode  text NOT NULL DEFAULT 'tracked',
    quantity    integer NOT NULL DEFAULT 0,
    is_active   boolean NOT NULL DEFAULT true
  );
  INSERT INTO product_variants (id, product_id, price_cents, quantity, is_active) VALUES
    ('${V_ZERO}', '${PRODUCT}', 1000, 0, true),
    ('${V_OFF}', '${PRODUCT}', 1000, 5, false),
    ('${V_UNPRICED}', '${PRODUCT}', NULL, 5, true),
    ('${V_ON}', '${PRODUCT}', 1000, 3, true);
  ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
  CREATE POLICY pv_any ON product_variants FOR ALL TO authenticated USING (true) WITH CHECK (true);
  GRANT SELECT, UPDATE ON product_variants TO authenticated;
`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

/** The error psql printed, or '' when the statement ran. */
function raises(url: string, sql: string): string {
  try {
    exec(url, sql)
    return ''
  } catch (err) {
    return String((err as { stderr?: string }).stderr ?? err)
  }
}
const events = (url: string, variant: string) =>
  last(exec(url, `SELECT count(*) FROM stock_events WHERE variant_id = '${variant}';`))

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, LISTS)
    applyFile(url, MIGRATION)
    exec(
      url,
      `INSERT INTO shopping_lists (id, profile_id, name, items)
       VALUES ('${LIST}', '${BEN}', 'Pantry', '[{"text":"shea butter","chosen_kind":"seller","chosen_id":"${PRODUCT}"}]');`
    )
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270108000000 list alerts', () => {
  it('starts Remind Me off and allows it only with a repeat day', async () => {
    await withMigrated('t364_remind', (url) => {
      expect(last(exec(url, `SELECT remind::text FROM shopping_lists WHERE id = '${LIST}';`))).toBe('false')
      expect(raises(url, `UPDATE shopping_lists SET remind = true WHERE id = '${LIST}';`)).toMatch(/shopping_lists_remind/)
      exec(
        url,
        as(
          'authenticated',
          BEN,
          `UPDATE shopping_lists SET repeat_label = 'weekly', repeat_day = 0, remind = true WHERE id = '${LIST}';`
        )
      )
      expect(last(exec(url, `SELECT remind::text FROM shopping_lists WHERE id = '${LIST}';`))).toBe('true')
      expect(
        raises(url, `UPDATE shopping_lists SET repeat_label = NULL, repeat_day = NULL WHERE id = '${LIST}';`)
      ).toMatch(/shopping_lists_remind/)
    })
  })

  it('keeps the snapshots objects or null', async () => {
    await withMigrated('t364_snap', (url) => {
      exec(
        url,
        as(
          'authenticated',
          BEN,
          `UPDATE shopping_lists SET seen_snapshot = '{"v":1,"items":[],"stores":[]}', seen_at = now(),
             alert_snapshot = '{"v":1,"items":[],"stores":[]}' WHERE id = '${LIST}';`
        )
      )
      expect(raises(url, `UPDATE shopping_lists SET seen_snapshot = '[]' WHERE id = '${LIST}';`)).toMatch(
        /shopping_lists_seen_snapshot/
      )
      expect(raises(url, `UPDATE shopping_lists SET alert_snapshot = '1' WHERE id = '${LIST}';`)).toMatch(
        /shopping_lists_alert_snapshot/
      )
    })
  })

  it('writes one event when a variant can be bought again', async () => {
    await withMigrated('t364_events', (url) => {
      exec(url, `UPDATE product_variants SET quantity = 4 WHERE id = '${V_ZERO}';`)
      exec(url, `UPDATE product_variants SET is_active = true WHERE id = '${V_OFF}';`)
      exec(url, `UPDATE product_variants SET price_cents = 900 WHERE id = '${V_UNPRICED}';`)
      expect(events(url, V_ZERO)).toBe('1')
      expect(events(url, V_OFF)).toBe('1')
      expect(events(url, V_UNPRICED)).toBe('1')
      expect(last(exec(url, `SELECT product_id FROM stock_events WHERE variant_id = '${V_ZERO}';`))).toBe(PRODUCT)
    })
  })

  it('writes nothing when nothing came back, and one open event per variant', async () => {
    await withMigrated('t364_quiet', (url) => {
      exec(url, `UPDATE product_variants SET quantity = 9 WHERE id = '${V_ON}';`)
      exec(url, `UPDATE product_variants SET quantity = 0 WHERE id = '${V_ON}';`)
      expect(events(url, V_ON)).toBe('0')

      exec(url, `UPDATE product_variants SET quantity = 2 WHERE id = '${V_ZERO}';`)
      exec(url, `UPDATE product_variants SET quantity = 0 WHERE id = '${V_ZERO}';`)
      exec(url, `UPDATE product_variants SET quantity = 1 WHERE id = '${V_ZERO}';`)
      expect(events(url, V_ZERO)).toBe('1')

      exec(url, `UPDATE stock_events SET processed_at = now() WHERE variant_id = '${V_ZERO}';`)
      exec(url, `UPDATE product_variants SET quantity = 0 WHERE id = '${V_ZERO}';`)
      exec(url, `UPDATE product_variants SET quantity = 1 WHERE id = '${V_ZERO}';`)
      expect(events(url, V_ZERO)).toBe('2')
    })
  })

  it('lets a signed-in seller restock but keeps stock_events from members', async () => {
    await withMigrated('t364_rls', (url) => {
      exec(url, as('authenticated', BEN, `UPDATE product_variants SET quantity = 3 WHERE id = '${V_ZERO}';`))
      expect(events(url, V_ZERO)).toBe('1')
      expect(raises(url, as('authenticated', BEN, `SELECT count(*) FROM stock_events;`))).toMatch(/permission denied/)
      expect(raises(url, as('anon', BEN, `SELECT count(*) FROM stock_events;`))).toMatch(/permission denied/)
      expect(
        raises(
          url,
          as('authenticated', BEN, `INSERT INTO stock_events (variant_id, product_id) VALUES ('${V_ON}', '${PRODUCT}');`)
        )
      ).toMatch(/permission denied/)
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t364_twice', (url) => {
      applyFile(url, MIGRATION)
      const sql = fs.readFileSync(MIGRATION, 'utf8')
      const down = (sql.split('-- DOWN')[1] ?? '')
        .split('-- ====')[0]!
        .split('\n')
        .filter((l) => l.startsWith('--   '))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      expect(last(exec(url, `SELECT to_regclass('stock_events') IS NULL;`))).toBe('t')
      expect(
        last(
          exec(
            url,
            `SELECT count(*) FROM information_schema.columns
              WHERE table_name = 'shopping_lists' AND column_name IN ('remind', 'seen_snapshot', 'seen_at', 'alert_snapshot');`
          )
        )
      ).toBe('0')
      exec(url, `UPDATE product_variants SET quantity = 5 WHERE id = '${V_ZERO}';`)
    })
  })
})
