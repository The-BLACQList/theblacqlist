/**
 * Weekly claims and new pages by source (ticket 485). Reads production
 * Supabase, read-only, and writes counts only. The calculation lives in
 * lib/ops/claimSources.ts.
 *
 * Usage:
 *   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *   npx tsx scripts/ops/claim-sources.ts [--weeks=8] [--from=YYYY-MM-DD]
 *
 * Output: docs/blacqlist/ops/reports/claim-sources-YYYYMMDD.csv and .txt
 *
 * If any read fails, nothing is written, the table is named and the script
 * exits 2: a partial count would look like a real one. Exits 1 without env.
 */
import { createClient } from '@supabase/supabase-js'
import { mkdirSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import {
  buildClaimSources,
  claimSourcesCsv,
  claimSourcesSummary,
  type SourceRow,
} from '../../lib/ops/claimSources'
import { excludedUserIds } from '../../lib/ops/revenue'
import { completeWeeks } from '../../lib/ops/weeklyKpis'

const SUPABASE_URL = process.env['SUPABASE_URL']
const SUPABASE_SERVICE_ROLE_KEY = process.env['SUPABASE_SERVICE_ROLE_KEY']

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
const PAGE = 1000
const errors: string[] = []

function arg(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length)
}

async function readAll<T>(
  source: string,
  query: (
    from: number,
    to: number
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1)
    if (error) {
      errors.push(`${source}: ${error.message || 'no message'}`)
      return []
    }
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

interface AuthUser {
  id: string
  user_metadata?: Record<string, unknown> | null
}

async function readUsers(): Promise<AuthUser[]> {
  const out: AuthUser[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PAGE })
    if (error) {
      errors.push(`auth users: ${error.message}`)
      return []
    }
    out.push(...(data.users as AuthUser[]))
    if (data.users.length < PAGE) return out
  }
}

async function main(): Promise<void> {
  const now = new Date()
  const fromArg = arg('from')
  const from = fromArg ? new Date(`${fromArg}T00:00:00Z`) : undefined
  if (from && Number.isNaN(from.getTime())) {
    console.error(`Error: --from=${fromArg} is not a date (YYYY-MM-DD).`)
    process.exit(1)
  }
  const weeks = completeWeeks(now, Number(arg('weeks')) || 8, from)
  const since = (weeks[0] ?? now).toISOString()

  const [users, claims, pages, sources, tours, invites, roles] = await Promise.all([
    readUsers(),
    readAll<{ id: string; claimant_user_id: string | null; created_at: string }>('claims', (a, b) =>
      supabase
        .from('claims')
        .select('id, claimant_user_id, created_at')
        .gte('created_at', since)
        .order('id')
        .range(a, b)
    ),
    // Pages an owner started. Pages we added ourselves have another source, and
    // events and jobs are posts, not pages.
    readAll<{ id: string; submitted_by: string | null; created_at: string }>('listings', (a, b) =>
      supabase
        .from('listings')
        .select('id, submitted_by, created_at')
        .eq('source', 'owner')
        .not('entity_type', 'in', '(event,job)')
        .gte('created_at', since)
        .order('id')
        .range(a, b)
    ),
    readAll<SourceRow>('acquisition_sources', (a, b) =>
      supabase
        .from('acquisition_sources')
        .select('claim_id, listing_id, utm_source, utm_campaign, utm_content, referrer_host')
        .gte('created_at', since)
        .order('id')
        .range(a, b)
    ),
    readAll<{ tester_user_id: string | null }>('tour_enrollments', (a, b) =>
      supabase.from('tour_enrollments').select('tester_user_id').order('id').range(a, b)
    ),
    readAll<{ tester_user_id: string | null }>('tester_invites', (a, b) =>
      supabase.from('tester_invites').select('tester_user_id').order('id').range(a, b)
    ),
    readAll<{ user_id: string }>('user_roles', (a, b) =>
      supabase
        .from('user_roles')
        .select('user_id')
        .in('role', ['admin', 'super_admin'])
        .order('id')
        .range(a, b)
    ),
  ])

  if (errors.length > 0) {
    console.error(`UNKNOWN: a read failed, so no counts were written.\n${errors.join('\n')}`)
    process.exitCode = 2
    return
  }

  const report = buildClaimSources(
    {
      claims: claims.map((c) => ({ id: c.id, user_id: c.claimant_user_id, created_at: c.created_at })),
      pages: pages.map((p) => ({ id: p.id, user_id: p.submitted_by, created_at: p.created_at })),
      sources,
      excludedUserIds: excludedUserIds({ tours, invites, roles, users }),
    },
    weeks
  )
  const summary = claimSourcesSummary(report, weeks).join('\n')

  const dir = join(dirname(fileURLToPath(import.meta.url)), '../../docs/blacqlist/ops/reports')
  mkdirSync(dir, { recursive: true })
  const base = join(dir, `claim-sources-${now.toISOString().slice(0, 10).replace(/-/g, '')}`)
  writeFileSync(`${base}.csv`, claimSourcesCsv(report.rows))
  writeFileSync(`${base}.txt`, `${summary}\n`)
  console.log(`${summary}\n\nWrote ${base}.csv and .txt`)
}

main().catch((err) => {
  console.error(`claim-sources failed: ${(err as Error).message}`)
  process.exit(1)
})
