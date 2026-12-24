// =============================================================================
// Migration test: 20270121000000_reviews_media_update_columns.sql
// =============================================================================
// Ticket 488. What this pins:
//
//   * Before: a page owner can change a review's stars, and an uploader can
//     approve or move their own photo. This proves the fixture shows the gap.
//   * After: both are refused, column by column.
//   * After: the owner's reply and the photo description still save, and
//     updated_at still moves.
//   * The service role still changes everything.
//   * Running it twice is safe, and the DOWN block in the file undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270121000000_reviews_media_update_columns.sql')
const REPLY_RULE = path.join(MIGRATIONS_DIR, '20260517000001_reviews_owner_response.sql')

const OWNER = 'a0000000-0000-4000-8000-000000000001'
const MEMBER = 'a0000000-0000-4000-8000-000000000002'
const PAGE = 'b0000000-0000-4000-8000-000000000001'
const OTHER_PAGE = 'b0000000-0000-4000-8000-000000000002'
const REVIEW = 'c0000000-0000-4000-8000-000000000001'
const PHOTO = 'd0000000-0000-4000-8000-000000000001'

// The two tables and their row rules as the real migrations define them, with
// the whole-table grants Supabase gives by default.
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
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
  END $$;

  CREATE TABLE listings (id uuid PRIMARY KEY, owner_user_id uuid, deleted_at timestamptz);
  CREATE TABLE reviews (
    id uuid PRIMARY KEY,
    listing_id uuid NOT NULL REFERENCES listings(id),
    reviewer_user_id uuid,
    rating integer NOT NULL,
    title text,
    body text,
    status text NOT NULL,
    is_verified_purchase boolean NOT NULL DEFAULT false,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT '2026-01-01'
  );
  CREATE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
  CREATE TRIGGER set_updated_at BEFORE UPDATE ON reviews
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
  CREATE TABLE media_attachments (
    id uuid PRIMARY KEY,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    file_path text NOT NULL,
    alt_text text,
    album text,
    is_approved boolean NOT NULL DEFAULT true,
    uploaded_by uuid
  );

  ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
  ALTER TABLE media_attachments ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "read published" ON reviews FOR SELECT TO anon, authenticated
    USING (status = 'published');
  CREATE POLICY "read own media" ON media_attachments FOR SELECT TO authenticated
    USING (uploaded_by = auth.uid());
  CREATE POLICY "media_attachments: uploader update own"
    ON media_attachments FOR UPDATE TO authenticated
    USING (uploaded_by = auth.uid())
    WITH CHECK (uploaded_by = auth.uid());

  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;

  INSERT INTO listings VALUES ('${PAGE}', '${OWNER}', NULL), ('${OTHER_PAGE}', NULL, NULL);
  INSERT INTO reviews (id, listing_id, reviewer_user_id, rating, body, status, published_at)
    VALUES ('${REVIEW}', '${PAGE}', '${MEMBER}', 2, 'Slow service.', 'published', now());
  INSERT INTO media_attachments (id, entity_type, entity_id, file_path, is_approved, uploaded_by)
    VALUES ('${PHOTO}', 'review', '${REVIEW}', 'reviews/x.jpg', false, '${MEMBER}');
