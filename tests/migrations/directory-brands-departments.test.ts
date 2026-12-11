// =============================================================================
// Migration test: 20261221000000_directory_brands_departments.sql
// =============================================================================
// Ticket 211. What this pins:
//
//   * Signed out (and signed in), a draft or hidden brand or product reads as
//     nothing; a listed product of a hidden brand reads as nothing too.
//   * The price range CHECK rejects a high end below the low end, and a zero low.
//   * A listed brand can't have an empty source (the DB half of 422
//     SOURCE_REQUIRED; the admin route is the first half).
//   * Every existing marketplace_products row has a department after the
//     backfill, mapped from the top-level category (product first, then page).
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261221000000_directory_brands_departments.sql')

const FOOD = 'c0000000-0000-4000-8000-000000000001'
const CAFES = 'c0000000-0000-4000-8000-000000000002'
const FASHION = 'c0000000-0000-4000-8000-000000000003'
const DESIGN = 'c0000000-0000-4000-8000-000000000004'
const CAFE_PAGE = 'a0000000-0000-4000-8000-000000000001'
const DESIGN_PAGE = 'a0000000-0000-4000-8000-000000000002'

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE OR REPLACE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

  CREATE TABLE profiles (id uuid PRIMARY KEY);
  CREATE TABLE categories (id uuid PRIMARY KEY, slug text NOT NULL, parent_id uuid REFERENCES categories(id));
  INSERT INTO categories VALUES
    ('${FOOD}', 'food-dining', NULL),
    ('${CAFES}', 'cafes-coffee', '${FOOD}'),
    ('${FASHION}', 'fashion-apparel', NULL),
    ('${DESIGN}', 'creative-media', NULL);

  CREATE TABLE listings (id uuid PRIMARY KEY, category_id uuid REFERENCES categories(id));
  INSERT INTO listings VALUES ('${CAFE_PAGE}', '${CAFES}'), ('${DESIGN_PAGE}', '${DESIGN}');

  CREATE TABLE marketplace_products (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id  uuid NOT NULL REFERENCES listings(id),
    name        text NOT NULL,
    category_id uuid REFERENCES categories(id)
  );
  INSERT INTO marketplace_products (listing_id, name, category_id) VALUES
    ('${CAFE_PAGE}',   'coffee',  NULL),
    ('${CAFE_PAGE}',   'tee',     '${FASHION}'),
    ('${DESIGN_PAGE}', 'poster',  NULL);

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
`

// Brands and products across every status pairing. Run as the table owner
// (the service role stand-in), which RLS does not filter.
const SEED = `
  INSERT INTO directory_brands (id, name, slug, source_url, source_note, status) VALUES
    ('b0000000-0000-4000-8000-000000000001', 'Listed Co', 'listed-co', 'https://example.com/a', 'Founder interview', 'listed'),
    ('b0000000-0000-4000-8000-000000000002', 'Draft Co',  'draft-co',  'https://example.com/b', 'Press piece',       'draft'),
    ('b0000000-0000-4000-8000-000000000003', 'Hidden Co', 'hidden-co', 'https://example.com/c', 'Press piece',       'hidden');
  INSERT INTO directory_products (brand_id, name, global_slug, department, price_low_cents, price_high_cents, status) VALUES
    ('b0000000-0000-4000-8000-000000000001', 'listed-of-listed', 'p1', 'grocery_pantry', 499, 699, 'listed'),
    ('b0000000-0000-4000-8000-000000000001', 'draft-of-listed',  'p2', 'grocery_pantry', 499, 499, 'draft'),
    ('b0000000-0000-4000-8000-000000000001', 'hidden-of-listed', 'p3', 'beauty_hair',    899, 1299, 'hidden'),
    ('b0000000-0000-4000-8000-000000000002', 'listed-of-draft',  'p4', 'beauty_hair',    899, 1299, 'listed'),
    ('b0000000-0000-4000-8000-000000000003', 'listed-of-hidden', 'p5', 'kids_baby',      1500, 2500, 'listed');
