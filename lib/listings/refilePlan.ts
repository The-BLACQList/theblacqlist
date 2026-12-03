/**
 * Re-filing sheets, plan and SQL (ticket 315). Pure, no database.
 *
 * scripts/ops/suggest-subcategories.ts --audit / --cuisine writes the sheets
 * with auditSheet and cuisineSheet. The founder marks DECISION. Then
 * scripts/ops/apply-subcategories.ts reads them back with planRefile and
 * either prints the plan (dry run), writes it as SQL (--emit-sql) or runs
 * that same SQL (--apply --yes).
 *
 * The SQL is keyed by slug, not id, so one decided sheet works on staging and
 * on production. It is one transaction that:
 *
 *   1. refuses to run when admin_audit_log already holds this run's id
 *      (ops_refile_apply), so a second run changes nothing;
 *   2. checks every target is an active subcategory, every cuisine value
 *      exists, and every listing is still where the sheet found it (drift
 *      stops the whole run, nothing is half-done);
 *   3. moves the listings, adds the cuisine rows (ON CONFLICT DO NOTHING), and
 *      records exactly what it changed in admin_audit_log.
 *
 * The rollback SQL reads that audit row and undoes only what it records: a
 * listing an owner moved since is left alone, and only cuisine rows this run
 * inserted are deleted. It refuses to run twice too.
 */

import { createHash } from 'node:crypto'
import { CUISINE_SLUGS, CUISINE_VALUES, type AuditResult, type CategoryTree, type CuisineSuggestion, type RefileExportRow } from '@/lib/listings/refileAudit'

// ─── CSV ──────────────────────────────────────────────────────────────────────

/** RFC 4180: quote every field, double any embedded quote. Business names contain commas. */
export function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

export function csvLine(cells: readonly string[]): string {
  return cells.map(csvCell).join(',')
}

/** RFC 4180 parser: quoted fields with commas, quotes and newlines. Rows come back keyed by header. */
export function parseCsv(text: string): { header: string[]; rows: Record<string, string>[] } {
  const records: string[][] = []
  let field = ''
  let record: string[] = []
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += c
    } else if (c === '"') inQuotes = true
    else if (c === ',') {
      record.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      record.push(field)
      field = ''
      if (record.length > 1 || record[0] !== '') records.push(record)
      record = []
    } else field += c
  }
  if (field !== '' || record.length > 0) {
    record.push(field)
    records.push(record)
  }
  const header = (records.shift() ?? []).map((h) => h.trim())
  const rows = records.map((r) => {
    const obj: Record<string, string> = {}
    header.forEach((h, i) => {
      obj[h] = (r[i] ?? '').trim()
    })
    return obj
  })
  return { header, rows }
}

// ─── Sheets ───────────────────────────────────────────────────────────────────

export const AUDIT_HEADER = [
  'listing_id', 'name', 'entity_type', 'status', 'exported_slug', 'current_category', 'current_slug',
  'current_group_slug', 'suggested_subcategory', 'suggested_slug', 'suggested_group_slug', 'move_kind',
  'matched_words', 'confidence', 'note', 'DECISION',
] as const

export const CUISINE_HEADER = [
  'listing_id', 'name', 'current_category', 'current_cuisines', 'suggested_cuisine', 'matched_words',
  'confidence', 'note', 'DECISION',
] as const

export type SheetKind = 'audit' | 'cuisine' | 'legacy'

/** Which sheet a header belongs to. `legacy` is ticket 170's id-based sheet. */
export function detectSheetKind(header: readonly string[]): SheetKind | null {
  if (header.includes('move_kind') && header.includes('suggested_slug')) return 'audit'
  if (header.includes('suggested_cuisine')) return 'cuisine'
  if (header.includes('suggested_category_id')) return 'legacy'
  return null
}

const CONFIDENCE_ORDER = { low: 0, high: 1 } as const

/**
 * The audit sheet: low rows first (they need reading), then high rows with
 * APPLY already filled in. A row with no suggestion is low and blank.
 */
export function auditSheet(results: readonly AuditResult[]): string[] {
  const sorted = [...results].sort(
    (a, b) =>
      CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence] ||
      a.currentGroupSlug.localeCompare(b.currentGroupSlug) ||
      a.listing.name.localeCompare(b.listing.name) ||
      a.listing.id.localeCompare(b.listing.id)
  )
  const lines = sorted.map((r) =>
    csvLine([
      r.listing.id,
      r.listing.name,
      r.listing.entity_type,
      r.listing.status,
      r.listing.category_slug,
      r.currentName,
      r.currentSlug,
      r.currentGroupSlug,
      r.suggested?.name ?? '',
      r.suggested?.slug ?? '',
      r.suggested?.parentSlug ?? '',
      r.kind,
      r.matched.join('; '),
      r.confidence,
      r.note,
      r.confidence === 'high' && r.suggested ? 'APPLY' : '',
    ])
  )
  return [AUDIT_HEADER.join(','), ...lines]
}

