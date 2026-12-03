/**
 * Subcategory backfill (ticket 170). Applies the decided suggestion CSV.
 *
 * Reads the sheet scripts/ops/suggest-subcategories.ts produced, after the
 * founder has filled in the DECISION column. Only rows marked `APPLY` or
 * `MOVE` are touched. Everything else is counted and skipped.
 *
 *   APPLY  to a child of the listing's current group (the normal backfill).
 *   MOVE   to a child of another group, for a listing filed in the wrong group.
 *
 * The rules live in lib/listings/subcategoryApplyPlan.ts.
 *
 * What stands between this script and a bad write:
 *
 *   1. The default is a dry run. `--apply` alone is refused; it needs `--yes`.
 *   2. Every APPLY row must move a listing from a group to one of that group's
 *      own children, and every MOVE row to a child of any group, checked
 *      against the categories table on the target. A blank, unknown or
 *      top-level suggested_category_id stops the run before any write.
 *   3. The rollback CSV is written to disk before the first UPDATE, so a run
 *      that dies halfway is still covered. Its name carries the time, so a
 *      second run on the same day never overwrites the first run's rollback.
 *   4. Every UPDATE is guarded against drift. A listing whose category_id moved
 *      since the sheet was made is left alone and reported.
 *
 * The search_vector trigger runs on any listings UPDATE, so search picks up the
 * new category name with no extra step.
 *
 * Usage:
 *   DATABASE_URL=postgres://... npx tsx scripts/ops/apply-subcategories.ts <csv>
 *   DATABASE_URL=postgres://... npx tsx scripts/ops/apply-subcategories.ts <csv> --apply --yes
 *   DATABASE_URL=postgres://... npx tsx scripts/ops/apply-subcategories.ts --rollback <csv> [--apply --yes]
 *
 * With no CSV path, the newest suggestion file in docs/blacqlist/ops/data/ is
 * used. Even a dry run reads the categories table on the target, so a dry run
 * against production still needs the founder's word. `--apply` against
 * production is GATE-DATA.
 *
 * ── Ticket 315: the audit and cuisine sheets ─────────────────────────────────
 *
 * The sheets from suggest-subcategories.ts --audit / --cuisine are keyed by
 * slug, take moves across groups and Cuisine tags (listing_attributes rows in
 * the cuisine group), and may be passed together:
 *
 *   npx tsx scripts/ops/apply-subcategories.ts <audit.csv> <cuisine.csv>
 *       Dry run, offline: checks the sheets against supabase/seed.sql and
 *       prints the plan. No database.
 *   npx tsx scripts/ops/apply-subcategories.ts <audit.csv> <cuisine.csv> --emit-sql=refile.sql
 *       Writes refile.sql (one transaction, every APPLY row) and
 *       refile-rollback.sql. Touches no database. This is the path for the
 *       Supabase SQL editor or `supabase db query -f`, one database at a time,
 *       each with the founder's OK.
 *   DATABASE_URL=... npx tsx scripts/ops/apply-subcategories.ts <csvs> --apply --yes
 *       Runs that same SQL over the connection (the rollback SQL is written to
 *       docs/blacqlist/ops/data first).
 *   DATABASE_URL=... npx tsx scripts/ops/apply-subcategories.ts --rollback-run=<run id> --apply --yes
 *       Runs the rollback SQL for a run id; without --apply it prints it.
 *
 * The SQL refuses to run twice (the run id, a hash of the decisions, is
 * logged in admin_audit_log), stops on drift before any write, and the
 * rollback undoes only what the run logged. Rules: lib/listings/refilePlan.ts.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, isAbsolute, join } from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'pg'
import { describeConnectionTarget } from '../../lib/listings/locationTypeAudit'
import { planSubcategoryRows, type PlanCategory } from '../../lib/listings/subcategoryApplyPlan'
import { parseSeedCategories } from '../../lib/listings/refileAudit'
import {
  detectSheetKind,
  emitApplySql,
  emitRollbackSql,
  parseCsv as parseSheet,
  planRefile,
  refileRunId,
  type DecidedSheet,
} from '../../lib/listings/refilePlan'

const __dirname = dirname(fileURLToPath(import.meta.url))
const dataDir = join(__dirname, '..', '..', 'docs', 'blacqlist', 'ops', 'data')

const argv = process.argv.slice(2)
const APPLY = argv.includes('--apply')
const YES = argv.includes('--yes')
const ROLLBACK_FLAG = argv.indexOf('--rollback')
const ROLLBACK_FILE = ROLLBACK_FLAG >= 0 ? argv[ROLLBACK_FLAG + 1] : undefined

function flag(name: string): string | undefined {
  const prefix = `--${name}=`
  return argv.find((a) => a.startsWith(prefix))?.slice(prefix.length)
}

/** The CSV paths on the command line: every bare argument except the file after --rollback. */
const CSV_ARGS = argv.filter((a, i) => !a.startsWith('--') && !(ROLLBACK_FLAG >= 0 && i === ROLLBACK_FLAG + 1))

