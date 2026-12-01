// =============================================================================
// Migration test: 20261211000000_account_standing.sql (ticket 303)
// =============================================================================
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261211000000_account_standing.sql')

const ADMIN = '99999999-9999-4999-8999-999999999999'
const OWNER = '11111111-1111-4111-8111-111111111111'
const AUTHOR = '22222222-2222-4222-8222-222222222222'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'
const CITY = 'c0000000-0000-4000-8000-000000000001'
const PAGE = 'a1000000-0000-4000-8000-000000000001'
const PENDING = 'a1000000-0000-4000-8000-000000000002'
const JOB = 'a1000000-0000-4000-8000-000000000003'
const OTHER_PAGE = 'a1000000-0000-4000-8000-000000000004'
const DRAFT = 'a1000000-0000-4000-8000-000000000005'
const CONVO = 'b0000000-0000-4000-8000-000000000001'
const QUEUE = 'd0000000-0000-4000-8000-000000000001'

const FIXTURE = `
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
  END $$;

  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE TABLE auth.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);

  CREATE TABLE cities (id uuid PRIMARY KEY, slug text, name text);
  CREATE TABLE listings (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name          text NOT NULL,
    slug          text NOT NULL UNIQUE,
    entity_type   text NOT NULL DEFAULT 'business',
    status        text NOT NULL DEFAULT 'draft',
    owner_user_id uuid,
    city_id       uuid REFERENCES cities(id),
    created_at    timestamptz NOT NULL DEFAULT clock_timestamp(),
    deleted_at    timestamptz,
    last_admin_updated_at timestamptz
  );
  ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "listings: owner all" ON listings FOR ALL TO authenticated
    USING (owner_user_id = auth.uid()) WITH CHECK (owner_user_id = auth.uid());

  CREATE FUNCTION owns_listing(p uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM listings WHERE id = p AND owner_user_id = auth.uid())
  $$;

  CREATE TABLE reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id uuid REFERENCES listings(id),
    reviewer_user_id uuid,
    status text NOT NULL,
    reviewed_at timestamptz,
    reviewed_by uuid,
    owner_response text,
    owner_responded_at timestamptz
  );
  ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "reviews: insert own" ON reviews FOR INSERT TO authenticated
    WITH CHECK (reviewer_user_id = auth.uid());
  CREATE POLICY "reviews: read" ON reviews FOR SELECT TO authenticated USING (true);
  CREATE POLICY "owner_can_respond_to_reviews" ON reviews FOR UPDATE TO authenticated
    USING (owns_listing(listing_id)) WITH CHECK (owns_listing(listing_id));

  CREATE TABLE media_attachments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uploaded_by uuid);
  CREATE TABLE listing_posts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author_user_id uuid);
  CREATE TABLE claims (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claimant_user_id uuid);
  ALTER TABLE media_attachments ENABLE ROW LEVEL SECURITY;
  ALTER TABLE listing_posts ENABLE ROW LEVEL SECURITY;
  ALTER TABLE claims ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "own" ON media_attachments FOR INSERT TO authenticated WITH CHECK (uploaded_by = auth.uid());
  CREATE POLICY "own" ON listing_posts FOR INSERT TO authenticated WITH CHECK (author_user_id = auth.uid());
  CREATE POLICY "own" ON claims FOR INSERT TO authenticated WITH CHECK (claimant_user_id = auth.uid());

  CREATE TABLE conversations (
    id uuid PRIMARY KEY, listing_id uuid, customer_user_id uuid, last_message_preview text
  );
  CREATE TABLE messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid REFERENCES conversations(id),
    sender_user_id uuid,
    body text
  );
  ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
  CREATE TABLE messaging_suspensions (
    user_id uuid PRIMARY KEY, suspended_by uuid, queue_item_id uuid
  );

  CREATE TABLE moderation_queue (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    queue_type text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    resolved_at timestamptz,
    CONSTRAINT moderation_queue_queue_type_check CHECK (queue_type IN ('claim', 'message_report'))
  );

  CREATE TABLE page_do_not_re_add (
    page_id uuid PRIMARY KEY, slug text, name text, city_slug text, city_name text,
    reason text NOT NULL, marked_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT page_do_not_re_add_reason_check
      CHECK (reason IN ('owner_asked', 'closed', 'not_eligible', 'duplicate', 'other'))
  );
  CREATE FUNCTION admin_hide_page(uuid, uuid, text, text, boolean) RETURNS text
    LANGUAGE sql AS $$ SELECT 'stub' $$;

  CREATE TABLE admin_audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid, action text NOT NULL, target_table text, target_id uuid,
    before_state jsonb, after_state jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  INSERT INTO auth.users VALUES ('${ADMIN}'), ('${OWNER}'), ('${AUTHOR}'), ('${CUSTOMER}');
  INSERT INTO auth.sessions (user_id) VALUES ('${OWNER}'), ('${OWNER}'), ('${AUTHOR}');
  INSERT INTO cities VALUES ('${CITY}', 'atlanta-ga', 'Atlanta');
  INSERT INTO listings (id, name, slug, entity_type, status, owner_user_id, city_id) VALUES
    ('${PAGE}',       'Made Up Bakery', 'made-up-bakery', 'business', 'published', '${OWNER}', '${CITY}'),
    ('${PENDING}',    'Made Up Salon',  'made-up-salon',  'business', 'pending',   '${OWNER}', '${CITY}'),
    ('${JOB}',        'Made Up Job',    'made-up-job',    'job',      'published', '${OWNER}', '${CITY}'),
    ('${DRAFT}',      'Made Up Draft',  'made-up-draft',  'business', 'draft',     '${OWNER}', '${CITY}'),
    ('${OTHER_PAGE}', 'Someone Else',   'someone-else',   'business', 'published', '${CUSTOMER}', '${CITY}');
  INSERT INTO reviews (listing_id, reviewer_user_id, status, owner_response, owner_responded_at) VALUES
    ('${PAGE}', '${AUTHOR}', 'published', 'Not welcome here.', now()),
    ('${OTHER_PAGE}', '${OWNER}', 'published', NULL, NULL);
  INSERT INTO conversations VALUES ('${CONVO}', '${PAGE}', '${CUSTOMER}', 'last words');
  INSERT INTO messages (conversation_id, sender_user_id, body) VALUES
    ('${CONVO}', '${CUSTOMER}', 'Hello'), ('${CONVO}', '${OWNER}', 'Go away');
  INSERT INTO moderation_queue (id, queue_type) VALUES ('${QUEUE}', 'message_report');
`

