// =============================================================================
// Migration test: 20261222000000_marketplace_catalog.sql
// =============================================================================
// Ticket 221. What this pins:
//
//   * Signed out, a product reads as nothing unless it is purchasable: a draft,
//     a pending review, a suspended seller, a page below Growth, a seller
//     without payouts, a physical item without shipping, and an item whose
//     variants are all at 0 are each hidden. A restock from 0 to 1 brings it
//     back; open reservations that hold the last unit hide it again.
//   * The view and the read policies agree, and the view gives the in-stock
//     count and the lowest in-stock price.
//   * Signed out, product_files, seller_accounts and stock_reservations read as
//     nothing; an owner still sees their own draft.
//   * The backfill gives every product a variant, drafts the active ones it
//     touched, and marks digital ones.
//   * A seller can't approve their own product.
//   * A re-import of the same Shopify product is refused as a duplicate.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')

const OWNER = '11111111-1111-4111-8111-111111111111'
const STRANGER = '99999999-9999-4999-8999-999999999999'
const GROWTH_PAGE = 'a0000000-0000-4000-8000-000000000001'
const STARTER_PAGE = 'a0000000-0000-4000-8000-000000000002'
const NO_PAYOUT_PAGE = 'a0000000-0000-4000-8000-000000000003'
const SUSPENDED_PAGE = 'a0000000-0000-4000-8000-000000000004'
const SHIP = 'e0000000-0000-4000-8000-000000000001'

// The tables as they stand before 221: foundation columns plus 211's
// department/product_type and the 20261211 queue list.
const FIXTURE = `
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE OR REPLACE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${OWNER}'), ('${STRANGER}');
  CREATE TABLE categories (id uuid PRIMARY KEY, slug text NOT NULL);

  CREATE TABLE listings (
    id            uuid PRIMARY KEY,
    status        text NOT NULL DEFAULT 'published',
    deleted_at    timestamptz,
    tier          text NOT NULL DEFAULT 'free',
    owner_user_id uuid
  );
  INSERT INTO listings (id, tier, owner_user_id) VALUES
    ('${GROWTH_PAGE}',    'growth',  '${OWNER}'),
    ('${STARTER_PAGE}',   'starter', '${OWNER}'),
    ('${NO_PAYOUT_PAGE}', 'premium', '${OWNER}'),
    ('${SUSPENDED_PAGE}', 'growth',  '${OWNER}');

  CREATE TABLE marketplace_products (
    id                     uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    listing_id             uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    name                   text NOT NULL,
    slug                   text NOT NULL,
    global_slug            text NOT NULL UNIQUE,
    description            text,
    price_cents            integer,
    compare_at_price_cents integer,
    price_display_text     text,
    cover_image_url        text,
    category_id            uuid REFERENCES categories(id),
    tags                   text[] DEFAULT '{}',
    shipping_options       text NOT NULL DEFAULT 'shipping',
    return_policy_note     text,
    external_purchase_url  text,
    status                 text NOT NULL DEFAULT 'draft',
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    department             text,
    product_type           text,
    UNIQUE (listing_id, slug)
  );
  ALTER TABLE marketplace_products ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "marketplace_products_read" ON marketplace_products FOR SELECT USING (status = 'active');
  CREATE POLICY "marketplace_products_owner_write" ON marketplace_products FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM listings WHERE listings.id = listing_id AND listings.owner_user_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM listings WHERE listings.id = listing_id AND listings.owner_user_id = auth.uid()));

  -- Existing rows the backfill must handle.
  INSERT INTO marketplace_products (listing_id, name, slug, global_slug, price_cents, shipping_options, status) VALUES
    ('${GROWTH_PAGE}', 'old-live-mug',  'old-live-mug',  'old-live-mug',  1800, 'shipping', 'active'),
    ('${GROWTH_PAGE}', 'old-ebook',     'old-ebook',     'old-ebook',     900,  'digital',  'draft'),
    ('${GROWTH_PAGE}', 'old-unpriced',  'old-unpriced',  'old-unpriced',  NULL, 'shipping', 'archived');

  CREATE TABLE moderation_queue (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    queue_type text NOT NULL,
    CONSTRAINT moderation_queue_queue_type_check CHECK (queue_type IN (
      'claim','correction','review','flagged_listing','verification','new_submission',
      'message_report','photo_report','review_report'))
  );

  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
  GRANT SELECT ON listings, profiles, categories TO anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON marketplace_products TO anon, authenticated;
`

// Grants as Supabase gives them, after the tables exist.
const GRANTS = `
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    shipping_profiles, product_variants, product_images, product_files,
    seller_status, seller_accounts, stock_reservations
  TO anon, authenticated;
`