`

function as(role: 'anon' | 'authenticated', sql: string): string {
  const uid = role === 'anon' ? '' : '99999999-9999-4999-8999-999999999999'
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

function seen(url: string, table: string, role: 'anon' | 'authenticated'): string[] {
  const out = exec(url, as(role, `SELECT string_agg(name, ',' ORDER BY name) FROM ${table};`))
  return (out.trim().split('\n').pop() ?? '').split(',').filter(Boolean)
}

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20261221000000 directory brands + departments', () => {
  it('backfills a department on every existing product, product category first', async () => {
    await withMigrated('t211_backfill', (url) => {
      const rows = query<{ name: string; department: string | null }>(
        url,
        'SELECT name, department FROM marketplace_products ORDER BY name'
      )
      expect(rows).toEqual([
        { name: 'coffee', department: 'grocery_pantry' }, // page cafes-coffee → food-dining
        { name: 'poster', department: 'home_kitchen' }, // creative-media → fallback
        { name: 'tee', department: 'clothing_shoes' }, // own category wins over the page's
      ])
    })
  })

  it('rejects a department outside the seven', async () => {
    await withMigrated('t211_dept_check', (url) => {
      expect(raises(url, `UPDATE marketplace_products SET department = 'services'`)).toBe(true)
      expect(
        raises(
          url,
          `INSERT INTO directory_brands (name, slug, source_url, source_note) VALUES ('x','x','https://x','y');
           INSERT INTO directory_products (brand_id, name, global_slug, department, price_low_cents, price_high_cents)
           SELECT id, 'x', 'x', 'electronics', 100, 100 FROM directory_brands`
        )
      ).toBe(true)
    })
  })

  it('shows anon and signed-in readers only listed products of listed brands', async () => {
    await withMigrated('t211_rls', (url) => {
      exec(url, SEED)
      for (const role of ['anon', 'authenticated'] as const) {
        expect(seen(url, 'directory_brands', role)).toEqual(['Listed Co'])
        expect(seen(url, 'directory_products', role)).toEqual(['listed-of-listed'])
      }
    })
  })

  it('lets no reader write either table', async () => {
    await withMigrated('t211_no_writes', (url) => {
      exec(url, SEED)
      exec(url, 'GRANT INSERT, UPDATE, DELETE ON directory_brands, directory_products TO anon, authenticated')
      expect(
        raises(url, as('anon', `INSERT INTO directory_brands (name, slug, source_url, source_note) VALUES ('a','a','https://a','b')`))
      ).toBe(true)
      exec(url, as('authenticated', `UPDATE directory_brands SET status = 'listed'`))
      exec(url, as('authenticated', `DELETE FROM directory_products`))
      const after = query<{ status: string }>(url, 'SELECT status FROM directory_brands ORDER BY slug')
      expect(after.map((r) => r.status)).toEqual(['draft', 'hidden', 'listed'])
      expect(query(url, 'SELECT id FROM directory_products')).toHaveLength(5)
    })
  })

  it('rejects a price range whose high end is below the low end, or a zero low', async () => {
    await withMigrated('t211_price', (url) => {
      exec(url, SEED)
      const insert = (low: number, high: number) => `
        INSERT INTO directory_products (brand_id, name, global_slug, department, price_low_cents, price_high_cents)
        VALUES ('b0000000-0000-4000-8000-000000000001', 'x', 'x-${low}-${high}', 'grocery_pantry', ${low}, ${high})`
      expect(raises(url, insert(900, 899))).toBe(true)
      expect(raises(url, insert(0, 500))).toBe(true)
      expect(raises(url, insert(500, 500))).toBe(false)
    })
  })

  it('refuses a listed brand with an empty source', async () => {
    await withMigrated('t211_source', (url) => {
      expect(
        raises(
          url,
          `INSERT INTO directory_brands (name, slug, source_url, source_note, status) VALUES ('a','a','  ','note','listed')`
        )
      ).toBe(true)
      expect(
        raises(
          url,
          `INSERT INTO directory_brands (name, slug, source_url, source_note, status) VALUES ('a','a','https://a','','listed')`
        )
      ).toBe(true)
      // A draft may be saved while the source is still being found.
      expect(
        raises(url, `INSERT INTO directory_brands (name, slug, source_url, source_note) VALUES ('a','a','','')`)
      ).toBe(false)
    })
  })

  it('is safe to run twice', async () => {
    await withMigrated('t211_twice', (url) => {
      exec(url, SEED)
      applyFile(url, MIGRATION)
      expect(query(url, 'SELECT id FROM directory_products')).toHaveLength(5)
      expect(seen(url, 'directory_products', 'anon')).toEqual(['listed-of-listed'])
    })
  })

  it('the DOWN block removes both tables and both columns', async () => {
    await withMigrated('t211_down', (url) => {
      exec(url, SEED)
      const header = fs.readFileSync(MIGRATION, 'utf8')
      const down = header
        .split('-- DOWN')[1]!
        .split('\n')
        .filter((l) => /^--\s{3}\S/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: string }>(
        url,
        `SELECT table_name AS n FROM information_schema.tables WHERE table_name IN ('directory_brands','directory_products')
         UNION ALL
         SELECT column_name FROM information_schema.columns
          WHERE table_name = 'marketplace_products' AND column_name IN ('department','product_type')`
      )
      expect(left).toEqual([])
      expect(query(url, 'SELECT id FROM marketplace_products')).toHaveLength(3)
    })
  })
})
