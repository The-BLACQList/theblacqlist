// =============================================================================
// Migration test: 20261213000000_category_reshape.sql (ticket 313)
// =============================================================================
// The fixture is the category tree as it stood before 313, rebuilt from
// supabase/seed.sql by undoing the reshape: retired rows active again, moved
// rows back under their old group, renamed rows on their old names, the new
// rows gone. After the migration the table has to match the seed row for row,
// so the two can never drift apart.
//
// On top of that:
//   * listings, extra subcategories, category requests, shop products and
//     sponsored placements on a retired category land on the kept one;
//   * every touched listing gets a fresh search_vector with the new names;
//   * levels follow the group for children still on the {local} default;
//   * the Cuisine group and its 15 values arrive;
//   * the tree cannot grow a third level;
//   * a second run changes nothing.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  DB_REACHABLE,
  MIGRATIONS_DIR,
  applyFile,
  exec,
  query,
  raises,
  withScratchDb,
} from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261213000000_category_reshape.sql')

type SeedCat = {
  id: string
  name: string
  slug: string
  parent_id: string | null
  display_order: number
  is_active: boolean
}

const seed = readFileSync(path.resolve(process.cwd(), 'supabase/seed.sql'), 'utf8')
const ROW =
  /\('([0-9a-f-]{36})',\s*'((?:[^']|'')*)',\s*'([a-z0-9-]+)',\s*(NULL|'[0-9a-f-]{36}'),\s*(\d+),\s*(true|false)/g
const SEED: SeedCat[] = [...seed.matchAll(ROW)].map((m) => ({
  id: m[1] ?? '',
  name: (m[2] ?? '').replace(/''/g, "'"),
  slug: m[3] ?? '',
  parent_id: m[4] === 'NULL' ? null : (m[4] ?? '').slice(1, -1),
  display_order: Number(m[5]),
  is_active: m[6] === 'true',
}))
const SEED_BY_SLUG = new Map(SEED.map((c) => [c.slug, c]))
const idOf = (slug: string): string => {
  const cat = SEED_BY_SLUG.get(slug)
  if (!cat) throw new Error(`no seed category ${slug}`)
  return cat.id
}

// Where the moved rows sat before 313: [old group, old display order].
const MOVED_FROM: Record<string, [string, number]> = {
  photography: ['creative-media', 1],
  'videography-film': ['creative-media', 2],
  'law-legal-services': ['professional-services', 1],
  'accounting-tax-preparation': ['professional-services', 2],
  'financial-planning-wealth': ['professional-services', 3],
  insurance: ['professional-services', 7],
  'hr-staffing': ['professional-services', 5],
  'pediatric-healthcare': ['childcare-family', 4],
  'cultural-organizations': ['spiritual-community', 5],
}

const OLD_NAMES: Record<string, string> = {
  photography: 'Photography',
  'videography-film': 'Videography & Film',
  'accounting-tax-preparation': 'Accounting & Tax Preparation',
  'portrait-photography': 'Portrait Photography',
  'brand-strategy': 'Brand Strategy',
  'software-development': 'Software Development',
  'mental-health-therapy': 'Mental Health & Therapy',
  'childcare-centers': 'Childcare Centers',
  'after-school-programs': 'After-School Programs',
  'art-classes': 'Art Classes',
  'catering-events-food': 'Catering & Events',
  'health-wellness-products': 'Health & Wellness Products',
  'barber-shops': 'Barber Shops',
  'career-coaching': 'Career Coaching',
  'beauty-supply': 'Beauty Supply',
  'formal-occasion-wear': 'Formal & Occasion Wear',
  'balloon-floral-design': 'Balloon & Floral Design',
}

const NEW_SLUGS = [
  'wine-beer-spirits',
  'lash-brow',
  'tattoo-piercing',
  'dance-studios',
  'martial-arts-boxing',
  'doulas-midwives',
  'home-health-senior-care',
  'funeral-homes-memorial',
  'roofing',
  'pest-control',
  'locksmith-security',
  'coworking-office-space',
  'news-media-outlets',
  'printing-signage',
]