const GRANTS = `
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON listings, reviews, media_attachments, listing_posts, claims,
    messages, conversations TO authenticated;
`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    // The real admin_hide_page (ticket 284) is replaced by this migration.
    applyFile(url, MIGRATION)
    exec(url, GRANTS)
    fn(url)
  })
}

const call = (url: string, sql: string) => exec(url, sql).trim()
const restrict = (who = OWNER, queue = 'NULL') =>
  `SELECT admin_restrict_account('${who}', '${ADMIN}', 'against_mission', 'Told a customer to leave', ${queue})`
const ban = (who = OWNER, queue = 'NULL') =>
  `SELECT admin_ban_account('${who}', '${ADMIN}', 'hate_or_discrimination', 'Slur in a reply', ${queue})`
const lift = (who = OWNER) => `SELECT admin_lift_standing('${who}', '${ADMIN}', 'Appeal upheld')`
const appeal = (who = OWNER) => `SELECT admin_standing_appeal_received('${who}', '${ADMIN}')`
const listing = (url: string, id: string) =>
  query<{ status: string; discover_hold: boolean }>(url, `SELECT status, discover_hold FROM listings WHERE id = '${id}'`)[0]!
const actions = (url: string) =>
  query<{ action: string }>(url, 'SELECT action FROM admin_audit_log ORDER BY created_at').map((a) => a.action)

/** Last line only: SET and set_config print first. */
function as(url: string, uid: string, sql: string): string {
  return exec(url, `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${uid}', false); ${sql}`)
    .trim()
    .split('\n')
    .pop()!
}
const asRaises = (url: string, uid: string, sql: string) =>
  raises(url, `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${uid}', false); ${sql}`)

