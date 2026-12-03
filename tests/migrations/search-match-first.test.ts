/**
 * 20261214000000_search_match_first.sql (ticket 317), run against a scratch
 * database.
 *
 * The founder's call (2026-12-03): best match first. Typing a business's whole
 * name must put it first, even over a busier or paid page that also matches.
 *
 * What each case protects:
 *   1. Exact name first -> BEFORE the migration a featured, busy Premium page
 *                          in the same band led a search for another page's
 *                          whole name. After it, the whole name leads, then a
 *                          name that starts with the words.
 *   2. Totals are honest -> held pages (discover_hold) and, with
 *                          p_include_jobs => false, jobs leave both the rows
 *                          and total_count, and facet_counts agrees.
 *   3. Accents           -> "cafe" finds "Café Lumière", and its whole name
 *                          typed without accents is an exact hit.
 *   4. "metro"           -> BEFORE, every page with a city matched it. After,
 *                          only a page that says it.
 *   5. "LA"              -> alone, it no longer matches pages only through
 *                          Los Angeles / Louisiana place words; "braids LA"
 *                          still finds braiders there and not in Atlanta.
 *   6. Cuisine           -> a cuisine tag is a weight-B word, and adding one
 *                          re-indexes the page.
 *   7. Browsing          -> no keyword keeps today's order (featured, then
 *                          activity).
 *   8. OR in any case    -> search_prefix_tsquery steps aside for "or".
 *   9. Idempotency       -> re-applying changes nothing.
 *
 * Chain: a fixture at today's production shape for every table the functions
 * read, then 20261010000000_search_places.sql (place words and both vector
 * triggers), PART 2 of 20260924000000 (search_prefix_tsquery) and the
 * Discover section of 20261118000000 (the current production functions), then
 * this migration.
 *
 * Like every test in tests/migrations/, this runs only against a LOCAL scratch
 * database. It creates and drops `migtest_*` databases.
 */

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'

const PLACES = path.join(MIGRATIONS_DIR, '20261010000000_search_places.sql')
const SHORTCUTS = path.join(MIGRATIONS_DIR, '20260924000000_type_shortcuts_relevance.sql')
const ORDER_WHERE_SOLD = path.join(MIGRATIONS_DIR, '20261118000000_order_where_sold.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261214000000_search_match_first.sql')

/** The text of `file` from the first `from` marker up to `to` (inclusive) or the end. */
function slice(file: string, from: string, to?: string): string {
  const text = fs.readFileSync(file, 'utf8')
  const start = text.indexOf(from)
  if (start < 0) throw new Error(`marker not found in ${file}: ${from}`)
  if (!to) return text.slice(start)
  const end = text.indexOf(to, start)
  if (end < 0) throw new Error(`end marker not found in ${file}: ${to}`)
  return text.slice(start, end + to.length)
}

