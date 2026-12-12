// =============================================================================
// Migration test: 20261231000000_stores_stockists.sql
// =============================================================================
// Ticket 213. What this pins:
//
//   * A stockist names exactly one product: both ids, or neither, is refused.
//   * One row per store per product, and one store per address + zip (or url),
//     however the address is typed. stores.match_key matches storeMatchKey()
//     in lib/marketplace/stockists.ts.
//   * The public sees approved rows on products it can see, and nothing else:
//     pending, declined, and rows on a hidden product stay out.
//   * An owner reads, adds and removes rows on their own products only (seller
//     page owner, or the claimed directory brand); a new row must be pending
//     and unreviewed; nobody but the service role updates a row.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { storeMatchKey } from '@/lib/marketplace/stockists'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION_211 = path.join(MIGRATIONS_DIR, '20261221000000_directory_brands_departments.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261231000000_stores_stockists.sql')

const ANA = 'a0000000-0000-4000-8000-000000000001' // owns listing L1 (seller)
const BEN = 'a0000000-0000-4000-8000-000000000002' // holds brand B1 (directory)
const LISTING = 'd0000000-0000-4000-8000-000000000001'
const MP_ACTIVE = 'e0000000-0000-4000-8000-000000000001'
const MP_DRAFT = 'e0000000-0000-4000-8000-000000000002'
const BRAND = 'b0000000-0000-4000-8000-000000000001'
const DP_LISTED = 'f0000000-0000-4000-8000-000000000001'
const DP_DRAFT = 'f0000000-0000-4000-8000-000000000002'
const STORE = '50000000-0000-4000-8000-000000000001'
const STORE_ONLINE = '50000000-0000-4000-8000-000000000002'

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE OR REPLACE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${ANA}'), ('${BEN}');
  CREATE TABLE categories (id uuid PRIMARY KEY, slug text NOT NULL, parent_id uuid REFERENCES categories(id));
  CREATE TABLE listings (
    id            uuid PRIMARY KEY,
    category_id   uuid REFERENCES categories(id),
    owner_user_id uuid REFERENCES profiles(id),
    deleted_at    timestamptz
  );
  CREATE TABLE marketplace_products (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id  uuid NOT NULL REFERENCES listings(id),
    name        text NOT NULL,
    category_id uuid REFERENCES categories(id),
    status      text NOT NULL DEFAULT 'draft'
  );

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

  -- The real marketplace_products_read, cut down: the public sees active rows.
  ALTER TABLE marketplace_products ENABLE ROW LEVEL SECURITY;
  CREATE POLICY mp_read ON marketplace_products FOR SELECT USING (status = 'active');
  GRANT SELECT ON marketplace_products TO anon, authenticated;
`

const SEED = `
  INSERT INTO listings (id, owner_user_id) VALUES ('${LISTING}', '${ANA}');
  INSERT INTO marketplace_products (id, listing_id, name, status) VALUES
    ('${MP_ACTIVE}', '${LISTING}', 'Shea Butter', 'active'),
    ('${MP_DRAFT}',  '${LISTING}', 'Draft Soap',  'draft');
  INSERT INTO directory_brands (id, name, slug, source_url, source_note, status, claimed_by) VALUES
    ('${BRAND}', 'Listed Co', 'listed-co', 'https://example.com/a', 'Founder interview', 'listed', '${BEN}');
  INSERT INTO directory_products (id, brand_id, name, global_slug, department, price_low_cents, price_high_cents, status) VALUES
    ('${DP_LISTED}', '${BRAND}', 'Hot Sauce',  'hot-sauce',  'grocery_pantry', 499, 499, 'listed'),
    ('${DP_DRAFT}',  '${BRAND}', 'Draft Rub',  'draft-rub',  'grocery_pantry', 599, 599, 'draft');
  INSERT INTO stores (id, name, banner, kind, address, city, state, zip) VALUES
    ('${STORE}', 'Kroger Ponce', 'Kroger', 'physical', '725 Ponce de Leon Ave NE', 'Atlanta', 'GA', '30306');
  INSERT INTO stores (id, name, kind, url) VALUES
    ('${STORE_ONLINE}', 'Target Online', 'online', 'https://www.target.com/');