describe.skipIf(!DB_REACHABLE)('20261211000000_account_standing', () => {
  it('restrict: holds pages out of Discover, resolves the report, audits; lift undoes it', async () => {
    await withMigrated('303_restrict', (url) => {
      expect(call(url, restrict(OWNER, `'${QUEUE}'`))).toBe('ok')
      expect(listing(url, PAGE)).toEqual({ status: 'published', discover_hold: true })
      expect(listing(url, OTHER_PAGE).discover_hold).toBe(false)
      expect(query(url, `SELECT status FROM moderation_queue WHERE id = '${QUEUE}'`)).toEqual([{ status: 'resolved' }])
      expect(
        query<{ ok: boolean }>(url, `SELECT appeal_until - set_at = interval '14 days' AS ok FROM account_standing`)
      ).toEqual([{ ok: true }])
      expect(call(url, restrict())).toBe('already_restricted')

      expect(call(url, appeal())).toBe('ok')
      expect(call(url, appeal())).toBe('already_received')

      expect(call(url, lift())).toBe('ok')
      expect(listing(url, PAGE).discover_hold).toBe(false)
      expect(call(url, lift())).toBe('not_found')
      expect(actions(url)).toEqual(['restrict_account', 'standing_appeal_received', 'lift_standing'])

      // A second restriction after a lift starts fresh, with a new appeal.
      expect(call(url, restrict())).toBe('ok')
      expect(query(url, 'SELECT appeal_received_at FROM account_standing')).toEqual([{ appeal_received_at: null }])
    })
  })

  it('a restricted account cannot post, reply, or send a page to review', async () => {
    await withMigrated('303_cant_post', (url) => {
      // Before: allowed.
      expect(as(url, OWNER, `WITH i AS (INSERT INTO claims (claimant_user_id) VALUES ('${OWNER}') RETURNING 1) SELECT 'in' FROM i`)).toBe('in')
      call(url, restrict())
      const blocked = [
        `INSERT INTO claims (claimant_user_id) VALUES ('${OWNER}')`,
        `INSERT INTO media_attachments (uploaded_by) VALUES ('${OWNER}')`,
        `INSERT INTO listing_posts (author_user_id) VALUES ('${OWNER}')`,
        `INSERT INTO reviews (listing_id, reviewer_user_id, status) VALUES ('${OTHER_PAGE}', '${OWNER}', 'intake')`,
        `INSERT INTO listings (name, slug, owner_user_id) VALUES ('New', 'new-one', '${OWNER}')`,
        `UPDATE reviews SET owner_response = 'Thanks' WHERE listing_id = '${PAGE}'`,
        `UPDATE listings SET status = 'pending' WHERE id = '${DRAFT}'`,
        `UPDATE listings SET discover_hold = false WHERE id = '${PAGE}'`,
      ]
      for (const sql of blocked) expect(asRaises(url, OWNER, sql)).toBe(true)
      // Editing what is already there is still allowed.
      expect(as(url, OWNER, `WITH u AS (UPDATE listings SET name = 'Renamed' WHERE id = '${PAGE}' RETURNING name) SELECT name FROM u`)).toBe('Renamed')
      // Someone in good standing is untouched, and can't set the hold themselves.
      expect(as(url, CUSTOMER, `WITH i AS (INSERT INTO claims (claimant_user_id) VALUES ('${CUSTOMER}') RETURNING 1) SELECT 'in' FROM i`)).toBe('in')
      expect(asRaises(url, CUSTOMER, `UPDATE listings SET discover_hold = true WHERE id = '${OTHER_PAGE}'`)).toBe(true)
    })
  })

  it('ban: hides pages, jobs, reviews, replies and messages, marks pages, keeps the evidence', async () => {
    await withMigrated('303_ban', (url) => {
      call(url, restrict())
      expect(call(url, ban(OWNER, `'${QUEUE}'`))).toBe('ok')

      expect(listing(url, PAGE)).toEqual({ status: 'unpublished', discover_hold: true })
      expect(listing(url, PENDING).status).toBe('draft')
      expect(listing(url, DRAFT).status).toBe('draft')
      expect(listing(url, JOB).status).toBe('unpublished')
      expect(
        query<{ page_id: string; reason: string }>(url, 'SELECT page_id, reason FROM page_do_not_re_add ORDER BY name')
          .map((m) => [m.page_id, m.reason])
      ).toEqual([
        [PAGE, 'conduct'],
        [DRAFT, 'conduct'],
        [PENDING, 'conduct'],
      ])

      // Their review elsewhere is removed; their reply on their page is gone,
      // the other person's review stays up.
      expect(query(url, `SELECT status FROM reviews WHERE reviewer_user_id = '${OWNER}'`)).toEqual([{ status: 'removed' }])
      expect(query(url, `SELECT status, owner_response FROM reviews WHERE listing_id = '${PAGE}'`)).toEqual([
        { status: 'published', owner_response: null },
      ])
      expect(query(url, `SELECT count(*)::int AS n FROM reviews`)).toEqual([{ n: 2 }])

      // Messages: hidden from the customer, still in the table.
      expect(as(url, CUSTOMER, 'SELECT count(*) FROM messages')).toBe('1')
      expect(query(url, 'SELECT count(*)::int AS n FROM messages')).toEqual([{ n: 2 }])
      expect(query(url, 'SELECT last_message_preview FROM conversations')).toEqual([{ last_message_preview: null }])
      expect(query(url, 'SELECT user_id FROM messaging_suspensions')).toEqual([{ user_id: OWNER }])

      const audit = query<{ action: string; before_state: { status: string; owner_replies: unknown[] } }>(
        url,
        `SELECT action, before_state FROM admin_audit_log WHERE action = 'ban_account'`
      )[0]!
      expect(audit.before_state.status).toBe('restricted')
      expect(audit.before_state.owner_replies).toHaveLength(1)
      expect(actions(url)).toContain('unpublish_page')

      expect(call(url, ban())).toBe('already_banned')
      expect(call(url, restrict())).toBe('already_banned')

      // Sign-out: sessions for this account only.
      expect(call(url, `SELECT admin_end_sessions('${OWNER}')`)).toBe('2')
      expect(query(url, 'SELECT count(*)::int AS n FROM auth.sessions')).toEqual([{ n: 1 }])

      // Lift ends the ban; the hidden page stays hidden until Put Back.
      expect(call(url, lift())).toBe('ok')
      expect(listing(url, PAGE)).toEqual({ status: 'unpublished', discover_hold: false })
    })
  })

  it('refuses bad input and yourself, and nobody but the service role may call', async () => {
    await withMigrated('303_refusals', (url) => {
      expect(raises(url, `SELECT admin_restrict_account('${ADMIN}', '${ADMIN}', 'other', 'x', NULL)`)).toBe(true)
      expect(raises(url, `SELECT admin_restrict_account('${OWNER}', '${ADMIN}', 'because', 'x', NULL)`)).toBe(true)
      expect(raises(url, `SELECT admin_ban_account('${OWNER}', '${ADMIN}', 'other', '  ', NULL)`)).toBe(true)
      expect(raises(url, `SELECT admin_restrict_account('${OWNER}', NULL, 'other', 'x', NULL)`)).toBe(true)
      expect(raises(url, `SELECT admin_lift_standing('${OWNER}', '${ADMIN}', '')`)).toBe(true)
      expect(call(url, appeal())).toBe('not_found')
      expect(query(url, 'SELECT count(*)::int AS n FROM account_standing')).toEqual([{ n: 0 }])

      for (const fn of [restrict(), ban(), lift(), appeal(), `SELECT admin_end_sessions('${OWNER}')`]) {
        expect(asRaises(url, CUSTOMER, fn)).toBe(true)
      }
      expect(asRaises(url, CUSTOMER, 'SELECT * FROM account_standing')).toBe(true)
    })
  })

  it('a late appeal is refused', async () => {
    await withMigrated('303_late_appeal', (url) => {
      call(url, restrict())
      exec(url, `UPDATE account_standing SET appeal_until = now() - interval '1 minute'`)
      expect(call(url, appeal())).toBe('too_late')
    })
  })

  it('accepts both new report queue types and the conduct reason', async () => {
    await withMigrated('303_checks', (url) => {
      exec(url, `INSERT INTO moderation_queue (queue_type) VALUES ('photo_report'), ('review_report')`)
      expect(raises(url, `INSERT INTO moderation_queue (queue_type) VALUES ('nonsense')`)).toBe(true)
      expect(raises(url, `INSERT INTO page_do_not_re_add (page_id, reason) VALUES (gen_random_uuid(), 'conduct')`)).toBe(
        false
      )
      expect(call(url, `SELECT admin_hide_page('${OTHER_PAGE}', '${ADMIN}', 'conduct', '', true)`)).toBe('ok')
    })
  })
})