export interface CuisineSheetInput {
  listing: RefileExportRow
  categoryName: string
  suggestions: readonly CuisineSuggestion[]
}

/**
 * The cuisine sheet: one row per listing and suggested value. Low rows first,
 * then high rows (APPLY filled in), then one blank row for each Food & Dining
 * listing nothing was suggested for, where a value slug can be typed in
 * (several as "caribbean;seafood").
 */
export function cuisineSheet(inputs: readonly CuisineSheetInput[]): string[] {
  type Line = { order: number; name: string; id: string; slug: string; cells: string[] }
  const out: Line[] = []
  for (const { listing, categoryName, suggestions } of inputs) {
    const base = [listing.id, listing.name, categoryName, listing.cuisine_slugs.join('; ')]
    if (suggestions.length === 0) {
      const note = listing.cuisine_slugs.length > 0 ? 'already tagged; add more by hand if any fit' : 'no cuisine words: type value slugs by hand, or leave blank'
      out.push({ order: 2, name: listing.name, id: listing.id, slug: '', cells: [...base, '', '', '', note, ''] })
      continue
    }
    for (const s of suggestions) {
      out.push({
        order: CONFIDENCE_ORDER[s.confidence],
        name: listing.name,
        id: listing.id,
        slug: s.slug,
        cells: [...base, s.slug, s.matched.join('; '), s.confidence, '', s.confidence === 'high' ? 'APPLY' : ''],
      })
    }
  }
  out.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name) || a.id.localeCompare(b.id) || a.slug.localeCompare(b.slug))
  return [CUISINE_HEADER.join(','), ...out.map((l) => csvLine(l.cells))]
}

// ─── Plan ─────────────────────────────────────────────────────────────────────

export interface RefileMove {
  listingId: string
  name: string
  /** Where the sheet found the listing: the exported slug and, if 313 merged it, the kept slug. */
  fromSlugs: string[]
  toSlug: string
}

export interface CuisinePair {
  listingId: string
  name: string
  valueSlug: string
}

export interface RefilePlan {
  moves: RefileMove[]
  cuisines: CuisinePair[]
  skipped: number
  problems: string[]
}