const MERGES: Record<string, string> = {
  'tax-services': 'accounting-tax-preparation',
  'family-photography': 'portrait-photography',
  'content-creation': 'content-creation-reels',
  'branding-marketing': 'brand-strategy',
  'app-mobile-development': 'software-development',
  'mental-behavioral-health': 'mental-health-therapy',
  'family-counseling': 'mental-health-therapy',
  'tutoring-educational-support': 'academic-tutoring',
  'early-childhood-education': 'childcare-centers',
  'youth-programs': 'after-school-programs',
  'art-instruction-workshops': 'art-classes',
  'catering-bar-service': 'catering-events-food',
  'books-media-retail': 'bookstores',
  'organic-natural-products': 'health-wellness-products',
  'mens-grooming': 'barber-shops',
  'resume-interview-coaching': 'career-coaching',
  'mobile-mechanic': 'auto-repair-mechanics',
}

const sqlStr = (s: string): string => `'${s.replace(/'/g, "''")}'`

// Levels in the fixture: two groups with more than {local}. Their children
// carry the copy 20261017 made, except one added later (still {local}) and
// one set by hand (left alone).
const GROUP_LEVELS: Record<string, [string, string]> = {
  'photography-videography': ['{local,regional,national}', 'regional'],
  'legal-financial': ['{local,regional}', 'local'],
}
const LATE_CHILD = 'commercial-photography'
const HAND_SET_CHILD = 'estate-planning'

function preTreeRows(): string {
  const rows: string[] = []
  for (const cat of SEED) {
    if (NEW_SLUGS.includes(cat.slug)) continue
    let parent = cat.parent_id
    let order = cat.display_order
    const moved = MOVED_FROM[cat.slug]
    if (moved) {
      parent = idOf(moved[0])
      order = moved[1]
    }
    const name = OLD_NAMES[cat.slug] ?? cat.name
    const active = cat.slug in MERGES ? true : cat.is_active
    const parentSlug = SEED.find((p) => p.id === parent)?.slug
    let levels: [string, string] = ['{local}', 'local']
    const groupLevels = GROUP_LEVELS[cat.parent_id === null ? cat.slug : (parentSlug ?? '')]
    if (groupLevels && cat.slug !== LATE_CHILD) levels = groupLevels
    if (cat.slug === HAND_SET_CHILD) levels = ['{national}', 'national']
    rows.push(
      `(${sqlStr(cat.id)}, ${sqlStr(name)}, ${sqlStr(cat.slug)}, ${
        parent ? sqlStr(parent) : 'NULL'
      }, ${order}, ${active}, ${sqlStr(levels[0])}, ${sqlStr(levels[1])})`
    )
  }
  return rows.join(',\n')
}

const CITY = '99999999-0000-0000-0000-000000000001'
const L_TAX = '10000000-0000-0000-0000-000000000001'
const L_MBH = '10000000-0000-0000-0000-000000000002'
const L_ACCT = '10000000-0000-0000-0000-000000000003'
const L_PHOTO = '10000000-0000-0000-0000-000000000004'
const L_OTHER = '10000000-0000-0000-0000-000000000005'
const L_SUBS = '10000000-0000-0000-0000-000000000006'

