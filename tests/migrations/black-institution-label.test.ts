// =============================================================================
// Migration test: 20270124000000_black_institution_label.sql (ticket 508)
// =============================================================================
// Only The BLACQList gives a page the Black Institution label. A signed-in
// person can write to their own listings row through the API, so these tests do
// that: connect AS `authenticated` with a real JWT subject and send the write.
//
// Three groups: people can't take or drop the label; owners keep every label
// write they had; the team's own writes pass. Plus the job exception (a job
// copies its employer's label), the category row, a re-run and the DOWN plan.
//
// Skipped when no local Postgres is reachable. These tests CREATE and DROP
// databases: never staging or prod.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270124000000_black_institution_label.sql')
const OWNER = '11111111-1111-1111-1111-111111111111'
const COLLEGE_OWNER = '22222222-2222-2222-2222-222222222222'
const DRAFT_COLLEGE_OWNER = '33333333-3333-3333-3333-333333333333'
const GROUP_ID = 'c0000001-0000-0000-0000-000000000009'

const FIXTURE = `
  DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;

  CREATE TABLE public.categories (
    id             uuid PRIMARY KEY,
    name           text NOT NULL,
    slug           text NOT NULL UNIQUE,
    parent_id      uuid REFERENCES public.categories(id),
    display_order  int,
    is_active      boolean NOT NULL DEFAULT true,
    description    text,
    default_level  text NOT NULL DEFAULT 'local',
    allowed_levels text[] NOT NULL DEFAULT '{local}'
  );
  INSERT INTO public.categories (id, name, slug, parent_id, display_order)
  VALUES ('${GROUP_ID}', 'Education & Tutoring', 'education-tutoring', NULL, 9);

  CREATE TABLE listings (
    slug            text PRIMARY KEY,
    entity_type     text NOT NULL DEFAULT 'business',
    tagline         text,
    status          text NOT NULL DEFAULT 'published',
    owner_user_id   uuid,
    deleted_at      timestamptz,
    ownership_label text NOT NULL DEFAULT 'black_owned'
      CONSTRAINT listings_ownership_label_check CHECK (ownership_label IN ('black_owned', 'ally'))
  );
  ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
  CREATE POLICY r ON listings FOR SELECT TO anon, authenticated
    USING (status = 'published' OR owner_user_id = auth.uid());
  CREATE POLICY i ON listings FOR INSERT TO authenticated WITH CHECK (owner_user_id = auth.uid());
  CREATE POLICY u ON listings FOR UPDATE TO authenticated
    USING (owner_user_id = auth.uid()) WITH CHECK (owner_user_id = auth.uid());
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE ON listings TO anon, authenticated, service_role;

  INSERT INTO listings (slug, owner_user_id) VALUES ('shop', '${OWNER}');
`
/** Pages that carry the label, given by the team after the migration. */
const LABELLED = `
  INSERT INTO listings (slug, owner_user_id, status, ownership_label) VALUES
    ('college', '${COLLEGE_OWNER}', 'published', 'black_institution'),
    ('draft-college', '${DRAFT_COLLEGE_OWNER}', 'draft', 'black_institution');
`

const as = (uid: string, sql: string) =>
  `BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = '${uid}'; ${sql}; COMMIT;`
const label = (url: string, slug: string) =>
  query<{ l: string }>(url, `SELECT ownership_label AS l FROM listings WHERE slug = '${slug}'`)[0]?.l
const set = (slug: string, to: string) =>
  `UPDATE listings SET ownership_label = '${to}' WHERE slug = '${slug}'`
const add = (slug: string, uid: string, type: string, to: string) =>
  `INSERT INTO listings (slug, entity_type, status, owner_user_id, ownership_label)
   VALUES ('${slug}', '${type}', 'draft', '${uid}', '${to}')`

