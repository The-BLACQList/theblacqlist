// =============================================================================
// Migration test: 20270111000000_product_saves.sql
// =============================================================================
// Track 3d Save Products. What this pins:
//
//   * A shopper reads, adds and removes their own saves only. Another shopper
//     sees none of them and can't remove them; nobody saves as someone else.
//   * Nobody can change a save: there is no UPDATE.
//   * Signed out reads and writes nothing.
//   * One item per row, seller or directory, and one save per item.
//   * Deleting the profile or the item removes the save through the CASCADE
//     alone: no trigger sits on product_saves (the 245 gotcha).
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270111000000_product_saves.sql')

const BEN = 'a0000000-0000-4000-8000-000000000002'
const CARA = 'a0000000-0000-4000-8000-000000000003'
const MUG = 'e0000000-0000-4000-8000-000000000001'
const PRINT = 'e0000000-0000-4000-8000-000000000002'
const SAUCE = 'd0000000-0000-4000-8000-000000000001'

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${BEN}'), ('${CARA}');
  CREATE TABLE marketplace_products (id uuid PRIMARY KEY);
  INSERT INTO marketplace_products VALUES ('${MUG}'), ('${PRINT}');
  CREATE TABLE directory_products (id uuid PRIMARY KEY);
  INSERT INTO directory_products VALUES ('${SAUCE}');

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

const saveSeller = (uid: string, id = MUG) => `INSERT INTO product_saves (profile_id, product_id) VALUES ('${uid}', '${id}');`
const saveDirectory = (uid: string, id = SAUCE) =>
  `INSERT INTO product_saves (profile_id, directory_product_id) VALUES ('${uid}', '${id}');`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    exec(url, saveSeller(BEN))
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270111000000 product saves', () => {
  it('lets a shopper read, add and remove their own saves', async () => {
    await withMigrated('t3d_own', (url) => {
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM product_saves;`)))).toBe('1')
      expect(raises(url, as('authenticated', BEN, saveDirectory(BEN)))).toBe(false)
      expect(raises(url, as('authenticated', BEN, saveSeller(BEN, PRINT)))).toBe(false)
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM product_saves;`)))).toBe('3')
      exec(url, as('authenticated', BEN, `DELETE FROM product_saves WHERE product_id = '${MUG}';`))
      expect(last(exec(url, `SELECT count(*) FROM product_saves WHERE product_id = '${MUG}';`))).toBe('0')
    })
  })

  it("keeps one shopper out of another's saves, and nobody changes a save", async () => {
    await withMigrated('t3d_other', (url) => {
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM product_saves;`)))).toBe('0')
      exec(url, as('authenticated', CARA, `DELETE FROM product_saves;`))
      expect(last(exec(url, `SELECT count(*) FROM product_saves;`))).toBe('1')
      expect(raises(url, as('authenticated', CARA, saveSeller(BEN, PRINT)))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE product_saves SET profile_id = '${CARA}';`))).toBe(true)
      expect(raises(url, as('authenticated', BEN, `UPDATE product_saves SET product_id = '${PRINT}';`))).toBe(true)
    })
  })

  it('gives signed out nothing', async () => {
    await withMigrated('t3d_anon', (url) => {
      expect(raises(url, as('anon', '', `SELECT count(*) FROM product_saves;`))).toBe(true)
      expect(raises(url, as('anon', '', saveSeller(BEN, PRINT)))).toBe(true)
      expect(raises(url, as('anon', '', `DELETE FROM product_saves;`))).toBe(true)
    })
  })

  it('holds one item per row and one save per item', async () => {
    await withMigrated('t3d_checks', (url) => {
      expect(raises(url, saveSeller(BEN))).toBe(true)
      expect(raises(url, saveDirectory(BEN))).toBe(false)
      expect(raises(url, saveDirectory(BEN))).toBe(true)
      expect(raises(url, saveSeller(CARA))).toBe(false)
      expect(raises(url, `INSERT INTO product_saves (profile_id) VALUES ('${CARA}');`)).toBe(true)
      expect(
        raises(
          url,
          `INSERT INTO product_saves (profile_id, product_id, directory_product_id) VALUES ('${CARA}', '${PRINT}', '${SAUCE}');`
        )
      ).toBe(true)
      expect(raises(url, saveSeller(CARA, 'e0000000-0000-4000-8000-0000000000ff'))).toBe(true)
    })
  })

  it('removes saves when the profile or the item is deleted, with no trigger involved', async () => {
    await withMigrated('t3d_cascade', (url) => {
      exec(url, saveDirectory(BEN) + saveSeller(CARA) + saveSeller(CARA, PRINT))
      const triggers = query<{ n: number }>(
        url,
        `SELECT count(*) AS n FROM pg_trigger WHERE tgrelid = 'product_saves'::regclass AND NOT tgisinternal`
      )[0]!
      expect(Number(triggers.n)).toBe(0)

      exec(url, `DELETE FROM profiles WHERE id = '${CARA}';`)
      expect(last(exec(url, `SELECT count(*) FROM product_saves WHERE profile_id = '${CARA}';`))).toBe('0')
      exec(url, `DELETE FROM directory_products WHERE id = '${SAUCE}';`)
      expect(last(exec(url, `SELECT count(*) FROM product_saves;`))).toBe('1')
      exec(url, `DELETE FROM marketplace_products WHERE id = '${MUG}';`)
      expect(last(exec(url, `SELECT count(*) FROM product_saves;`))).toBe('0')
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t3d_down', (url) => {
      applyFile(url, MIGRATION)
      expect(last(exec(url, `SELECT count(*) FROM product_saves;`))).toBe('1')
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s+(DROP|ALTER) /.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: number }>(
        url,
        `SELECT count(*) AS n FROM information_schema.tables WHERE table_name = 'product_saves'`
      )[0]!
      expect(Number(left.n)).toBe(0)
      expect(last(exec(url, `SELECT count(*) FROM profiles;`))).toBe('2')
    })
  })
})
