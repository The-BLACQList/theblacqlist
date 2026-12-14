// =============================================================================
// Shared fixture for the Shop catalog migration tests (tickets 221 and 222)
// =============================================================================
// The tables as they stand before 221, the grants Supabase gives, a seed with
// one product per way of not being sellable, and small helpers that read as
// anon or as a signed-in user. Not a test file: it registers no tests.
// =============================================================================

import { exec } from './helpers'

export const OWNER = '11111111-1111-4111-8111-111111111111'
export const STRANGER = '99999999-9999-4999-8999-999999999999'
export const GROWTH_PAGE = 'a0000000-0000-4000-8000-000000000001'
export const STARTER_PAGE = 'a0000000-0000-4000-8000-000000000002'
export const NO_PAYOUT_PAGE = 'a0000000-0000-4000-8000-000000000003'
export const SUSPENDED_PAGE = 'a0000000-0000-4000-8000-000000000004'
export const SHIP = 'e0000000-0000-4000-8000-000000000001'

// The tables as they stand before 221: foundation columns plus 211's
// department/product_type and the 20261211 queue list.
export const FIXTURE = `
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
export const GRANTS = `
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    shipping_profiles, product_variants, product_images, product_files,
    seller_status, seller_accounts, stock_reservations
  TO anon, authenticated;
`

// A seller set up to sell, plus one product per way of not being sellable.
// Run as the table owner (the service role stand-in), which skips the guard.
export const SEED = `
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
  -- Scanned clean: since the file scan (20270106) a digital product needs one.
  INSERT INTO product_files (product_id, storage_path, filename, mime, bytes, sha256, scan_status)
  SELECT id, 'x/book.pdf', 'book.pdf', 'application/pdf', 10, repeat('a', 64), 'clean'
  FROM marketplace_products WHERE name = 'digital';
`

export function as(role: 'anon' | 'authenticated', sql: string, uid = OWNER): string {
  const sub = role === 'anon' ? '' : uid
  return `SELECT set_config('request.jwt.claim.sub', '${sub}', false);
          SET ROLE ${role};
          ${sql}`
}

export function names(url: string, from: string, role: 'anon' | 'authenticated', uid?: string): string[] {
  const out = exec(url, as(role, `SELECT coalesce(string_agg(name, ',' ORDER BY name), '') FROM ${from};`, uid))
  return (out.trim().split('\n').pop() ?? '').split(',').filter(Boolean)
}

export function count(url: string, from: string, role: 'anon' | 'authenticated', uid?: string): number {
  const out = exec(url, as(role, `SELECT count(*) FROM ${from};`, uid))
  return Number(out.trim().split('\n').pop())
}