async function ready(name: string, fn: (url: string) => void) {
  await withScratchDb(name, async (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION)
    exec(url, LABELLED)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('20270124000000_black_institution_label', () => {
  it('without the guard, an owner could take the label', async () => {
    await withScratchDb('bi_unguarded', async (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      exec(url, 'DROP TRIGGER a1_listings_institution_label_guard ON listings')
      exec(url, as(OWNER, set('shop', 'black_institution')))
      expect(label(url, 'shop')).toBe('black_institution')
    })
  })

  it('stops a person from taking or dropping the label', async () => {
    await ready('bi_attacks', (url) => {
      expect(raises(url, as(OWNER, set('shop', 'black_institution')))).toBe(true)
      expect(raises(url, as(OWNER, add('fake', OWNER, 'business', 'black_institution')))).toBe(true)
      expect(raises(url, as(COLLEGE_OWNER, set('college', 'black_owned')))).toBe(true)
      expect(raises(url, as(COLLEGE_OWNER, set('college', 'ally')))).toBe(true)
      expect(label(url, 'shop')).toBe('black_owned')
      expect(label(url, 'college')).toBe('black_institution')
    })
  })

  it('leaves owners every write they had', async () => {
    await ready('bi_owner', (url) => {
      exec(url, as(OWNER, set('shop', 'ally')))
      expect(label(url, 'shop')).toBe('ally')
      exec(url, as(OWNER, set('shop', 'black_owned')))
      exec(url, as(OWNER, add('second', OWNER, 'business', 'ally')))
      // The owner of a labelled page edits the rest of it.
      exec(url, as(COLLEGE_OWNER, `UPDATE listings SET tagline = 'Hi' WHERE slug = 'college'`))
      expect(query(url, `SELECT tagline FROM listings WHERE slug = 'college'`)).toEqual([
        { tagline: 'Hi' },
      ])
    })
  })

  it('lets a job copy its employer, and only its employer', async () => {
    await ready('bi_jobs', (url) => {
      exec(url, as(COLLEGE_OWNER, add('job', COLLEGE_OWNER, 'job', 'black_institution')))
      expect(label(url, 'job')).toBe('black_institution')
      exec(url, as(COLLEGE_OWNER, set('job', 'black_owned')))
      exec(url, as(COLLEGE_OWNER, set('job', 'black_institution')))
      expect(raises(url, as(OWNER, add('fake-job', OWNER, 'job', 'black_institution')))).toBe(true)
      // A page nobody can see yet doesn't count.
      expect(
        raises(url, as(DRAFT_COLLEGE_OWNER, add('early', DRAFT_COLLEGE_OWNER, 'job', 'black_institution')))
      ).toBe(true)
      // A labelled job can't be used to label a business page.
      expect(raises(url, as(COLLEGE_OWNER, add('side', COLLEGE_OWNER, 'business', 'black_institution')))).toBe(true)
    })
  })

  it('lets the team give and take it, and still refuses unknown values', async () => {
    await ready('bi_team', (url) => {
      const team = (sql: string) => `BEGIN; SET LOCAL ROLE service_role; ${sql}; COMMIT;`
      exec(url, team(set('shop', 'black_institution')))
      expect(label(url, 'shop')).toBe('black_institution')
      exec(url, team(set('shop', 'black_owned')))
      expect(raises(url, team(set('shop', 'institution')))).toBe(true)
    })
  })

  it('adds the category once, changes no page, and runs again cleanly', async () => {
    await ready('bi_rerun', (url) => {
      applyFile(url, MIGRATION)
      expect(
        query(url, `SELECT slug, parent_id::text, default_level FROM categories WHERE parent_id IS NOT NULL`)
      ).toEqual([{ slug: 'colleges-universities', parent_id: GROUP_ID, default_level: 'local' }])
      expect(label(url, 'shop')).toBe('black_owned')
      expect(label(url, 'college')).toBe('black_institution')
    })
  })

  it('rolls back with the DOWN plan in its header', async () => {
    await withScratchDb('bi_down', async (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const header = readFileSync(MIGRATION, 'utf8').split('-- Then:\n')[1]!.split('-- ====')[0]!
      exec(url, header.replace(/^--/gm, ''))
      expect(raises(url, set('shop', 'black_institution'))).toBe(true)
      expect(query(url, `SELECT count(*)::int AS n FROM categories`)).toEqual([{ n: 1 }])
      expect(query(url, `SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal`)).toEqual([{ n: 0 }])
    })
  })
})
