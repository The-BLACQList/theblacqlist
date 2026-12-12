// =============================================================================
// Migration test: 20270101000000_my_stores.sql
// =============================================================================
// Ticket 214. What this pins:
//
//   * stores_near_zip() lists active physical stores with an approved,
//     visible stockist within 25 miles of the ZIP's centre, nearest first,
//     with a distance; says known = false for a ZIP not on the list; and
//     leaves out far, closed, unplaced, online and never-approved stores.
//   * shopper_stores: a shopper reads, adds and removes their own picks only;
//     only active physical stores can be picked; one row per store; twenty
//     picks are fine; signed out reads and writes nothing; nobody updates.
//   * Deleting the profile removes the picks through the CASCADE alone: no
//     trigger sits on shopper_stores (the 245 gotcha).
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION_211 = path.join(MIGRATIONS_DIR, '20261221000000_directory_brands_departments.sql')
const MIGRATION_213 = path.join(MIGRATIONS_DIR, '20261231000000_stores_stockists.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20270101000000_my_stores.sql')

const ANA = 'a0000000-0000-4000-8000-000000000001' // seller, owns L1
const BEN = 'a0000000-0000-4000-8000-000000000002' // shopper
const CARA = 'a0000000-0000-4000-8000-000000000003' // shopper who deletes her account
const LISTING = 'd0000000-0000-4000-8000-000000000001'
const MP_ACTIVE = 'e0000000-0000-4000-8000-000000000001'
const MP_DRAFT = 'e0000000-0000-4000-8000-000000000002'

const NEAR = '50000000-0000-4000-8000-000000000001' // ~0.2 mi from 30303's centre
const MID = '50000000-0000-4000-8000-000000000002' // Decatur, ~5 mi
const FAR = '50000000-0000-4000-8000-000000000003' // Athens, ~60 mi
const PENDING_ONLY = '50000000-0000-4000-8000-000000000004'
const CLOSED = '50000000-0000-4000-8000-000000000005'
const NO_POINT = '50000000-0000-4000-8000-000000000006'
const ONLINE = '50000000-0000-4000-8000-000000000007'
const DRAFT_ONLY = '50000000-0000-4000-8000-000000000008' // approved, but on a draft product

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE OR REPLACE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${ANA}'), ('${BEN}'), ('${CARA}');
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

  ALTER TABLE marketplace_products ENABLE ROW LEVEL SECURITY;
  CREATE POLICY mp_read ON marketplace_products FOR SELECT USING (status = 'active');
  GRANT SELECT ON marketplace_products TO anon, authenticated;
`

const physical = (id: string, name: string, address: string, zip: string, lat: string, lng: string, status = 'active') =>
  `INSERT INTO stores (id, name, kind, address, city, state, zip, lat, lng, status)
   VALUES ('${id}', '${name}', 'physical', '${address}', 'Atlanta', 'GA', '${zip}', ${lat}, ${lng}, '${status}');`

const approved = (store: string, product = MP_ACTIVE) =>
  `INSERT INTO stockists (store_id, marketplace_product_id, status, source, brand_updated_at)
   VALUES ('${store}', '${product}', 'approved', 'admin', now());`

const SEED = `
  INSERT INTO us_zips (zip, lat, lng) VALUES ('30303', 33.752845, -84.390226), ('99999', 10, 10);
  INSERT INTO listings (id, owner_user_id) VALUES ('${LISTING}', '${ANA}');
  INSERT INTO marketplace_products (id, listing_id, name, status) VALUES
    ('${MP_ACTIVE}', '${LISTING}', 'Shea Butter', 'active'),
    ('${MP_DRAFT}',  '${LISTING}', 'Draft Soap',  'draft');
  ${physical(NEAR, 'Test Market', '100 Edgewood Ave NE', '30303', '33.7547', '-84.3880')}
  ${physical(MID, 'Decatur Market', '1 Church St', '30030', '33.7748', '-84.2963')}
  ${physical(FAR, 'Athens Market', '1 College Ave', '30601', '33.9500', '-83.3800')}
  ${physical(PENDING_ONLY, 'Pending Market', '2 Edgewood Ave NE', '30303', '33.7550', '-84.3870')}
  ${physical(CLOSED, 'Closed Market', '3 Edgewood Ave NE', '30303', '33.7551', '-84.3871', 'closed')}
  ${physical(DRAFT_ONLY, 'Draft Market', '5 Edgewood Ave NE', '30303', '33.7552', '-84.3872')}
  INSERT INTO stores (id, name, kind, address, city, state, zip)
    VALUES ('${NO_POINT}', 'Unplaced Market', 'physical', '4 Edgewood Ave NE', 'Atlanta', 'GA', '30303');
  INSERT INTO stores (id, name, kind, url) VALUES ('${ONLINE}', 'Online Market', 'online', 'https://online.example.com');
  ${approved(NEAR)} ${approved(MID)} ${approved(FAR)} ${approved(CLOSED)} ${approved(NO_POINT)} ${approved(ONLINE)}
  ${approved(DRAFT_ONLY, MP_DRAFT)}
  INSERT INTO stockists (store_id, marketplace_product_id, status, source) VALUES ('${PENDING_ONLY}', '${MP_ACTIVE}', 'pending', 'owner');