const FIXTURE = `
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE states (
  id   uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  code text NOT NULL UNIQUE
);

CREATE TABLE cities (
  id       uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name     text NOT NULL,
  slug     text NOT NULL UNIQUE,
  state_id uuid REFERENCES states(id)
);

CREATE TABLE categories (
  id        uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name      text NOT NULL,
  slug      text NOT NULL UNIQUE,
  parent_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE listings (
  id                       uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name                     text NOT NULL,
  tagline                  text,
  service_area_description text,
  tier                     text NOT NULL DEFAULT 'free',
  status                   text NOT NULL DEFAULT 'published',
  deleted_at               timestamptz,
  flag_status              text NOT NULL DEFAULT 'none',
  is_featured              boolean NOT NULL DEFAULT false,
  published_at             timestamptz NOT NULL DEFAULT now(),
  save_count               integer NOT NULL DEFAULT 0,
  avg_rating               numeric,
  review_count             integer NOT NULL DEFAULT 0,
  category_id              uuid REFERENCES categories(id),
  city_id                  uuid REFERENCES cities(id),
  entity_type              text NOT NULL DEFAULT 'business',
  trust_tier               text NOT NULL DEFAULT 'unclaimed',
  location_type            text,
  ownership_label          text,
  activity_score           numeric NOT NULL DEFAULT 0,
  open_to_partnerships     boolean NOT NULL DEFAULT false,
  primary_level            text NOT NULL DEFAULT 'local',
  extra_levels             text[] NOT NULL DEFAULT '{}',
  discover_hold            boolean NOT NULL DEFAULT false,
  search_vector            tsvector,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE listing_details_business (
  listing_id  uuid PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
  description text,
  price_range text,
  lat         numeric,
  lng         numeric,
  city_text   text,
  state       text,
  zip         text
);

CREATE TABLE attribute_groups (
  id            uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name          text NOT NULL,
  slug          text NOT NULL UNIQUE,
  is_active     boolean NOT NULL DEFAULT true
);

CREATE TABLE attribute_values (
  id            uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id      uuid NOT NULL REFERENCES attribute_groups(id) ON DELETE CASCADE,
  name          text NOT NULL,
  slug          text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_active     boolean NOT NULL DEFAULT true
);

CREATE TABLE listing_attributes (
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  value_id   uuid NOT NULL REFERENCES attribute_values(id) ON DELETE CASCADE,
  PRIMARY KEY (listing_id, value_id)
);

CREATE TABLE listing_deals (
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  status     text NOT NULL,
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz
);

CREATE TABLE listing_order_platforms (
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  platform   text NOT NULL
);

CREATE TABLE listing_stockists (
  id         uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  nationwide boolean NOT NULL DEFAULT false
);

CREATE TABLE listing_stockist_areas (
  stockist_id uuid NOT NULL REFERENCES listing_stockists(id) ON DELETE CASCADE,
  kind        text NOT NULL,
  value       text NOT NULL
);

CREATE FUNCTION is_open_now(p_listing_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $fn$ SELECT true; $fn$;

CREATE FUNCTION haversine_miles(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
) RETURNS double precision
  LANGUAGE sql IMMUTABLE AS $fn$ SELECT 0::double precision; $fn$;

-- Placeholders for the two vector triggers to bind to. 20261010000000
-- replaces both functions straight away.
CREATE FUNCTION update_listings_search_vector() RETURNS trigger
  LANGUAGE plpgsql AS $fn$ BEGIN RETURN NEW; END; $fn$;
CREATE TRIGGER listings_search_vector_update
  BEFORE INSERT OR UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION update_listings_search_vector();
CREATE FUNCTION refresh_listing_search_vector_from_details() RETURNS trigger
  LANGUAGE plpgsql AS $fn$ BEGIN RETURN NEW; END; $fn$;
`