// ── RFC-4180 CSV parser (handles quoted fields with commas + embedded newlines) ──
// Same parser as scripts/apply-location-type.ts, kept local so neither script
// can break the other by editing it.
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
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
        } else {
          inQuotes = false
        }
      } else {
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      record.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      record.push(field)
      field = ''
      if (record.length > 1 || record[0] !== '') rows.push(record)
      record = []
    } else {
      field += c
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field)
    rows.push(record)
  }
  const header = rows.shift() ?? []
  return rows.map((r) => {
    const obj: Record<string, string> = {}
    header.forEach((h, idx) => {
      obj[h.trim()] = (r[idx] ?? '').trim()
    })
    return obj
  })
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

function resolvePath(p: string): string {
  return isAbsolute(p) ? p : join(process.cwd(), p)
}

/** The newest `subcategory-suggest-*.csv` in the ops data directory. */
function latestSheet(): string {
  let files: string[]
  try {
    files = readdirSync(dataDir)
  } catch {
    throw new Error(`No CSV given and ${dataDir} does not exist. Run scripts/ops/suggest-subcategories.ts first.`)
  }
  const sheets = files.filter((f) => /^subcategory-suggest-.*\.csv$/.test(f)).sort()
  const newest = sheets[sheets.length - 1]
  if (!newest) throw new Error('No CSV given and none found. Run scripts/ops/suggest-subcategories.ts first.')
  return join(dataDir, newest)
}

/**
 * Name the target before touching it. A live run against a remote project
 * also requires --yes, and refuses outright when the ref can't be read: --yes
 * means "yes, that ref is the one I meant", and there is no ref to mean.
 */
function assertTargetConfirmed(url: string, live: boolean): void {
  const { kind, projectRef } = describeConnectionTarget(url)
  const isLocal = kind === 'local'
  const where = isLocal ? 'LOCAL' : kind === 'remote' ? 'REMOTE' : 'UNRECOGNISED'

  console.log(`Target: ${where}, project ref ${projectRef ? `"${projectRef}"` : '[could not read]'}`)
  if (!live) {
    console.log('Mode:   DRY RUN, nothing will be written.\n')
    return
  }
  console.log('Mode:   LIVE, this run updates category_id on the project above.\n')
  if (isLocal) return

  if (!projectRef) {
    console.error(
      'Refusing to write: the project ref could not be read from DATABASE_URL.\n' +
        'Expected a Supabase connection string: db.<ref>.supabase.co, or a pooler host\n' +
        'with the ref in the username as postgres.<ref>. Fix the URL and re-run.'
    )
    process.exit(1)
  }
  if (YES) return

  console.error(
    `Refusing to write to remote project "${projectRef}" without confirmation.\n` +
      `Check the ref above against the project you intend to write to, then re-run with --yes.\n` +
      `Writing category_id on a remote project is a GATE-DATA action; confirm the gate before passing it.`
  )
  process.exit(1)
}

async function loadCategories(db: Client): Promise<Map<string, PlanCategory>> {
  const { rows } = await db.query<PlanCategory>(`SELECT id, name, parent_id FROM categories`)
  return new Map(rows.map((r) => [r.id, r]))
}

async function runRollback(url: string, file: string) {
  const path = resolvePath(file)
  const rows = parseCsv(readFileSync(path, 'utf8'))
  const live = APPLY

  assertTargetConfirmed(url, live)
  console.log(`Rollback source: ${path}`)
  console.log(`Rows to restore: ${rows.length}\n`)

  if (!live) {
    rows.slice(0, 20).forEach((r) => console.log(`  ${r.listing_id}  ${r.applied_category_id} → ${r.previous_category_id}`))
    if (rows.length > 20) console.log(`  … and ${rows.length - 20} more`)
    console.log(`\n0 rows written. Re-run with --apply --yes to restore.`)
    return
  }

  const db = new Client({ connectionString: url })
  await db.connect()
  let restored = 0
  const drifted: string[] = []
  for (const r of rows) {
    if (!r.listing_id || !r.previous_category_id || !r.applied_category_id) {
      console.warn(`  skip a row with a blank listing_id, previous_category_id or applied_category_id`)
      continue
    }
    // Only undo what this backfill did: a listing an owner has moved since is left alone.
    const res = await db.query(
      `update listings
          set category_id = $2, updated_at = now()
        where id = $1
          and category_id = $3`,
      [r.listing_id, r.previous_category_id, r.applied_category_id]
    )
    if ((res.rowCount ?? 0) === 0) drifted.push(r.listing_id)
    else restored += res.rowCount ?? 0
  }
  await db.end()
  console.log(`\n${restored} rows restored.`)
  if (drifted.length > 0) {
    console.warn(`${drifted.length} row(s) changed since the backfill and were left alone:\n  ${drifted.join('\n  ')}`)
  }
}