`

function as(role: 'anon' | 'authenticated', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const last = (out: string) => out.trim().split('\n').pop()

type Near = { known: boolean; stores: Array<{ id: string; name: string; distance_mi: number }> }

function near(url: string, role: 'anon' | 'authenticated', zip: string, miles = 25): Near {
  const out = last(exec(url, as(role, role === 'anon' ? '' : BEN, `SELECT stores_near_zip('${zip}', ${miles})::text;`)))
  return JSON.parse(out ?? 'null') as Near
}

const pick = (uid: string, store: string) => `INSERT INTO shopper_stores (profile_id, store_id) VALUES ('${uid}', '${store}');`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION_211)
    applyFile(url, MIGRATION_213)
    applyFile(url, MIGRATION)
    exec(url, SEED)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270101000000 my stores', () => {
  it('lists approved active physical stores within 25 miles, nearest first', async () => {
    await withMigrated('t214_near', (url) => {
      for (const role of ['anon', 'authenticated'] as const) {
        const res = near(url, role, '30303')
        expect(res.known).toBe(true)
        expect(res.stores.map((s) => s.id)).toEqual([NEAR, MID])
        expect(res.stores[0]!.distance_mi).toBeLessThan(1)
        expect(res.stores[1]!.distance_mi).toBeGreaterThan(4)
        expect(res.stores[1]!.distance_mi).toBeLessThan(7)
      }
      // ZIP+4 reads as its first five; the radius is held to 50 miles.
      expect(near(url, 'anon', '30303-1234').stores).toHaveLength(2)
      expect(near(url, 'anon', '30303', 500).stores.map((s) => s.id)).toEqual([NEAR, MID])
      expect(near(url, 'anon', '30303', 1).stores.map((s) => s.id)).toEqual([NEAR])
      // A ZIP not on the list, and a listed ZIP with nothing near.
      expect(near(url, 'anon', '00000')).toEqual({ known: false, stores: [] })
      expect(near(url, 'anon', '99999')).toEqual({ known: true, stores: [] })
    })
  })

  it('lets a shopper read, add and remove their own picks only', async () => {
    await withMigrated('t214_rls', (url) => {
      expect(raises(url, as('authenticated', BEN, pick(BEN, NEAR)))).toBe(false)
      expect(raises(url, as('authenticated', BEN, pick(BEN, NEAR)))).toBe(true) // one row per store
      expect(raises(url, as('authenticated', BEN, pick(CARA, MID)))).toBe(true) // not someone else's
      expect(raises(url, as('authenticated', BEN, pick(BEN, ONLINE)))).toBe(true)
      expect(raises(url, as('authenticated', BEN, pick(BEN, CLOSED)))).toBe(true)
      expect(raises(url, as('authenticated', CARA, pick(CARA, MID)))).toBe(false)

      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM shopper_stores;`)))).toBe('1')
      expect(last(exec(url, as('authenticated', CARA, `SELECT count(*) FROM shopper_stores;`)))).toBe('1')
      expect(raises(url, as('authenticated', BEN, `UPDATE shopper_stores SET created_at = now();`))).toBe(true)

      // Ben can't remove Cara's pick; he can remove his own.
      exec(url, as('authenticated', BEN, `DELETE FROM shopper_stores WHERE profile_id = '${CARA}';`))
      expect(last(exec(url, `SELECT count(*) FROM shopper_stores WHERE profile_id = '${CARA}';`))).toBe('1')
      exec(url, as('authenticated', BEN, `DELETE FROM shopper_stores WHERE store_id = '${NEAR}';`))
      expect(last(exec(url, `SELECT count(*) FROM shopper_stores WHERE profile_id = '${BEN}';`))).toBe('0')

      // Signed out reads and writes nothing.
      expect(raises(url, as('anon', '', `SELECT count(*) FROM shopper_stores;`))).toBe(true)
      expect(raises(url, as('anon', '', pick(BEN, NEAR)))).toBe(true)
      // Nobody but the service role writes ZIPs.
      expect(raises(url, as('authenticated', BEN, `INSERT INTO us_zips VALUES ('11111', 1, 1);`))).toBe(true)
    })
  })

  it('saves twenty picks', async () => {
    await withMigrated('t214_twenty', (url) => {
      const stores = Array.from({ length: 20 }, (_, i) => {
        const id = `60000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
        return { id, sql: physical(id, `Store ${i + 1}`, `${i + 10} Auburn Ave NE`, '30303', '33.755', '-84.38') }
      })
      exec(url, stores.map((s) => s.sql).join('\n'))
      exec(url, as('authenticated', BEN, stores.map((s) => pick(BEN, s.id)).join('\n')))
      expect(last(exec(url, as('authenticated', BEN, `SELECT count(*) FROM shopper_stores;`)))).toBe('20')
    })
  })

  it('removes the picks when the profile is deleted, with no trigger involved', async () => {
    await withMigrated('t214_cascade', (url) => {
      exec(url, as('authenticated', CARA, pick(CARA, NEAR) + pick(CARA, MID)))
      exec(url, as('authenticated', BEN, pick(BEN, NEAR)))
      const triggers = query<{ n: number }>(
        url,
        `SELECT count(*) AS n FROM pg_trigger WHERE tgrelid = 'shopper_stores'::regclass AND NOT tgisinternal`
      )[0]!
      expect(Number(triggers.n)).toBe(0)

      exec(url, `DELETE FROM profiles WHERE id = '${CARA}';`)
      expect(last(exec(url, `SELECT count(*) FROM shopper_stores WHERE profile_id = '${CARA}';`))).toBe('0')
      expect(last(exec(url, `SELECT count(*) FROM shopper_stores;`))).toBe('1')
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t214_down', (url) => {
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
        `SELECT (SELECT count(*) FROM information_schema.tables WHERE table_name IN ('us_zips', 'shopper_stores'))
              + (SELECT count(*) FROM pg_proc WHERE proname = 'stores_near_zip')
              + (SELECT count(*) FROM pg_indexes WHERE indexname = 'stores_lat_lng_idx') AS n`
      )[0]!
      expect(Number(left.n)).toBe(0)
      // 213's tables are untouched.
      expect(last(exec(url, `SELECT count(*) FROM stores;`))).toBe('8')
    })
  })
})