const FIXTURE = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  END $$;

  CREATE TABLE categories (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name           text NOT NULL,
    slug           text NOT NULL UNIQUE,
    parent_id      uuid REFERENCES categories(id) ON DELETE SET NULL,
    description    text,
    icon           text,
    display_order  integer DEFAULT 0,
    is_active      boolean DEFAULT true,
    allowed_levels text[] NOT NULL DEFAULT '{local}',
    default_level  text NOT NULL DEFAULT 'local'
  );

  INSERT INTO categories (id, name, slug, parent_id, display_order, is_active, allowed_levels, default_level)
  VALUES ${preTreeRows()};

  CREATE TABLE listing_details_business (listing_id uuid PRIMARY KEY, description text);

  CREATE OR REPLACE FUNCTION listing_place_text(p_city_id uuid, p_listing_id uuid)
  RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'Atlanta'::text $$;

  CREATE TABLE listings (
    id                       uuid PRIMARY KEY,
    name                     text NOT NULL,
    tagline                  text,
    service_area_description text,
    city_id                  uuid,
    category_id              uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    subcategory_ids          uuid[] NOT NULL DEFAULT '{}',
    search_vector            tsvector
  );

  -- 20261010000000_search_places.sql, verbatim body.
  CREATE OR REPLACE FUNCTION update_listings_search_vector()
  RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
  DECLARE
    cat_name        text;
    parent_cat_name text;
    biz_desc        text;
  BEGIN
    SELECT c.name, p.name INTO cat_name, parent_cat_name
    FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
    WHERE c.id = NEW.category_id;
    SELECT description INTO biz_desc FROM listing_details_business WHERE listing_id = NEW.id;
    NEW.search_vector :=
      setweight(to_tsvector('english', coalesce(NEW.name, '')), 'A') ||
      setweight(to_tsvector('english', coalesce(NEW.tagline, '')), 'B') ||
      setweight(to_tsvector('english', coalesce(cat_name, '')), 'B') ||
      setweight(to_tsvector('english', coalesce(parent_cat_name, '')), 'B') ||
      setweight(to_tsvector('english', coalesce(biz_desc, '')), 'C') ||
      setweight(to_tsvector('english', coalesce(NEW.service_area_description, '')), 'D') ||
      setweight(to_tsvector('english', coalesce(listing_place_text(NEW.city_id, NEW.id), '')), 'D');
    RETURN NEW;
  END;
  $$;
  CREATE TRIGGER listings_search_vector_update
    BEFORE INSERT OR UPDATE ON listings
    FOR EACH ROW EXECUTE FUNCTION update_listings_search_vector();

  INSERT INTO listings (id, name, city_id, category_id, subcategory_ids) VALUES
    ('${L_TAX}',   'Peach Tax Pros', '${CITY}', '${idOf('tax-services')}', '{}'),
    ('${L_MBH}',   'Calm Mind',      '${CITY}', '${idOf('mental-behavioral-health')}', '{}'),
    ('${L_ACCT}',  'Ledger Co',      '${CITY}', '${idOf('accounting-tax-preparation')}', '{}'),
    ('${L_PHOTO}', 'Shutter House',  '${CITY}', '${idOf('photography')}', '{}'),
    ('${L_OTHER}', 'Soul Kitchen',   '${CITY}', '${idOf('restaurants')}', '{}'),
    ('${L_SUBS}',  'Both Ways',      '${CITY}', '${idOf('restaurants')}',
       ARRAY['${idOf('family-photography')}', '${idOf('portrait-photography')}',
             '${idOf('youth-programs')}']::uuid[]);

  CREATE TABLE category_requests (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_category_id  uuid REFERENCES categories(id),
    created_category_id uuid REFERENCES categories(id)
  );
  INSERT INTO category_requests (parent_category_id, created_category_id)
  VALUES ('${idOf('mens-grooming')}', '${idOf('mobile-mechanic')}');

  CREATE TABLE marketplace_products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid REFERENCES categories(id));
  INSERT INTO marketplace_products (category_id) VALUES ('${idOf('organic-natural-products')}');

  CREATE TABLE sponsored_placements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid REFERENCES categories(id));
  INSERT INTO sponsored_placements (category_id) VALUES ('${idOf('books-media-retail')}');

  CREATE TABLE attribute_groups (
    id            uuid PRIMARY KEY,
    name          text NOT NULL,
    slug          text NOT NULL UNIQUE,
    description   text,
    input_type    text NOT NULL,
    applies_to    text[] NOT NULL DEFAULT '{}',
    display_order integer DEFAULT 0,
    is_filterable boolean DEFAULT true,
    is_active     boolean DEFAULT true
  );
  CREATE TABLE attribute_values (
    id            uuid PRIMARY KEY,
    group_id      uuid NOT NULL REFERENCES attribute_groups(id),
    name          text NOT NULL,
    slug          text NOT NULL,
    display_order integer DEFAULT 0,
    is_active     boolean DEFAULT true,
    UNIQUE (group_id, slug)
  );
  -- Live databases also hold value slugs unique across every group.
  CREATE UNIQUE INDEX attribute_values_slug_idx ON attribute_values (slug);