const DATA = `
INSERT INTO states (name, code) VALUES
  ('Georgia', 'GA'), ('California', 'CA'), ('Louisiana', 'LA');
INSERT INTO cities (name, slug, state_id) VALUES
  ('Atlanta', 'atlanta-ga', (SELECT id FROM states WHERE code = 'GA')),
  ('Los Angeles', 'los-angeles-ca', (SELECT id FROM states WHERE code = 'CA')),
  ('New Orleans', 'new-orleans-la', (SELECT id FROM states WHERE code = 'LA'));
INSERT INTO categories (name, slug) VALUES
  ('Beauty & Personal Care', 'beauty'),
  ('Food & Dining', 'food-dining');
INSERT INTO categories (name, slug, parent_id) VALUES
  ('Barber Shops', 'barber-shops', (SELECT id FROM categories WHERE slug = 'beauty')),
  ('Hair Braiding', 'hair-braiding', (SELECT id FROM categories WHERE slug = 'beauty')),
  ('Coffee Shops', 'coffee-shops', (SELECT id FROM categories WHERE slug = 'food-dining')),
  ('Restaurants', 'restaurants', (SELECT id FROM categories WHERE slug = 'food-dining'));

INSERT INTO listings (name, tagline, category_id, city_id, tier, activity_score, is_featured,
                      save_count, entity_type, discover_hold) VALUES
  -- 1. exact name
  ('Crown Cuts', 'Fades and lineups', (SELECT id FROM categories WHERE slug = 'barber-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', false),
  ('Royal Crown Cuts Barbershop', 'Crown cuts for kings', (SELECT id FROM categories WHERE slug = 'barber-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'premium', 99, true, 50, 'business', false),
  ('Crown Cuts Studio', 'Cuts', (SELECT id FROM categories WHERE slug = 'barber-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'growth', 40, false, 10, 'business', false),
  -- 2. held and job
  ('Crown Cuts Midtown', 'Cuts', (SELECT id FROM categories WHERE slug = 'barber-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', true),
  ('Crown Cuts Barber Wanted', 'Chair open', (SELECT id FROM categories WHERE slug = 'barber-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'job', false),
  -- 3. accents
  ('Café Lumière', 'Espresso and pastries', (SELECT id FROM categories WHERE slug = 'coffee-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', false),
  -- 4. metro
  ('Metro Barbers', 'Cuts downtown', (SELECT id FROM categories WHERE slug = 'barber-shops'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', false),
  -- 5. LA
  ('Westside Braids', 'Knotless and boxes', (SELECT id FROM categories WHERE slug = 'hair-braiding'),
   (SELECT id FROM cities WHERE slug = 'los-angeles-ca'), 'free', 0, false, 0, 'business', false),
  ('Bayou Braids', 'Cornrows', (SELECT id FROM categories WHERE slug = 'hair-braiding'),
   (SELECT id FROM cities WHERE slug = 'new-orleans-la'), 'free', 0, false, 0, 'business', false),
  ('Peach Braids', 'Locs and twists', (SELECT id FROM categories WHERE slug = 'hair-braiding'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', false),
  ('La Cocina', 'Plates', (SELECT id FROM categories WHERE slug = 'restaurants'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', false),
  -- 6. cuisine
  ('Mama Kitchen', 'Plates', (SELECT id FROM categories WHERE slug = 'restaurants'),
   (SELECT id FROM cities WHERE slug = 'atlanta-ga'), 'free', 0, false, 0, 'business', false);

INSERT INTO listing_details_business (listing_id, description, city_text, state, zip)
SELECT id, 'A neighborhood spot.', NULL, NULL, NULL FROM listings;
`

// The 2026-11-18 production functions, and the prefix helper they call.
function applyBefore(url: string): void {
  exec(url, FIXTURE)
  applyFile(url, PLACES)
  exec(
    url,
    slice(
      SHORTCUTS,
      'CREATE OR REPLACE FUNCTION search_prefix_tsquery',
      'GRANT EXECUTE ON FUNCTION search_prefix_tsquery(text, text) TO anon, authenticated;'
    )
  )
  exec(url, slice(ORDER_WHERE_SOLD, '-- Discover: the "Order on" and "Sold near" filters.'))
  exec(url, DATA)
}

function search(url: string, q: string | null, extra = ''): { name: string; total: number }[] {
  const qArg = q === null ? 'NULL' : `'${q.replace(/'/g, "''")}'`
  return query<{ name: string; total: number }>(
    url,
    `SELECT l.name, s.total_count AS total
       FROM search_listings_faceted(p_q => ${qArg}, p_sort => 'relevance',
                                    p_limit => 50, p_offset => 0${extra}) WITH ORDINALITY s(id, total_count, n)
       JOIN listings l ON l.id = s.id
      ORDER BY s.n`
  )
}

function names(rows: { name: string }[]): string[] {
  return rows.map((r) => r.name)
}

