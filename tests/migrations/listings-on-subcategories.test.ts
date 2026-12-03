// =============================================================================
// Migration test: 20261215000000_listings_on_subcategories.sql (ticket 315)
// =============================================================================
// The trigger: a published or in-review, non-job listing can't be on a group.
// It fires on INSERT and UPDATE OF status, category_id only, so an old row
// still on a group can be edited, viewed and scored. A second run is safe.
//
// Also the re-file SQL from lib/listings/refilePlan.ts (emitApplySql /
// emitRollbackSql), run for real: it moves and tags, refuses a second run,
// stops on drift with nothing written, and the rollback undoes only what the
// run logged, once.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { emitApplySql, emitRollbackSql, refileRunId, type RefilePlan } from '@/lib/listings/refilePlan'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261215000000_listings_on_subcategories.sql')

const G_FOOD = 'c0000000-0000-0000-0000-000000000001'
const C_REST = 'c0000000-0000-0000-0000-000000000002'
const C_WINE = 'c0000000-0000-0000-0000-000000000003'
const G_FARM = 'c0000000-0000-0000-0000-000000000004'
const C_FARM = 'c0000000-0000-0000-0000-000000000005'
const C_OLD = 'c0000000-0000-0000-0000-000000000006'

const L_LEGACY = '10000000-0000-0000-0000-000000000001'
const L_WINERY = '10000000-0000-0000-0000-000000000002'
const L_CAFE = '10000000-0000-0000-0000-000000000003'

const CUISINE = 'a1000000-0000-0000-0000-000000000010'