`

type CatRow = {
  id: string
  name: string
  slug: string
  parent_slug: string | null
  display_order: number
  is_active: boolean
}

const TREE_SQL = `
  SELECT c.id, c.name, c.slug, p.slug AS parent_slug, c.display_order, c.is_active
  FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
  ORDER BY c.slug`

const vectorHas = (url: string, id: string, lexeme: string): boolean =>
  exec(url, `SELECT search_vector @@ to_tsquery('english', '${lexeme}') FROM listings WHERE id = '${id}'`).trim() === 't'

describe.skipIf(!DB_REACHABLE)('20261213000000_category_reshape', () => {
  it('fixture is honest: the pre-313 tree has no new rows and the merges active', async () => {
    await withScratchDb('catreshape_before', (url) => {
      exec(url, FIXTURE)
      const rows = query<CatRow>(url, TREE_SQL)
      expect(rows.length).toBe(SEED.length - NEW_SLUGS.length)
      expect(rows.filter((r) => !r.is_active)).toEqual([])
      expect(rows.find((r) => r.slug === 'photography')?.parent_slug).toBe('creative-media')
    })
  })

  it('leaves the tree exactly as supabase/seed.sql has it', async () => {
    await withScratchDb('catreshape_tree', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const rows = query<CatRow>(url, TREE_SQL)
      const want = SEED.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        parent_slug: c.parent_id ? (SEED.find((p) => p.id === c.parent_id)?.slug ?? null) : null,
        display_order: c.display_order,
        is_active: c.is_active,
      })).sort((a, b) => (a.slug < b.slug ? -1 : 1))
      expect(rows).toEqual(want)
    })
  })

  it('moves everything on a retired category to the kept one', async () => {
    await withScratchDb('catreshape_merge', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const listings = query<{ id: string; slug: string; subs: string[] }>(
        url,
        `SELECT l.id, c.slug,
                ARRAY(SELECT s.slug FROM unnest(l.subcategory_ids) WITH ORDINALITY u(id, n)
                      JOIN categories s ON s.id = u.id ORDER BY u.n) AS subs
         FROM listings l JOIN categories c ON c.id = l.category_id ORDER BY l.id`
      )
      const byId = Object.fromEntries(listings.map((l) => [l.id, l]))
      expect(byId[L_TAX]?.slug).toBe('accounting-tax-preparation')
      expect(byId[L_MBH]?.slug).toBe('mental-health-therapy')
      expect(byId[L_PHOTO]?.slug).toBe('photography')
      // family-photography dropped (portrait already there), youth-programs swapped.
      expect(byId[L_SUBS]?.subs).toEqual(['portrait-photography', 'after-school-programs'])

      const req = query<{ parent: string; created: string }>(
        url,
        `SELECT p.slug AS parent, c.slug AS created FROM category_requests r
         JOIN categories p ON p.id = r.parent_category_id
         JOIN categories c ON c.id = r.created_category_id`
      )
      expect(req).toEqual([{ parent: 'barber-shops', created: 'auto-repair-mechanics' }])
      expect(
        exec(url, `SELECT c.slug FROM marketplace_products m JOIN categories c ON c.id = m.category_id`).trim()
      ).toBe('health-wellness-products')
      expect(
        exec(url, `SELECT c.slug FROM sponsored_placements s JOIN categories c ON c.id = s.category_id`).trim()
      ).toBe('bookstores')

      // Nothing left on a retired row anywhere.
      expect(
        exec(
          url,
          `SELECT count(*) FROM listings l JOIN categories c ON c.id = l.category_id WHERE NOT c.is_active`
        ).trim()
      ).toBe('0')
    })
  })

  it('rebuilds search vectors with the new names and groups', async () => {
    await withScratchDb('catreshape_vectors', (url) => {
      exec(url, FIXTURE)
      expect(vectorHas(url, L_ACCT, 'preparation')).toBe(true)
      expect(vectorHas(url, L_PHOTO, 'creative')).toBe(true)
      applyFile(url, MIGRATION)
      // Renamed: Accounting & Tax Services, under Legal & Financial now.
      expect(vectorHas(url, L_ACCT, 'services')).toBe(true)
      expect(vectorHas(url, L_ACCT, 'preparation')).toBe(false)
      expect(vectorHas(url, L_ACCT, 'legal')).toBe(true)
      // Merged in from tax-services: picks up the kept row's words.
      expect(vectorHas(url, L_TAX, 'accounting')).toBe(true)
      // Moved: General Photography under Photography & Videography.
      expect(vectorHas(url, L_PHOTO, 'general')).toBe(true)
      expect(vectorHas(url, L_PHOTO, 'creative')).toBe(false)
      expect(exec(url, `SELECT count(*) FROM listings WHERE search_vector IS NULL`).trim()).toBe('0')
    })
  })

  it('rebuilds vectors on any later rename of a category or its group', async () => {
    await withScratchDb('catreshape_rename', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      exec(url, `UPDATE categories SET name = 'Soul Food Restaurants' WHERE slug = 'restaurants'`)
      expect(vectorHas(url, L_OTHER, 'soul & food')).toBe(true)
      exec(url, `UPDATE categories SET name = 'Eats & Treats' WHERE slug = 'food-dining'`)
      expect(vectorHas(url, L_OTHER, 'treats')).toBe(true)
    })
  })

  it('fills levels from the group for children still on the default', async () => {
    await withScratchDb('catreshape_levels', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const levels = query<{ slug: string; allowed_levels: string[]; default_level: string }>(
        url,
        `SELECT slug, allowed_levels, default_level FROM categories
         WHERE slug IN ('photography', 'videography-film', '${LATE_CHILD}', 'insurance',
                        '${HAND_SET_CHILD}', 'restaurants', 'wine-beer-spirits')
         ORDER BY slug`
      )
      const by = Object.fromEntries(levels.map((l) => [l.slug, [l.allowed_levels, l.default_level]]))
      expect(by['photography']).toEqual([['local', 'regional', 'national'], 'regional'])
      expect(by['videography-film']).toEqual([['local', 'regional', 'national'], 'regional'])
      expect(by[LATE_CHILD]).toEqual([['local', 'regional', 'national'], 'regional'])
      expect(by['insurance']).toEqual([['local', 'regional'], 'local'])
      expect(by[HAND_SET_CHILD]).toEqual([['national'], 'national'])
      expect(by['restaurants']).toEqual([['local'], 'local'])
      expect(by['wine-beer-spirits']).toEqual([['local'], 'local'])
    })
  })

  it('adds the Cuisine group with its 15 values', async () => {
    await withScratchDb('catreshape_cuisine', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const group = query<{ name: string; input_type: string; applies_to: string[] }>(
        url,
        `SELECT name, input_type, applies_to FROM attribute_groups WHERE slug = 'cuisine'`
      )
      expect(group).toEqual([{ name: 'Cuisine', input_type: 'checkbox', applies_to: ['business', 'vendor'] }])
      const values = query<{ slug: string }>(
        url,
        `SELECT v.slug FROM attribute_values v JOIN attribute_groups g ON g.id = v.group_id
         WHERE g.slug = 'cuisine' ORDER BY v.display_order`
      )
      expect(values.length).toBe(15)
      // Same values, same order as the seed.
      const seedValues = [...seed.matchAll(/\('a2000000-0010-[0-9a-f-]+',\s*'a1000000-0000-0000-0000-000000000010',\s*'(?:[^']|'')*',\s*'([a-z0-9-]+)'/g)].map((m) => m[1])
      expect(values.map((v) => v.slug)).toEqual(seedValues)
    })
  })

  it('keeps the tree two levels deep', async () => {
    await withScratchDb('catreshape_depth', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      // A row under a subcategory.
      expect(
        raises(
          url,
          `INSERT INTO categories (name, slug, parent_id) VALUES ('Too Deep', 'too-deep', '${idOf('restaurants')}')`
        )
      ).toBe(true)
      // A group with children given a parent.
      expect(
        raises(url, `UPDATE categories SET parent_id = '${idOf('automotive')}' WHERE slug = 'food-dining'`)
      ).toBe(true)
      // A row as its own parent.
      expect(
        raises(url, `UPDATE categories SET parent_id = id WHERE slug = 'restaurants'`)
      ).toBe(true)
      // Ordinary moves still work.
      expect(
        raises(url, `UPDATE categories SET parent_id = '${idOf('automotive')}' WHERE slug = 'restaurants'`)
      ).toBe(false)
      expect(
        raises(url, `INSERT INTO categories (name, slug, parent_id) VALUES ('Fine', 'fine', '${idOf('automotive')}')`)
      ).toBe(false)
    })
  })

  it('is safe to run twice', async () => {
    await withScratchDb('catreshape_twice', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const once = query(url, TREE_SQL)
      const counts = exec(url, `SELECT (SELECT count(*) FROM attribute_values) || ',' || (SELECT count(*) FROM categories)`)
      applyFile(url, MIGRATION)
      expect(query(url, TREE_SQL)).toEqual(once)
      expect(exec(url, `SELECT (SELECT count(*) FROM attribute_values) || ',' || (SELECT count(*) FROM categories)`)).toBe(counts)
    })
  })

  it('does not let the app roles call the refresh function', async () => {
    await withScratchDb('catreshape_grants', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const can = exec(
        url,
        `SELECT has_function_privilege('authenticated', 'refresh_search_vectors_for_category()', 'EXECUTE')`
      ).trim()
      expect(can).toBe('f')
    })
  })
})
