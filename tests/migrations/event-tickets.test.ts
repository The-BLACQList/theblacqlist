// Ticket 453: the ticket columns on listing_details_event. Runs the real event
// table migration first, then this one, on a throwaway local database. Skipped
// when no local Postgres is reachable, like the rest of this folder.

import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const BASE = path.join(MIGRATIONS_DIR, '20260622000007_event_entity.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20270117000000_event_tickets.sql')
const EVENT = '11111111-1111-4111-8111-111111111111'

const FIXTURE = `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
    THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
    THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE FUNCTION update_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
CREATE TABLE listings (
  id uuid PRIMARY KEY, owner_user_id uuid, status text, entity_type text, deleted_at timestamptz
);
`

const set = (assignment: string) => `UPDATE listing_details_event SET ${assignment};`

function setup(url: string) {
  exec(url, FIXTURE)
  applyFile(url, BASE)
  // A row from before the change, with a button value that is no longer offered.
  exec(
    url,
    `INSERT INTO listings (id, status, entity_type) VALUES ('${EVENT}', 'published', 'event');
     INSERT INTO listing_details_event (listing_id, starts_at, cta_type) VALUES ('${EVENT}', now(), 'visit');`
  )
}

describe.skipIf(!DB_REACHABLE)('migration: 20270117000000_event_tickets', () => {
  it('keeps old events, not sold out and with no note, and runs twice safely', async () => {
    await withScratchDb('event_tickets_rows', (url) => {
      setup(url)
      expect(raises(url, set(`cta_type = 'book'`))).toBe(true)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      expect(
        query(url, 'SELECT cta_type, tickets_sold_out, ticket_notes FROM listing_details_event')
      ).toEqual([{ cta_type: 'visit', tickets_sold_out: false, ticket_notes: null }])
    })
  })

  it('takes Book Now, refuses unknown buttons and a note over 300 characters', async () => {
    await withScratchDb('event_tickets_checks', (url) => {
      setup(url)
      applyFile(url, MIGRATION)
      for (const button of ['get-tickets', 'rsvp', 'register', 'book', 'learn-more', 'visit', 'contact'])
        expect(raises(url, set(`cta_type = '${button}'`)), button).toBe(false)
      expect(raises(url, set(`cta_type = 'buy'`))).toBe(true)
      expect(raises(url, set(`ticket_notes = repeat('a', 300)`))).toBe(false)
      expect(raises(url, set(`ticket_notes = repeat('a', 301)`))).toBe(true)
      expect(raises(url, set(`tickets_sold_out = null`))).toBe(true)
    })
  })
})