`

type Role = 'anon' | 'authenticated' | 'service_role'

function as(role: Role, uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const one = (url: string, sql: string) => exec(url, sql).trim()
const review = (set: string) => `UPDATE reviews SET ${set} WHERE id = '${REVIEW}';`
const photo = (set: string) => `UPDATE media_attachments SET ${set} WHERE id = '${PHOTO}';`

const REVIEW_BLOCKED = [
  'rating = 5',
  `title = 'Great'`,
  `body = 'Great service.'`,
  `status = 'published'`,
  'is_verified_purchase = true',
  `created_at = '2020-01-01'`,
  `published_at = '2020-01-01'`,
  `reviewer_user_id = '${OWNER}'`,
  `owner_response = 'Thank you.', rating = 5`,
]
const MOVE_PHOTO = `entity_type = 'listing', entity_id = '${OTHER_PAGE}'`
const PHOTO_BLOCKED = [
  'is_approved = true',
  MOVE_PHOTO,
  `file_path = 'listings/y.jpg'`,
  `uploaded_by = '${OWNER}'`,
  `album = 'Menu'`,
]

async function withFixture(name: string, migrate: boolean, fn: (url: string) => void) {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, REPLY_RULE)
    if (migrate) applyFile(url, MIGRATION)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20270121000000 reviews and photos update columns', () => {
  it('shows the gap before it runs', async () => {
    await withFixture('t488_before', false, (url) => {
      exec(url, as('authenticated', OWNER, review('rating = 5')))
      expect(one(url, 'SELECT rating FROM reviews;')).toBe('5')
      exec(url, as('authenticated', MEMBER, photo(MOVE_PHOTO)))
      expect(one(url, 'SELECT entity_id FROM media_attachments;')).toBe(OTHER_PAGE)
      exec(url, as('authenticated', MEMBER, photo('is_approved = true')))
      expect(one(url, 'SELECT is_approved FROM media_attachments;')).toBe('t')
    })
  })

  it('stops an owner changing anything but the reply', async () => {
    await withFixture('t488_reviews', true, (url) => {
      for (const set of REVIEW_BLOCKED) {
        expect(raises(url, as('authenticated', OWNER, review(set))), set).toBe(true)
      }
      expect(raises(url, as('anon', '', review('rating = 5')))).toBe(true)
      expect(one(url, `SELECT rating || body FROM reviews;`)).toBe('2Slow service.')
    })
  })

  it('still saves the owner’s reply, for that owner only', async () => {
    await withFixture('t488_reply', true, (url) => {
      const reply = review(`owner_response = 'Thank you.', owner_responded_at = now()`)
      exec(url, as('authenticated', MEMBER, reply))
      expect(one(url, 'SELECT owner_response IS NULL FROM reviews;')).toBe('t')
      exec(url, as('authenticated', OWNER, reply))
      expect(one(url, 'SELECT owner_response FROM reviews;')).toBe('Thank you.')
      expect(one(url, `SELECT updated_at > '2026-01-02' FROM reviews;`)).toBe('t')
    })
  })

  it('stops an uploader approving or moving a photo, and keeps the description', async () => {
    await withFixture('t488_photos', true, (url) => {
      for (const set of PHOTO_BLOCKED) {
        expect(raises(url, as('authenticated', MEMBER, photo(set))), set).toBe(true)
      }
      exec(url, as('authenticated', MEMBER, photo(`alt_text = 'The front door'`)))
      expect(one(url, 'SELECT alt_text FROM media_attachments;')).toBe('The front door')
    })
  })

  it('leaves the service role alone', async () => {
    await withFixture('t488_service', true, (url) => {
      exec(url, as('service_role', '', review(`status = 'removed'`)))
      exec(url, as('service_role', '', photo(`is_approved = true, album = 'Menu'`)))
      expect(one(url, 'SELECT status FROM reviews;')).toBe('removed')
      expect(one(url, 'SELECT is_approved FROM media_attachments;')).toBe('t')
    })
  })

  it('runs twice, and the DOWN block undoes it', async () => {
    await withFixture('t488_twice', true, (url) => {
      applyFile(url, MIGRATION)
      const file = fs.readFileSync(MIGRATION, 'utf8')
      const down = file
        .slice(file.indexOf('DOWN PLAN'))
        .split('\n')
        .filter((l) => l.startsWith('-- GRANT'))
        .map((l) => l.slice(3))
      expect(down).toHaveLength(2)
      exec(url, down.join('\n'))
      expect(raises(url, as('authenticated', OWNER, review('rating = 5')))).toBe(false)
      expect(raises(url, as('authenticated', MEMBER, photo('is_approved = true')))).toBe(false)
    })
  })
})