function cellTotal(url: string, q: string | null, extra = ''): number {
  const qArg = q === null ? 'NULL' : `'${q.replace(/'/g, "''")}'`
  const rows = query<{ n: number }>(
    url,
    `SELECT coalesce(sum(facet_count), 0)::int AS n
       FROM facet_counts(p_q => ${qArg}${extra}) WHERE facet_kind = 'cell'`
  )
  return rows[0]!.n
}

describe.skipIf(!DB_REACHABLE)('20261214000000_search_match_first', () => {
  it('1. puts the whole name first, over a busier paid page in the same band', async () => {
    await withScratchDb('match_first_exact', (url) => {
      applyBefore(url)
      // Before: featured / activity / plan sat above ts_rank inside band 20.
      expect(names(search(url, 'Crown Cuts'))[0]).toBe('Royal Crown Cuts Barbershop')

      applyFile(url, MIGRATION)
      const after = names(search(url, 'Crown Cuts'))
      expect(after[0]).toBe('Crown Cuts')
      expect(after[1]).toBe('Crown Cuts Studio') // starts with the words: band 30
      // Case and punctuation do not matter.
      expect(names(search(url, 'crown  cuts!'))[0]).toBe('Crown Cuts')
    })
  })

  it('2. leaves held pages and closed jobs out of rows, total and counts', async () => {
    await withScratchDb('match_first_totals', (url) => {
      applyBefore(url)
      const before = search(url, 'Crown Cuts')
      expect(names(before)).toContain('Crown Cuts Midtown')

      applyFile(url, MIGRATION)
      const jobsIn = search(url, 'Crown Cuts')
      expect(names(jobsIn)).not.toContain('Crown Cuts Midtown')
      expect(names(jobsIn)).toContain('Crown Cuts Barber Wanted')
      expect(jobsIn[0]!.total).toBe(jobsIn.length)

      const jobsOut = search(url, 'Crown Cuts', ', p_include_jobs => false')
      expect(names(jobsOut)).not.toContain('Crown Cuts Barber Wanted')
      expect(jobsOut[0]!.total).toBe(jobsOut.length)
      expect(jobsOut.length).toBe(jobsIn.length - 1)

      expect(cellTotal(url, 'Crown Cuts', ', p_include_jobs => false')).toBe(jobsOut.length)
      expect(cellTotal(url, 'Crown Cuts')).toBe(jobsIn.length)
      // Browsing: the held page is out of the total as well.
      const browse = search(url, null, ', p_include_jobs => false')
      expect(names(browse)).not.toContain('Crown Cuts Midtown')
      expect(browse[0]!.total).toBe(browse.length)
      expect(cellTotal(url, null, ', p_include_jobs => false')).toBe(browse.length)
    })
  })

  it('3. "cafe" finds "Café", and the accent-free whole name is exact', async () => {
    await withScratchDb('match_first_accents', (url) => {
      applyBefore(url)
      expect(names(search(url, 'cafe'))).not.toContain('Café Lumière')

      applyFile(url, MIGRATION)
      expect(names(search(url, 'cafe'))[0]).toBe('Café Lumière')
      expect(names(search(url, 'cafe lumiere'))[0]).toBe('Café Lumière')
      expect(names(search(url, 'Café'))[0]).toBe('Café Lumière')
    })
  })

  it('4. "metro" no longer matches every page with a city', async () => {
    await withScratchDb('match_first_metro', (url) => {
      applyBefore(url)
      expect(search(url, 'metro').length).toBeGreaterThan(5)

      applyFile(url, MIGRATION)
      expect(names(search(url, 'metro'))).toEqual(['Metro Barbers'])
    })
  })

  it('5. "LA" alone skips place words, "braids LA" uses them', async () => {
    await withScratchDb('match_first_la', (url) => {
      applyBefore(url)
      const before = names(search(url, 'LA'))
      expect(before).toContain('Westside Braids')
      expect(before).toContain('Bayou Braids')

      applyFile(url, MIGRATION)
      const alone = names(search(url, 'LA'))
      expect(alone).not.toContain('Westside Braids')
      expect(alone).not.toContain('Bayou Braids')
      expect(alone).toContain('La Cocina')

      // The two LA braiders lead. An Atlanta braider can still trail on the
      // name-typo clause (band 0-9), never above them.
      const braids = names(search(url, 'braids LA'))
      expect(braids.slice(0, 2).sort()).toEqual(['Bayou Braids', 'Westside Braids'])
    })
  })

  it('6. a cuisine tag is a weight-B word, and tagging re-indexes the page', async () => {
    await withScratchDb('match_first_cuisine', (url) => {
      applyBefore(url)
      applyFile(url, MIGRATION)
      expect(names(search(url, 'soul food'))).not.toContain('Mama Kitchen')

      // The group arrives later (ticket 313), then a page is tagged.
      exec(
        url,
        `INSERT INTO attribute_groups (name, slug) VALUES ('Cuisine', 'cuisine');
         INSERT INTO attribute_values (group_id, name, slug)
           SELECT id, 'Soul Food & Southern', 'soul-food-southern' FROM attribute_groups WHERE slug = 'cuisine';
         INSERT INTO listing_attributes (listing_id, value_id)
           SELECT l.id, v.id FROM listings l, attribute_values v
            WHERE l.name = 'Mama Kitchen' AND v.slug = 'soul-food-southern';`
      )
      expect(names(search(url, 'soul food'))[0]).toBe('Mama Kitchen')
      const band = query<{ b: boolean }>(
        url,
        `SELECT ts_filter(search_vector, '{b}') @@ to_tsquery('english', 'southern') AS b
           FROM listings WHERE name = 'Mama Kitchen'`
      )
      expect(band[0]!.b).toBe(true)

      // Untagging takes it back out; deleting a tagged page still works.
      exec(url, `DELETE FROM listing_attributes WHERE listing_id = (SELECT id FROM listings WHERE name = 'Mama Kitchen')`)
      expect(names(search(url, 'soul food'))).not.toContain('Mama Kitchen')
      exec(
        url,
        `INSERT INTO listing_attributes (listing_id, value_id)
           SELECT l.id, v.id FROM listings l, attribute_values v
            WHERE l.name = 'Mama Kitchen' AND v.slug = 'soul-food-southern';
         DELETE FROM listings WHERE name = 'Mama Kitchen';`
      )
      expect(names(search(url, 'soul food'))).toEqual([])
    })
  })

  it('7. browsing keeps today’s order', async () => {
    await withScratchDb('match_first_browse', (url) => {
      applyBefore(url)
      const before = names(search(url, null, ''))
        .filter((n) => n !== 'Crown Cuts Midtown')
      applyFile(url, MIGRATION)
      expect(names(search(url, null))).toEqual(before)
    })
  })

  it('8. search_prefix_tsquery steps aside for "or" in any case', async () => {
    await withScratchDb('match_first_or', (url) => {
      applyBefore(url)
      applyFile(url, MIGRATION)
      const rows = query<{ lower: boolean; upper: boolean; plain: boolean }>(
        url,
        `SELECT search_prefix_tsquery('braids or locs', 'AB') IS NULL AS lower,
                search_prefix_tsquery('braids OR locs', 'AB') IS NULL AS upper,
                search_prefix_tsquery('orlando braids', 'AB') IS NULL AS plain`
      )
      expect(rows[0]).toEqual({ lower: true, upper: true, plain: false })
    })
  })

  it('9. is idempotent', async () => {
    await withScratchDb('match_first_twice', (url) => {
      applyBefore(url)
      applyFile(url, MIGRATION)
      const once = names(search(url, 'Crown Cuts'))
      applyFile(url, MIGRATION)
      expect(names(search(url, 'Crown Cuts'))).toEqual(once)
      expect(names(search(url, 'metro'))).toEqual(['Metro Barbers'])
    })
  })
})