// A seller set up to sell, plus one product per way of not being sellable.
// Run as the table owner (the service role stand-in), which skips the guard.
const SEED = `
  INSERT INTO seller_accounts (listing_id, stripe_account_id, charges_enabled, payouts_enabled) VALUES
    ('${GROWTH_PAGE}',    'acct_1', true, true),
    ('${STARTER_PAGE}',   'acct_2', true, true),
    ('${NO_PAYOUT_PAGE}', 'acct_3', true, false),
    ('${SUSPENDED_PAGE}', 'acct_4', true, true);
  INSERT INTO seller_status (listing_id, suspended_at, suspended_reason) VALUES
    ('${SUSPENDED_PAGE}', now(), 'strikes');
  INSERT INTO shipping_profiles (id, listing_id, name) VALUES ('${SHIP}', '${GROWTH_PAGE}', 'Standard');
  INSERT INTO shipping_profiles (listing_id, name)
    SELECT id, 'Standard' FROM listings WHERE id <> '${GROWTH_PAGE}';

  CREATE TEMP TABLE seed (name text, page uuid, status text, review text, kind text, ship boolean, qty int, mode text);
  INSERT INTO seed VALUES
    ('sellable',      '${GROWTH_PAGE}',    'active', 'approved', 'physical', true,  3, 'tracked'),
    ('digital',       '${GROWTH_PAGE}',    'active', 'approved', 'digital',  false, 0, 'unlimited'),
    ('draft',         '${GROWTH_PAGE}',    'draft',  'approved', 'physical', true,  3, 'tracked'),
    ('pending',       '${GROWTH_PAGE}',    'active', 'pending',  'physical', true,  3, 'tracked'),
    ('sold-out',      '${GROWTH_PAGE}',    'active', 'approved', 'physical', true,  0, 'tracked'),
    ('starter',       '${STARTER_PAGE}',   'active', 'approved', 'physical', true,  3, 'tracked'),
    ('no-payouts',    '${NO_PAYOUT_PAGE}', 'active', 'approved', 'physical', true,  3, 'tracked'),
    ('suspended',     '${SUSPENDED_PAGE}', 'active', 'approved', 'physical', true,  3, 'tracked');

  INSERT INTO marketplace_products
    (listing_id, name, slug, global_slug, status, review_status, approved_at, product_kind, shipping_profile_id)
  SELECT s.page, s.name, s.name, s.name, s.status, s.review,
         CASE WHEN s.review = 'approved' THEN now() END, s.kind,
         CASE WHEN s.ship THEN (SELECT id FROM shipping_profiles sp WHERE sp.listing_id = s.page) END
  FROM seed s;

  INSERT INTO product_variants (product_id, price_cents, stock_mode, quantity, position)
  SELECT p.id, 2500, s.mode, s.qty, 0
  FROM seed s JOIN marketplace_products p ON p.name = s.name;
  -- A second, cheaper variant on the sellable product, sold out.
  INSERT INTO product_variants (product_id, option1_name, option1_value, price_cents, quantity, position)
  SELECT id, 'Size', 'S', 1500, 0, 1 FROM marketplace_products WHERE name = 'sellable';
  INSERT INTO product_files (product_id, storage_path, filename, mime, bytes, sha256)
  SELECT id, 'x/book.pdf', 'book.pdf', 'application/pdf', 10, repeat('a', 64)
  FROM marketplace_products WHERE name = 'digital';
`

function as(role: 'anon' | 'authenticated', sql: string, uid = OWNER): string {
  const sub = role === 'anon' ? '' : uid
  return `SELECT set_config('request.jwt.claim.sub', '${sub}', false);
          SET ROLE ${role};
          ${sql}`
}

function names(url: string, from: string, role: 'anon' | 'authenticated', uid?: string): string[] {
  const out = exec(url, as(role, `SELECT coalesce(string_agg(name, ',' ORDER BY name), '') FROM ${from};`, uid))
  return (out.trim().split('\n').pop() ?? '').split(',').filter(Boolean)
}

function count(url: string, from: string, role: 'anon' | 'authenticated', uid?: string): number {
  const out = exec(url, as(role, `SELECT count(*) FROM ${from};`, uid))
  return Number(out.trim().split('\n').pop())
}