// ─── Ticket 315 ───────────────────────────────────────────────────────────────

function stampNow(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, 'Z').replace(/:/g, '')
}

async function runSql(url: string, sql: string): Promise<void> {
  const db = new Client({ connectionString: url })
  await db.connect()
  try {
    // Several statements in one simple query: the file's own BEGIN/COMMIT hold them together.
    const res = (await db.query(sql)) as unknown as Array<{ rows?: Record<string, unknown>[] }> | { rows?: Record<string, unknown>[] }
    const results = Array.isArray(res) ? res : [res]
    const summary = results.map((r) => r.rows).filter((r): r is Record<string, unknown>[] => !!r && r.length > 0).pop()
    if (summary?.[0]) console.log(Object.entries(summary[0]).map(([k, v]) => `  ${k}: ${String(v)}`).join('\n'))
  } finally {
    await db.end()
  }
}

async function refileRollback(runId: string) {
  if (!/^315-[0-9a-f]{12}$/.test(runId)) throw new Error(`"${runId}" is not a refile run id (315- and 12 hex)`)
  const sql = emitRollbackSql(runId)
  const url = process.env.DATABASE_URL
  if (!APPLY || !url) {
    process.stdout.write(sql)
    console.error('\nPrinted only. Nothing was run. To run it: DATABASE_URL=... --rollback-run=<id> --apply --yes')
    return
  }
  assertTargetConfirmed(url, true)
  await runSql(url, sql)
}

async function refile(sheets: DecidedSheet[]) {
  const tree = parseSeedCategories(readFileSync(join(__dirname, '..', '..', 'supabase', 'seed.sql'), 'utf8'))
  const plan = planRefile(sheets, tree)
  const runId = refileRunId(plan)

  console.log(`Sheets: ${sheets.map((s) => `${s.file} (${s.kind})`).join(', ')}`)
  console.log(`Listings to move:   ${plan.moves.length}`)
  console.log(`Cuisine tags to add: ${plan.cuisines.length}`)
  console.log(`Rows skipped:       ${plan.skipped}`)
  console.log(`Run id:             ${runId}`)

  if (plan.problems.length > 0) {
    console.error(`\n${plan.problems.length} problem(s) in the sheets:`)
    plan.problems.forEach((p) => console.error(`  ${p}`))
    console.error('\nFix the sheets and re-run. Nothing was written.')
    process.exitCode = 1
    return
  }

  console.log('')
  plan.moves.slice(0, 20).forEach((m) => console.log(`  ${m.listingId}  ${m.fromSlugs.join('/')} → ${m.toSlug}  ${m.name}`))
  if (plan.moves.length > 20) console.log(`  … and ${plan.moves.length - 20} more moves`)
  plan.cuisines.slice(0, 10).forEach((c) => console.log(`  ${c.listingId}  + ${c.valueSlug}  ${c.name}`))
  if (plan.cuisines.length > 10) console.log(`  … and ${plan.cuisines.length - 10} more tags`)

  const source = sheets.map((s) => s.file.split('/').pop()).join(', ')
  const applySql = emitApplySql(plan, runId, source)
  const rollbackSql = emitRollbackSql(runId)

  const emit = flag('emit-sql')
  if (emit) {
    const path = resolvePath(emit)
    const rollbackPath = path.replace(/(\.sql)?$/, '-rollback.sql')
    writeFileSync(path, applySql, 'utf8')
    writeFileSync(rollbackPath, rollbackSql, 'utf8')
    console.log(`\nWrote: ${path}`)
    console.log(`Wrote: ${rollbackPath}`)
    console.log('No database was touched. Run the file on one database at a time, with the founder\'s OK.')
    return
  }

  const url = process.env.DATABASE_URL
  if (!APPLY || !url) {
    console.log(`\n0 rows written. --emit-sql=<file> writes the SQL; DATABASE_URL=... --apply --yes runs it.`)
    return
  }

  assertTargetConfirmed(url, true)
  mkdirSync(dataDir, { recursive: true })
  const rollbackFile = join(dataDir, `refile-${runId}-rollback-${stampNow()}.sql`)
  writeFileSync(rollbackFile, rollbackSql, { encoding: 'utf8', flag: 'wx' })
  console.log(`Rollback written first: ${rollbackFile}\n`)
  await runSql(url, applySql)
  console.log(`\nTo undo: --rollback-run=${runId} --apply --yes`)
}