const FIXTURE = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  END $$;

  CREATE TABLE categories (
    id        uuid PRIMARY KEY,
    name      text NOT NULL,
    slug      text NOT NULL UNIQUE,
    parent_id uuid REFERENCES categories(id),
    is_active boolean NOT NULL DEFAULT true
  );
  INSERT INTO categories VALUES
    ('${G_FOOD}', 'Food & Dining', 'food-dining', NULL, true),
    ('${C_REST}', 'Restaurants', 'restaurants', '${G_FOOD}', true),
    ('${C_WINE}', 'Wine, Beer & Spirits', 'wine-beer-spirits', '${G_FOOD}', true),
    ('${G_FARM}', 'Farms & Food Producers', 'farms-food', NULL, true),
    ('${C_FARM}', 'Farms & Farm Stands', 'farms-farm-stands', '${G_FARM}', true),
    ('${C_OLD}', 'Catering & Bar Service', 'catering-bar-service', '${G_FOOD}', false);

  CREATE TABLE listings (
    id           uuid PRIMARY KEY,
    name         text NOT NULL,
    status       text NOT NULL,
    entity_type  text NOT NULL DEFAULT 'business',
    category_id  uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    view_count   integer NOT NULL DEFAULT 0,
    search_vector text,
    deleted_at   timestamptz,
    updated_at   timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE attribute_groups (id uuid PRIMARY KEY, slug text NOT NULL UNIQUE);
  CREATE TABLE attribute_values (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id uuid NOT NULL REFERENCES attribute_groups(id),
    slug text NOT NULL
  );
  CREATE TABLE listing_attributes (
    listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    value_id   uuid NOT NULL REFERENCES attribute_values(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (listing_id, value_id)
  );
  INSERT INTO attribute_groups VALUES ('${CUISINE}', 'cuisine');
  INSERT INTO attribute_values (group_id, slug) VALUES
    ('${CUISINE}', 'caribbean'), ('${CUISINE}', 'seafood'), ('${CUISINE}', 'american');

  CREATE TABLE admin_audit_log (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    action        text NOT NULL,
    target_table  text NOT NULL,
    target_id     uuid,
    before_state  jsonb,
    after_state   jsonb,
    created_at    timestamptz NOT NULL DEFAULT now()
  );
  CREATE FUNCTION audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN RAISE EXCEPTION 'admin_audit_log records are immutable.'; END $$;
  CREATE TRIGGER audit_log_immutable BEFORE UPDATE OR DELETE ON admin_audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_immutable();

  -- An old row, published on a group before the trigger existed.
  INSERT INTO listings (id, name, status, category_id) VALUES ('${L_LEGACY}', 'Old Place', 'published', '${G_FOOD}');
`

const ins = (id: string, status: string, cat: string, type = 'business'): string =>
  `INSERT INTO listings (id, name, status, entity_type, category_id) VALUES ('${id}', 'Test ${id.slice(-3)}', '${status}', '${type}', '${cat}');`

const uid = (n: number): string => `20000000-0000-0000-0000-${String(n).padStart(12, '0')}`

function sqlFile(dir: string, name: string, sql: string): string {
  const file = path.join(dir, name)
  writeFileSync(file, sql, 'utf8')
  return file
}

function catOf(url: string, id: string): string {
  const rows = query<{ slug: string }>(url, `SELECT c.slug FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.id = '${id}'`)
  return rows[0]?.slug ?? ''
}

function tagsOf(url: string, id: string): string[] {
  return query<{ slug: string }>(
    url,
    `SELECT v.slug FROM listing_attributes la JOIN attribute_values v ON v.id = la.value_id WHERE la.listing_id = '${id}' ORDER BY v.slug`
  ).map((r) => r.slug)
}

describe.skipIf(!DB_REACHABLE)('migration 20261215000000_listings_on_subcategories', () => {
  it('refuses a published or in-review listing on a group, with a plain message', async () => {
    await withScratchDb('l315_refuse', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)

      let message = ''
      try {
        exec(url, ins(uid(1), 'published', G_FOOD))
      } catch (e) {
        message = String((e as { stderr?: string }).stderr ?? e)
      }
      expect(message).toContain('is filed on the group "Food & Dining", not a subcategory')
      expect(raises(url, ins(uid(2), 'pending', G_FOOD))).toBe(true)

      // Allowed: a subcategory, a draft on a group, a job on a group.
      expect(raises(url, ins(uid(3), 'published', C_REST))).toBe(false)
      expect(raises(url, ins(uid(4), 'pending', C_WINE))).toBe(false)
      expect(raises(url, ins(uid(5), 'draft', G_FOOD))).toBe(false)
      expect(raises(url, ins(uid(6), 'published', G_FOOD, 'job'))).toBe(false)

      // A draft on a group can't be published or submitted until it has a subcategory.
      expect(raises(url, `UPDATE listings SET status = 'published' WHERE id = '${uid(5)}'`)).toBe(true)
      expect(raises(url, `UPDATE listings SET status = 'pending' WHERE id = '${uid(5)}'`)).toBe(true)
      expect(raises(url, `UPDATE listings SET category_id = '${C_REST}', status = 'published' WHERE id = '${uid(5)}'`)).toBe(false)

      // A published listing can't be moved onto a group.
      expect(raises(url, `UPDATE listings SET category_id = '${G_FARM}' WHERE id = '${uid(3)}'`)).toBe(true)
      expect(catOf(url, uid(3))).toBe('restaurants')
    })
  })

  it('leaves an old row on a group editable, but not re-publishable on the group', async () => {
    await withScratchDb('l315_legacy', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)

      expect(raises(url, `UPDATE listings SET view_count = view_count + 1 WHERE id = '${L_LEGACY}'`)).toBe(false)
      expect(raises(url, `UPDATE listings SET search_vector = NULL WHERE id = '${L_LEGACY}'`)).toBe(false)
      expect(raises(url, `UPDATE listings SET name = 'Old Place Renamed', updated_at = now() WHERE id = '${L_LEGACY}'`)).toBe(false)
      // An edit form that re-sends status and category_id unchanged.
      expect(
        raises(url, `UPDATE listings SET name = 'Old Place', status = 'published', category_id = '${G_FOOD}' WHERE id = '${L_LEGACY}'`)
      ).toBe(false)

      // Moving it to another group is refused; unpublishing is fine; publishing again on the group is not.
      expect(raises(url, `UPDATE listings SET category_id = '${G_FARM}' WHERE id = '${L_LEGACY}'`)).toBe(true)
      expect(raises(url, `UPDATE listings SET status = 'unpublished' WHERE id = '${L_LEGACY}'`)).toBe(false)
      expect(raises(url, `UPDATE listings SET status = 'published' WHERE id = '${L_LEGACY}'`)).toBe(true)
    })
  })

  it('is safe to run twice', async () => {
    await withScratchDb('l315_twice', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      const triggers = query<{ n: number }>(
        url,
        `SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = 'listings_on_subcategory_guard' AND NOT tgisinternal`
      )
      expect(triggers[0]?.n).toBe(1)
      expect(raises(url, ins(uid(1), 'published', G_FOOD))).toBe(true)
    })
  })
})

describe.skipIf(!DB_REACHABLE)('ticket 315 re-file SQL (emitApplySql / emitRollbackSql)', () => {
  const plan: Pick<RefilePlan, 'moves' | 'cuisines'> = {
    moves: [
      { listingId: L_LEGACY, name: "Old Place's Kitchen", fromSlugs: ['food-dining'], toSlug: 'restaurants' },
      { listingId: L_WINERY, name: 'Boyd Cru Wines', fromSlugs: ['farms-farm-stands'], toSlug: 'wine-beer-spirits' },
    ],
    cuisines: [
      { listingId: L_LEGACY, name: "Old Place's Kitchen", valueSlug: 'caribbean' },
      { listingId: L_LEGACY, name: "Old Place's Kitchen", valueSlug: 'seafood' },
      { listingId: L_CAFE, name: 'Cafe', valueSlug: 'american' },
    ],
  }
  const runId = refileRunId(plan)
  const extra = `
    INSERT INTO listings (id, name, status, category_id) VALUES
      ('${L_WINERY}', 'Boyd Cru Wines', 'published', '${C_FARM}'),
      ('${L_CAFE}', 'Cafe', 'published', '${C_REST}');
    -- Already tagged American before the run: the run must not claim it.
    INSERT INTO listing_attributes (listing_id, value_id)
      SELECT '${L_CAFE}', id FROM attribute_values WHERE slug = 'american';
  `

  it('moves and tags once, refuses a second run, and rolls back only what it did', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'refile315-'))
    const applySql = sqlFile(dir, 'apply.sql', emitApplySql(plan, runId, 'test sheets'))
    const rollbackSql = sqlFile(dir, 'rollback.sql', emitRollbackSql(runId))

    await withScratchDb('l315_refile', (url) => {
      exec(url, FIXTURE + extra)

      applyFile(url, applySql)
      expect(catOf(url, L_LEGACY)).toBe('restaurants')
      expect(catOf(url, L_WINERY)).toBe('wine-beer-spirits')
      expect(tagsOf(url, L_LEGACY)).toEqual(['caribbean', 'seafood'])
      expect(tagsOf(url, L_CAFE)).toEqual(['american'])
      const logged = query<{ after_state: { run_id: string; moves: unknown[]; cuisines: unknown[] } }>(
        url,
        `SELECT after_state FROM admin_audit_log WHERE action = 'ops_refile_apply'`
      )
      expect(logged).toHaveLength(1)
      expect(logged[0]?.after_state.run_id).toBe(runId)
      expect(logged[0]?.after_state.moves).toHaveLength(2)
      expect(logged[0]?.after_state.cuisines).toHaveLength(2)

      // Second run: refused, nothing changes.
      expect(() => applyFile(url, applySql)).toThrow()
      expect(query(url, `SELECT 1 FROM admin_audit_log WHERE action = 'ops_refile_apply'`)).toHaveLength(1)

      // An owner moves the winery on afterwards; the rollback leaves it there.
      exec(url, `UPDATE listings SET category_id = '${C_FARM}' WHERE id = '${L_WINERY}'`)

      applyFile(url, rollbackSql)
      expect(catOf(url, L_LEGACY)).toBe('food-dining')
      expect(catOf(url, L_WINERY)).toBe('farms-farm-stands')
      expect(tagsOf(url, L_LEGACY)).toEqual([])
      expect(tagsOf(url, L_CAFE)).toEqual(['american'])
      const undone = query<{ after_state: Record<string, number> }>(
        url,
        `SELECT after_state FROM admin_audit_log WHERE action = 'ops_refile_rollback'`
      )
      expect(undone[0]?.after_state.listings_restored).toBe(1)
      expect(undone[0]?.after_state.listings_left_alone).toBe(1)
      expect(undone[0]?.after_state.cuisine_tags_removed).toBe(2)

      // Rollback twice: refused.
      expect(() => applyFile(url, rollbackSql)).toThrow()
    })
  })

  it('stops on drift, a missing target or a missing value, with nothing written', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'refile315-'))
    const applySql = sqlFile(dir, 'apply.sql', emitApplySql(plan, runId, 'test sheets'))
    const badTarget = { ...plan, moves: [{ listingId: L_WINERY, name: 'W', fromSlugs: ['farms-farm-stands'], toSlug: 'catering-bar-service' }] }
    const badTargetSql = sqlFile(dir, 'bad-target.sql', emitApplySql(badTarget, refileRunId(badTarget), 't'))
    const badValue = { moves: [], cuisines: [{ listingId: L_CAFE, name: 'C', valueSlug: 'pizza' }] }
    const badValueSql = sqlFile(dir, 'bad-value.sql', emitApplySql(badValue, refileRunId(badValue), 't'))

    await withScratchDb('l315_drift', (url) => {
      exec(url, FIXTURE + extra)
      exec(url, `UPDATE listings SET category_id = '${C_WINE}' WHERE id = '${L_WINERY}'`)

      for (const file of [applySql, badTargetSql, badValueSql]) expect(() => applyFile(url, file)).toThrow()
      expect(catOf(url, L_LEGACY)).toBe('food-dining')
      expect(tagsOf(url, L_LEGACY)).toEqual([])
      expect(query(url, `SELECT 1 FROM admin_audit_log`)).toHaveLength(0)
    })
  })

  it('cannot roll a published listing back onto a group once the 315 migration is on', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'refile315-'))
    const applySql = sqlFile(dir, 'apply.sql', emitApplySql(plan, runId, 'test sheets'))
    const rollbackSql = sqlFile(dir, 'rollback.sql', emitRollbackSql(runId))

    await withScratchDb('l315_order', (url) => {
      exec(url, FIXTURE + extra)
      applyFile(url, applySql)
      applyFile(url, MIGRATION)
      expect(() => applyFile(url, rollbackSql)).toThrow()
      expect(catOf(url, L_LEGACY)).toBe('restaurants')
      expect(tagsOf(url, L_LEGACY)).toEqual(['caribbean', 'seafood'])
    })
  })
})