`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

const insertRow = (store: string, col: 'marketplace_product_id' | 'directory_product_id', product: string, status = 'pending', by = ANA) =>
  `INSERT INTO stockists (store_id, ${col}, status, source, submitted_by${status === 'approved' ? ', brand_updated_at' : ''})
   VALUES ('${store}', '${product}', '${status}', 'owner', '${by}'${status === 'approved' ? ", now()" : ''})`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION_211)
    applyFile(url, MIGRATION)
    exec(url, SEED)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20261231000000 stores and stockists', () => {
  it('names exactly one product per stockist', async () => {
    await withMigrated('t213_one', (url) => {
      expect(
        raises(
          url,
          `INSERT INTO stockists (store_id, marketplace_product_id, directory_product_id, source)
           VALUES ('${STORE}', '${MP_ACTIVE}', '${DP_LISTED}', 'admin')`
        )
      ).toBe(true)
      expect(raises(url, `INSERT INTO stockists (store_id, source) VALUES ('${STORE}', 'admin')`)).toBe(true)
      expect(raises(url, insertRow(STORE, 'marketplace_product_id', MP_ACTIVE))).toBe(false)
      // An approved row always carries its date.
      expect(raises(url, `UPDATE stockists SET status = 'approved'`)).toBe(true)
    })
  })

  it('keeps one row per store per product, and one store per address', async () => {
    await withMigrated('t213_unique', (url) => {
      exec(url, insertRow(STORE, 'directory_product_id', DP_LISTED))
      expect(raises(url, insertRow(STORE, 'directory_product_id', DP_LISTED))).toBe(true)
      expect(raises(url, insertRow(STORE_ONLINE, 'directory_product_id', DP_LISTED))).toBe(false)

      expect(
        raises(
          url,
          `INSERT INTO stores (name, kind, address, city, state, zip)
           VALUES ('Kroger', 'physical', '725  PONCE de Leon Ave. N.E.', 'Atlanta', 'GA', '30306-1234')`
        )
      ).toBe(true)
      expect(raises(url, `INSERT INTO stores (name, kind, url) VALUES ('Target', 'online', 'https://target.com')`)).toBe(true)
      expect(raises(url, `INSERT INTO stores (name, kind, address, city, state) VALUES ('X', 'physical', '1 Main', 'A', 'GA')`)).toBe(true)
      expect(raises(url, `INSERT INTO stores (name, kind, url) VALUES ('X', 'online', 'http://x.com')`)).toBe(true)
    })
  })

  it('stores the same match key the code looks up', async () => {
    await withMigrated('t213_key', (url) => {
      const rows = query<{ kind: 'physical' | 'online'; address: string | null; zip: string | null; url: string | null; match_key: string }>(
        url,
        `SELECT kind, address, zip, url, match_key FROM stores ORDER BY kind`
      )
      expect(rows).toHaveLength(2)
      for (const r of rows) expect(storeMatchKey(r)).toBe(r.match_key)
      expect(storeMatchKey({ kind: 'physical', address: '725  PONCE de Leon Ave. N.E.', zip: '30306-1234' })).toBe(rows.find((r) => r.kind === 'physical')!.match_key)
    })
  })

  it('shows the public approved rows on products it can see, and nothing else', async () => {
    await withMigrated('t213_public', (url) => {
      exec(url, insertRow(STORE, 'directory_product_id', DP_LISTED, 'approved', BEN))
      exec(url, insertRow(STORE_ONLINE, 'directory_product_id', DP_LISTED, 'pending', BEN))
      exec(url, insertRow(STORE, 'directory_product_id', DP_DRAFT, 'approved', BEN))
      exec(url, insertRow(STORE, 'marketplace_product_id', MP_ACTIVE, 'approved'))
      exec(url, insertRow(STORE_ONLINE, 'marketplace_product_id', MP_ACTIVE, 'declined'))
      exec(url, insertRow(STORE, 'marketplace_product_id', MP_DRAFT, 'approved'))

      const anon = last(exec(url, as('anon', '', `SELECT count(*) FROM stockists;`)))
      expect(anon).toBe('2')
      const stranger = last(exec(url, as('authenticated', 'a0000000-0000-4000-8000-0000000000ff', `SELECT count(*) FROM stockists;`)))
      expect(stranger).toBe('2')
      expect(last(exec(url, as('anon', '', `SELECT count(*) FROM stores;`)))).toBe('2')
    })
  })

  it('lets an owner read, add and remove rows on their own products only', async () => {
    await withMigrated('t213_owner', (url) => {
      // Ana owns the seller products; Ben holds the directory brand.
      expect(raises(url, as('authenticated', ANA, insertRow(STORE, 'marketplace_product_id', MP_DRAFT)))).toBe(false)
      expect(raises(url, as('authenticated', ANA, insertRow(STORE, 'directory_product_id', DP_LISTED)))).toBe(true)
      expect(raises(url, as('authenticated', BEN, insertRow(STORE, 'directory_product_id', DP_DRAFT, 'pending', BEN)))).toBe(false)
      expect(raises(url, as('authenticated', BEN, insertRow(STORE, 'marketplace_product_id', MP_ACTIVE, 'pending', BEN)))).toBe(true)

      // A new row is pending, from the owner, unreviewed.
      expect(raises(url, as('authenticated', ANA, insertRow(STORE_ONLINE, 'marketplace_product_id', MP_DRAFT, 'approved')))).toBe(true)
      expect(raises(url, as('authenticated', ANA, insertRow(STORE_ONLINE, 'marketplace_product_id', MP_DRAFT, 'pending', BEN)))).toBe(true)

      // Each sees their own pending row (on a draft product); nobody updates.
      expect(last(exec(url, as('authenticated', ANA, `SELECT count(*) FROM stockists;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM stockists;`)))).toBe('1')
      expect(raises(url, as('authenticated', ANA, `UPDATE stockists SET brand_updated_at = now()`))).toBe(true)

      // Ana can't remove Ben's row; she can remove her own.
      exec(url, as('authenticated', ANA, `DELETE FROM stockists WHERE directory_product_id = '${DP_DRAFT}';`))
      expect(last(exec(url, `SELECT count(*) FROM stockists WHERE directory_product_id = '${DP_DRAFT}';`))).toBe('1')
      exec(url, as('authenticated', ANA, `DELETE FROM stockists WHERE marketplace_product_id = '${MP_DRAFT}';`))
      expect(last(exec(url, `SELECT count(*) FROM stockists WHERE marketplace_product_id = '${MP_DRAFT}';`))).toBe('0')

      // Signed out writes nothing; nobody but the service role writes stores.
      expect(raises(url, as('anon', '', insertRow(STORE, 'directory_product_id', DP_LISTED)))).toBe(true)
      expect(raises(url, as('authenticated', ANA, `INSERT INTO stores (name, kind, url) VALUES ('Y', 'online', 'https://y.com')`))).toBe(true)
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t213_down', (url) => {
      applyFile(url, MIGRATION)
      const header = fs.readFileSync(MIGRATION, 'utf8')
      const down = header
        .split('\n')
        .filter((l) => /^--\s+(DROP|ALTER) /.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: number }>(
        url,
        `SELECT (SELECT count(*) FROM information_schema.tables WHERE table_name IN ('stores', 'stockists'))
              + (SELECT count(*) FROM pg_proc WHERE proname = 'stockist_product_owned') AS n`
      )[0]!
      expect(Number(left.n)).toBe(0)
    })
  })
})