export interface DecidedSheet {
  file: string
  kind: Exclude<SheetKind, 'legacy'>
  rows: readonly Record<string, string>[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Every APPLY row of the decided sheets, checked. DECISION is APPLY (MOVE is
 * read the same way), SKIP or blank; anything else is a problem. The target
 * of a move must be an active subcategory of `tree` (seed.sql, the tree after
 * ticket 313); the database checks again when the SQL runs. A listing may be
 * moved once; a cuisine pair counts once.
 */
export function planRefile(sheets: readonly DecidedSheet[], tree: CategoryTree): RefilePlan {
  const moves = new Map<string, RefileMove>()
  const pairs = new Map<string, CuisinePair>()
  const problems: string[] = []
  let skipped = 0

  for (const sheet of sheets) {
    sheet.rows.forEach((row, i) => {
      const where = `${sheet.file} line ${i + 2}`
      const decision = (row.DECISION ?? '').trim().toUpperCase()
      if (decision !== 'APPLY' && decision !== 'MOVE') {
        skipped += 1
        if (decision !== '' && decision !== 'SKIP') problems.push(`${where}: DECISION "${row.DECISION}" is not APPLY or SKIP`)
        return
      }
      const id = (row.listing_id ?? '').trim()
      if (!UUID.test(id)) {
        problems.push(`${where}: listing_id "${id}" is not a listing id`)
        return
      }
      const name = row.name ?? ''

      if (sheet.kind === 'audit') {
        const to = (row.suggested_slug ?? '').trim()
        const fromSlugs = [...new Set([row.exported_slug, row.current_slug].map((s) => (s ?? '').trim()).filter(Boolean))]
        if (!to) {
          problems.push(`${where} (${name}): marked APPLY but suggested_slug is blank, type a subcategory slug`)
          return
        }
        const target = tree.get(to)
        if (!target) {
          problems.push(`${where} (${name}): "${to}" is not a category in seed.sql`)
          return
        }
        if (target.parentSlug === null) {
          problems.push(`${where} (${name}): "${to}" is a group, pick one of its subcategories`)
          return
        }
        if (!target.active) {
          problems.push(`${where} (${name}): "${to}" is retired, pick the category it merged into`)
          return
        }
        if (fromSlugs.length === 0 || fromSlugs.some((s) => !SLUG.test(s))) {
          problems.push(`${where} (${name}): exported_slug/current_slug are blank or not slugs`)
          return
        }
        if (fromSlugs.includes(to)) {
          problems.push(`${where} (${name}): already on "${to}"`)
          return
        }
        const prior = moves.get(id)
        if (prior && prior.toSlug !== to) {
          problems.push(`${where} (${name}): marked for both "${prior.toSlug}" and "${to}"`)
          return
        }
        moves.set(id, { listingId: id, name, fromSlugs, toSlug: to })
        return
      }

      const slugs = (row.suggested_cuisine ?? '').split(/[;,\s]+/).map((s) => s.trim()).filter(Boolean)
      if (slugs.length === 0) {
        problems.push(`${where} (${name}): marked APPLY but suggested_cuisine is blank`)
        return
      }
      for (const slug of slugs) {
        if (!CUISINE_SLUGS.has(slug)) {
          problems.push(`${where} (${name}): "${slug}" is not a Cuisine value (${CUISINE_VALUES.map((v) => v.slug).join(', ')})`)
          continue
        }
        pairs.set(`${id}|${slug}`, { listingId: id, name, valueSlug: slug })
      }
    })
  }

  const byId = (a: { listingId: string }, b: { listingId: string }) => a.listingId.localeCompare(b.listingId)
  return {
    moves: [...moves.values()].sort(byId),
    cuisines: [...pairs.values()].sort((a, b) => byId(a, b) || a.valueSlug.localeCompare(b.valueSlug)),
    skipped,
    problems,
  }
}

/** A run id that is the same for the same decisions, whoever runs it: `315-` and 12 hex of the plan's hash. */
export function refileRunId(plan: Pick<RefilePlan, 'moves' | 'cuisines'>): string {
  const canonical = JSON.stringify({
    moves: plan.moves.map((m) => [m.listingId, [...m.fromSlugs].sort(), m.toSlug]),
    cuisines: plan.cuisines.map((c) => [c.listingId, c.valueSlug]),
  })
  return `315-${createHash('sha256').update(canonical).digest('hex').slice(0, 12)}`
}

// ─── SQL ──────────────────────────────────────────────────────────────────────

function lit(s: string): string {
  return `'${s.replace(/'/g, "''")}'`
}

function uuid(s: string): string {
  if (!UUID.test(s)) throw new Error(`not a uuid: ${s}`)
  return `'${s.toLowerCase()}'::uuid`
}

function slugArray(slugs: readonly string[]): string {
  for (const s of slugs) if (!SLUG.test(s)) throw new Error(`not a slug: ${s}`)
  return `ARRAY[${slugs.map(lit).join(', ')}]::text[]`
}

/** Comment-safe: a name can't end the comment or start a new line. */
function comment(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').replace(/\*\//g, '* /').slice(0, 80)
}

/**
 * The apply SQL for a plan: one transaction, refuses to run twice, stops on
 * drift. `source` names the sheets in the header. Touches nothing until run.
 */
export function emitApplySql(plan: Pick<RefilePlan, 'moves' | 'cuisines'>, runId: string, source: string): string {
  const moves = plan.moves.map(
    (m) => `  (${uuid(m.listingId)}, ${slugArray(m.fromSlugs)}, ${lit(m.toSlug)}) /* ${comment(m.name)} */`
  )
  const pairs = plan.cuisines.map((c) => `  (${uuid(c.listingId)}, ${lit(c.valueSlug)}) /* ${comment(c.name)} */`)
  const run = lit(runId)

  return `-- Ticket 315: re-file listings onto subcategories and add Cuisine tags.
-- Run id: ${runId}
-- From: ${comment(source)}
-- Moves: ${plan.moves.length}. Cuisine tags: ${plan.cuisines.length}.
--
-- One transaction. It refuses to run twice (admin_audit_log action
-- ops_refile_apply with this run id), stops before any write when a target is
-- not an active subcategory, a cuisine value is missing, or a listing is no
-- longer where the sheet found it, and records exactly what it changed.
-- Undo with the matching -rollback.sql file, before the 315 migration runs.
-- Needs the founder's OK per database (GATE-DATA on production).

BEGIN;

DO $refile$
BEGIN
  IF EXISTS (
    SELECT 1 FROM admin_audit_log
    WHERE action = 'ops_refile_apply' AND after_state->>'run_id' = ${run}
  ) THEN
    RAISE EXCEPTION 'Refile run % has already been applied on this database. Nothing was changed.', ${run};
  END IF;
END
$refile$;

CREATE TEMP TABLE refile_moves (
  listing_id uuid PRIMARY KEY,
  from_slugs text[] NOT NULL,
  to_slug    text NOT NULL
) ON COMMIT DROP;
${moves.length > 0 ? `INSERT INTO refile_moves (listing_id, from_slugs, to_slug) VALUES\n${moves.join(',\n')};\n` : ''}
CREATE TEMP TABLE refile_cuisines (
  listing_id uuid NOT NULL,
  value_slug text NOT NULL,
  PRIMARY KEY (listing_id, value_slug)
) ON COMMIT DROP;
${pairs.length > 0 ? `INSERT INTO refile_cuisines (listing_id, value_slug) VALUES\n${pairs.join(',\n')};\n` : ''}
DO $refile$
DECLARE
  bad text;
BEGIN
  SELECT string_agg(DISTINCT m.to_slug, ', ') INTO bad
  FROM refile_moves m
  LEFT JOIN categories c ON c.slug = m.to_slug AND c.parent_id IS NOT NULL AND c.is_active
  WHERE c.id IS NULL;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Not an active subcategory on this database: %. Run the 313 migration first. Nothing was changed.', bad;
  END IF;

  SELECT string_agg(m.listing_id::text, ', ') INTO bad
  FROM refile_moves m
  LEFT JOIN listings l ON l.id = m.listing_id AND l.deleted_at IS NULL
  LEFT JOIN categories c ON c.id = l.category_id
  WHERE l.id IS NULL OR NOT (c.slug = ANY (m.from_slugs));
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Listings missing or moved since the export: %. Export again and redo the sheet. Nothing was changed.', bad;
  END IF;

  SELECT string_agg(DISTINCT rc.value_slug, ', ') INTO bad
  FROM refile_cuisines rc
  LEFT JOIN attribute_groups g ON g.slug = 'cuisine'
  LEFT JOIN attribute_values v ON v.group_id = g.id AND v.slug = rc.value_slug
  WHERE v.id IS NULL;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Cuisine values missing on this database: %. Run the 313 migration first. Nothing was changed.', bad;
  END IF;

  SELECT string_agg(DISTINCT rc.listing_id::text, ', ') INTO bad
  FROM refile_cuisines rc
  LEFT JOIN listings l ON l.id = rc.listing_id AND l.deleted_at IS NULL
  WHERE l.id IS NULL;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Listings missing since the export: %. Nothing was changed.', bad;
  END IF;
END
$refile$;

CREATE TEMP TABLE refile_done ON COMMIT DROP AS
SELECT m.listing_id, cur.slug AS from_slug, m.to_slug
FROM refile_moves m
JOIN listings l ON l.id = m.listing_id
JOIN categories cur ON cur.id = l.category_id;

UPDATE listings l
SET category_id = c.id, updated_at = now()
FROM refile_done d
JOIN categories c ON c.slug = d.to_slug AND c.parent_id IS NOT NULL
WHERE l.id = d.listing_id;

CREATE TEMP TABLE refile_tagged (listing_id uuid, value_id uuid, value_slug text) ON COMMIT DROP;

WITH ins AS (
  INSERT INTO listing_attributes (listing_id, value_id)
  SELECT rc.listing_id, v.id
  FROM refile_cuisines rc
  JOIN attribute_groups g ON g.slug = 'cuisine'
  JOIN attribute_values v ON v.group_id = g.id AND v.slug = rc.value_slug
  ON CONFLICT (listing_id, value_id) DO NOTHING
  RETURNING listing_id, value_id
)
INSERT INTO refile_tagged (listing_id, value_id, value_slug)
SELECT ins.listing_id, ins.value_id, v.slug FROM ins JOIN attribute_values v ON v.id = ins.value_id;

INSERT INTO admin_audit_log (admin_user_id, action, target_table, target_id, before_state, after_state)
SELECT NULL, 'ops_refile_apply', 'listings', NULL, NULL, jsonb_build_object(
  'run_id', ${run},
  'ticket', '315',
  'moves', coalesce((SELECT jsonb_agg(jsonb_build_object('listing_id', listing_id, 'from_slug', from_slug, 'to_slug', to_slug) ORDER BY listing_id) FROM refile_done), '[]'::jsonb),
  'cuisines', coalesce((SELECT jsonb_agg(jsonb_build_object('listing_id', listing_id, 'value_id', value_id, 'value_slug', value_slug) ORDER BY listing_id, value_slug) FROM refile_tagged), '[]'::jsonb)
);

SELECT
  (SELECT count(*) FROM refile_done) AS listings_moved,
  (SELECT count(*) FROM refile_tagged) AS cuisine_tags_added,
  (SELECT count(*) FROM refile_cuisines) - (SELECT count(*) FROM refile_tagged) AS cuisine_tags_already_there;

COMMIT;
`
}

/**
 * The rollback SQL for a run: moves each listing back to the category it was
 * on, if it is still where the run put it, and deletes only the cuisine rows
 * the run inserted. Refuses when the run is not logged, or was rolled back.
 * Run it before the 315 migration: once that is on, a published listing can't
 * go back to a group, and the migration's trigger stops the rollback.
 */
export function emitRollbackSql(runId: string): string {
  const run = lit(runId)
  return `-- Ticket 315: undo refile run ${runId}.
-- Reads what the run recorded in admin_audit_log and undoes only that. A
-- listing moved again since is left alone. Refuses to run twice. Run it
-- before the 315 migration (that migration refuses published listings on a
-- group, which is where some of these go back to).

BEGIN;

DO $refile$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM admin_audit_log WHERE action = 'ops_refile_apply' AND after_state->>'run_id' = ${run}
  ) THEN
    RAISE EXCEPTION 'Refile run % was never applied on this database. Nothing was changed.', ${run};
  END IF;
  IF EXISTS (
    SELECT 1 FROM admin_audit_log WHERE action = 'ops_refile_rollback' AND after_state->>'run_id' = ${run}
  ) THEN
    RAISE EXCEPTION 'Refile run % has already been rolled back. Nothing was changed.', ${run};
  END IF;
END
$refile$;

CREATE TEMP TABLE refile_undo ON COMMIT DROP AS
SELECT (e->>'listing_id')::uuid AS listing_id, e->>'from_slug' AS from_slug, e->>'to_slug' AS to_slug
FROM admin_audit_log a, jsonb_array_elements(a.after_state->'moves') e
WHERE a.action = 'ops_refile_apply' AND a.after_state->>'run_id' = ${run};

CREATE TEMP TABLE refile_untag ON COMMIT DROP AS
SELECT (e->>'listing_id')::uuid AS listing_id, (e->>'value_id')::uuid AS value_id
FROM admin_audit_log a, jsonb_array_elements(a.after_state->'cuisines') e
WHERE a.action = 'ops_refile_apply' AND a.after_state->>'run_id' = ${run};

CREATE TEMP TABLE refile_restored ON COMMIT DROP AS
WITH upd AS (
  UPDATE listings l
  SET category_id = back.id, updated_at = now()
  FROM refile_undo u
  JOIN categories back ON back.slug = u.from_slug
  JOIN categories now_on ON now_on.slug = u.to_slug
  WHERE l.id = u.listing_id AND l.category_id = now_on.id
  RETURNING l.id
)
SELECT id FROM upd;

CREATE TEMP TABLE refile_untagged ON COMMIT DROP AS
WITH del AS (
  DELETE FROM listing_attributes la
  USING refile_untag t
  WHERE la.listing_id = t.listing_id AND la.value_id = t.value_id
  RETURNING la.listing_id
)
SELECT listing_id FROM del;

INSERT INTO admin_audit_log (admin_user_id, action, target_table, target_id, before_state, after_state)
SELECT NULL, 'ops_refile_rollback', 'listings', NULL, NULL, jsonb_build_object(
  'run_id', ${run},
  'ticket', '315',
  'listings_restored', (SELECT count(*) FROM refile_restored),
  'listings_left_alone', (SELECT count(*) FROM refile_undo) - (SELECT count(*) FROM refile_restored),
  'cuisine_tags_removed', (SELECT count(*) FROM refile_untagged)
);

SELECT
  (SELECT count(*) FROM refile_restored) AS listings_restored,
  (SELECT count(*) FROM refile_undo) - (SELECT count(*) FROM refile_restored) AS listings_left_alone,
  (SELECT count(*) FROM refile_untagged) AS cuisine_tags_removed;

COMMIT;
`
}