async function withMigrated(name: string, fn: (url: string) => void, seed = true): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    exec(url, GRANTS)
    if (seed) exec(url, SEED)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20261222000000 marketplace catalog', () => {
  it('backfills a variant on every product, drafts the live ones, marks digital', async () => {
    await withMigrated(
      't221_backfill',
      (url) => {
        const rows = query<{ name: string; status: string; product_kind: string; variants: number; price: number | null }>(
          url,
          `SELECT p.name, p.status, p.product_kind, count(v.id)::int AS variants, min(v.price_cents) AS price
             FROM marketplace_products p LEFT JOIN product_variants v ON v.product_id = p.id
            GROUP BY p.name, p.status, p.product_kind ORDER BY p.name`
        )
        expect(rows).toEqual([
          { name: 'old-ebook', status: 'draft', product_kind: 'digital', variants: 1, price: 900 },
          { name: 'old-live-mug', status: 'draft', product_kind: 'physical', variants: 1, price: 1800 },
          { name: 'old-unpriced', status: 'archived', product_kind: 'physical', variants: 1, price: null },
        ])
        const modes = query<{ stock_mode: string }>(url, 'SELECT DISTINCT stock_mode FROM product_variants')
        expect(modes).toEqual([{ stock_mode: 'unlimited' }])
      },
      false
    )
  })

  it('shows signed-out readers only products that can be bought now', async () => {
    await withMigrated('t221_rls', (url) => {
      expect(names(url, 'marketplace_products', 'anon')).toEqual(['digital', 'sellable'])
      expect(names(url, 'marketplace_purchasable_products', 'anon')).toEqual(['digital', 'sellable'])
      // A stranger who is signed in sees the same.
      expect(names(url, 'marketplace_products', 'authenticated', STRANGER)).toEqual(['digital', 'sellable'])
      // Variants and images follow the product.
      expect(count(url, 'product_variants', 'anon')).toBe(3) // sellable ×2 + digital
    })
  })

  it('gives the in-stock variant count and the lowest in-stock price', async () => {
    await withMigrated('t221_view', (url) => {
      const rows = query<{ name: string; in_stock_variant_count: number; min_price_cents: number }>(
        url,
        `SELECT name, in_stock_variant_count, min_price_cents FROM marketplace_purchasable_products ORDER BY name`
      )
      // The sold-out $15 size doesn't count and doesn't set the price.
      expect(rows).toEqual([
        { name: 'digital', in_stock_variant_count: 1, min_price_cents: 2500 },
        { name: 'sellable', in_stock_variant_count: 1, min_price_cents: 2500 },
      ])
    })
  })

  it('brings a sold-out product back on restock, and hides it while reservations hold the last unit', async () => {
    await withMigrated('t221_restock', (url) => {
      exec(url, `UPDATE product_variants SET quantity = 1 FROM marketplace_products p
                  WHERE p.id = product_variants.product_id AND p.name = 'sold-out'`)
      expect(names(url, 'marketplace_purchasable_products', 'anon')).toContain('sold-out')

      const hold = (expires: string) => `
        INSERT INTO stock_reservations (variant_id, quantity, expires_at)
        SELECT v.id, 1, ${expires} FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
        WHERE p.name = 'sold-out'`
      exec(url, hold(`now() - interval '1 minute'`)) // expired: doesn't count
      expect(names(url, 'marketplace_purchasable_products', 'anon')).toContain('sold-out')
      exec(url, hold(`now() + interval '15 minutes'`))
      expect(names(url, 'marketplace_purchasable_products', 'anon')).not.toContain('sold-out')
      expect(names(url, 'marketplace_products', 'anon')).not.toContain('sold-out')
    })
  })

  it('hides a physical product with no shipping profile and an unattested restricted one', async () => {
    await withMigrated('t221_ship_restricted', (url) => {
      // The CHECK refuses an approved, live physical product without shipping.
      expect(raises(url, `UPDATE marketplace_products SET shipping_profile_id = NULL WHERE name = 'sellable'`)).toBe(
        true
      )
      exec(url, `UPDATE marketplace_products SET restricted_category = 'food' WHERE name = 'sellable'`)
      expect(names(url, 'marketplace_purchasable_products', 'anon')).toEqual(['digital'])
      exec(url, `UPDATE marketplace_products SET restricted_attested_at = now() WHERE name = 'sellable'`)
      expect(names(url, 'marketplace_purchasable_products', 'anon')).toEqual(['digital', 'sellable'])
    })
  })

  it('keeps files, seller accounts and reservations away from signed-out readers', async () => {
    await withMigrated('t221_private', (url) => {
      for (const t of ['product_files', 'seller_accounts', 'seller_status', 'stock_reservations', 'shipping_profiles']) {
        expect(count(url, t, 'anon')).toBe(0)
        expect(count(url, t, 'authenticated', STRANGER)).toBe(0)
      }
      // The owner sees their own file, account rows and every product, draft or not.
      expect(count(url, 'product_files', 'authenticated')).toBe(1)
      expect(count(url, 'seller_accounts', 'authenticated')).toBe(4)
      expect(names(url, 'marketplace_products', 'authenticated')).toHaveLength(11)
      expect(count(url, 'stock_reservations', 'authenticated')).toBe(0)
    })
  })

  it("won't let a seller approve their own product", async () => {
    await withMigrated('t221_guard', (url) => {
      expect(
        raises(
          url,
          as('authenticated', `UPDATE marketplace_products SET review_status = 'approved', approved_at = now() WHERE name = 'pending'`)
        )
      ).toBe(true)
      // An insert claiming approval lands as pending.
      exec(
        url,
        as(
          'authenticated',
          `INSERT INTO marketplace_products (listing_id, name, slug, global_slug, review_status, approved_at, product_kind)
           VALUES ('${GROWTH_PAGE}', 'sneaky', 'sneaky', 'sneaky', 'approved', now(), 'digital')`
        )
      )
      expect(query(url, `SELECT review_status, approved_at FROM marketplace_products WHERE name = 'sneaky'`)).toEqual([
        { review_status: 'pending', approved_at: null },
      ])
      // Ordinary edits still work for the owner.
      exec(url, as('authenticated', `UPDATE marketplace_products SET description = 'new' WHERE name = 'pending'`))
      expect(query(url, `SELECT description FROM marketplace_products WHERE name = 'pending'`)).toEqual([
        { description: 'new' },
      ])
    })
  })

  it('refuses a duplicate import of the same Shopify product, and ignores native rows', async () => {
    await withMigrated('t221_import', (url) => {
      const imp = (slug: string, ext: string | null, source = 'shopify') => `
        INSERT INTO marketplace_products (listing_id, name, slug, global_slug, source, external_id)
        VALUES ('${GROWTH_PAGE}', '${slug}', '${slug}', '${slug}', '${source}', ${ext === null ? 'NULL' : `'${ext}'`})`
      expect(raises(url, imp('imp-a', '123'))).toBe(false)
      expect(raises(url, imp('imp-b', '123'))).toBe(true)
      expect(raises(url, imp('nat-a', null, 'native'))).toBe(false)
      expect(raises(url, imp('nat-b', null, 'native'))).toBe(false)
      expect(raises(url, imp('etsy', '1', 'etsy'))).toBe(true)
    })
  })

  it('adds the two new report types', async () => {
    await withMigrated(
      't221_queue',
      (url) => {
        expect(raises(url, `INSERT INTO moderation_queue (queue_type) VALUES ('product_review')`)).toBe(false)
        expect(raises(url, `INSERT INTO moderation_queue (queue_type) VALUES ('listing_report')`)).toBe(false)
        expect(raises(url, `INSERT INTO moderation_queue (queue_type) VALUES ('nope')`)).toBe(true)
      },
      false
    )
  })

  it('is safe to run twice', async () => {
    await withMigrated('t221_twice', (url) => {
      applyFile(url, MIGRATION)
      expect(query(url, 'SELECT id FROM product_variants')).toHaveLength(12)
      expect(names(url, 'marketplace_purchasable_products', 'anon')).toEqual(['digital', 'sellable'])
    })
  })

  it('the DOWN block removes what it added and restores the old read rule', async () => {
    await withMigrated('t221_down', (url) => {
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('-- DOWN')[1]!
        .split('\n')
        .filter((l) => /^--\s{3}/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: string }>(
        url,
        `SELECT table_name AS n FROM information_schema.tables
          WHERE table_name IN ('shipping_profiles','product_variants','product_images','product_files',
                               'seller_status','seller_accounts','stock_reservations','marketplace_purchasable_products')
         UNION ALL
         SELECT column_name FROM information_schema.columns
          WHERE table_name = 'marketplace_products'
            AND column_name IN ('product_kind','review_status','approved_at','approved_by','return_policy_days',
              'restricted_category','restricted_attested_at','shipping_profile_id','ships_to_override',
              'source','external_id','external_handle','source_url','imported_at')
         UNION ALL
         SELECT proname FROM pg_proc WHERE proname LIKE 'marketplace_%'`
      )
      expect(left).toEqual([])
      // The old rule: active on a published Growth page.
      expect(names(url, 'marketplace_products', 'anon')).toEqual([
        'digital',
        'no-payouts',
        'pending',
        'sellable',
        'sold-out',
        'suspended',
      ])
      expect(raises(url, `INSERT INTO moderation_queue (queue_type) VALUES ('product_review')`)).toBe(true)
    })
  })
})