async function main() {
  if (APPLY && !YES) {
    console.error(
      '--apply requires --yes.\n' +
        'Re-run as: --apply --yes\n' +
        'Against production this is a GATE-DATA action; confirm the gate before passing it.'
    )
    process.exit(1)
  }

  const rollbackRun = flag('rollback-run')
  if (rollbackRun) return refileRollback(rollbackRun)

  // Ticket 315's sheets: detected by their header, never mixed with ticket 170's.
  const parsed = CSV_ARGS.map((a) => {
    const file = resolvePath(a)
    const { header, rows } = parseSheet(readFileSync(file, 'utf8'))
    return { file, kind: detectSheetKind(header), rows }
  })
  const unknown = parsed.find((p) => p.kind === null)
  if (unknown) throw new Error(`${unknown.file}: not a suggestion sheet (no known header)`)
  const refileSheets: DecidedSheet[] = parsed.flatMap((p) =>
    p.kind === 'audit' || p.kind === 'cuisine' ? [{ file: p.file, kind: p.kind, rows: p.rows }] : []
  )
  if (refileSheets.length > 0) {
    if (refileSheets.length !== parsed.length) throw new Error('Pass the ticket 170 sheet on its own, not with the 315 sheets.')
    return refile(refileSheets)
  }
  if (parsed.length > 1) throw new Error('A ticket 170 sheet is applied one file at a time.')

  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required')

  if (ROLLBACK_FILE) {
    await runRollback(url, ROLLBACK_FILE)
    return
  }

  const csvArg = CSV_ARGS[0]
  const csvPath = csvArg ? resolvePath(csvArg) : latestSheet()

  assertTargetConfirmed(url, APPLY)

  const db = new Client({ connectionString: url })
  await db.connect()
  try {
    const categories = await loadCategories(db)
    const { planned, skipped, problems } = planSubcategoryRows(parseCsv(readFileSync(csvPath, 'utf8')), categories)
    const moves = planned.filter((p) => p.decision === 'MOVE').length

    console.log(`Decision sheet: ${csvPath}`)
    console.log(`Rows marked APPLY: ${planned.length - moves}`)
    console.log(`Rows marked MOVE:  ${moves}`)
    console.log(`Rows skipped:      ${skipped}`)

    if (problems.length > 0) {
      console.error(`\n${problems.length} problem(s) in the sheet:`)
      problems.forEach((p) => console.error(`  ${p}`))
      console.error('\nFix the sheet and re-run. Nothing was written.')
      process.exitCode = 1
      return
    }

    if (planned.length === 0) {
      console.log('\n0 rows written.')
      return
    }

    console.log('')
    planned
      .slice(0, 20)
      .forEach((p) => console.log(`  ${p.id}  ${p.decision === 'MOVE' ? 'MOVE ' : ''}→ ${p.toName}  ${p.name}`))
    if (planned.length > 20) console.log(`  … and ${planned.length - 20} more`)

    if (!APPLY) {
      console.log(`\n0 rows written. Re-run with --apply --yes to write these ${planned.length} rows.`)
      return
    }

    // Rollback file first, before a single UPDATE runs. It records the group
    // each listing was in at plan time, which is also what the drift guard
    // below matches on, and the child it moved to, which the rollback guards on.
    // 2026-11-08T21:04:05.123Z → 2026-11-08T210405Z
    const stamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z').replace(/:/g, '')
    const rollbackFile = join(dataDir, `subcategory-rollback-${stamp}.csv`)
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(
      rollbackFile,
      [
        'listing_id,previous_category_id,applied_category_id',
        ...planned.map((p) => `${csvCell(p.id)},${csvCell(p.from)},${csvCell(p.to)}`),
      ].join('\n') + '\n',
      { encoding: 'utf8', flag: 'wx' }
    )
    console.log(`\nRollback written first: ${rollbackFile}`)

    let written = 0
    const drifted: string[] = []
    for (const p of planned) {
      const res = await db.query(
        `update listings
            set category_id = $2, updated_at = now()
          where id = $1
            and category_id = $3`,
        [p.id, p.to, p.from]
      )
      if ((res.rowCount ?? 0) === 0) drifted.push(p.id)
      else written += res.rowCount ?? 0
    }

    console.log(`\n${written} rows written.`)
    if (drifted.length > 0) {
      console.warn(
        `${drifted.length} row(s) changed since the sheet was made and were left alone:\n  ${drifted.join('\n  ')}\n` +
          'Re-run the suggestion script to pick them up.'
      )
    }
    console.log(`To undo: --rollback ${rollbackFile} --apply --yes`)
  } finally {
    await db.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
