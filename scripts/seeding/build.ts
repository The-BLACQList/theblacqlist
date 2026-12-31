/**
 * National seeding, step 3 (ticket 507): write a batch and its review sheet.
 *
 *   npx tsx scripts/seeding/build.ts --source=nyc-sbs --batch=nyc-1
 *
 * Reads .work/<source>.checked.json and copy/<batch>.json. Writes
 * scripts/data/national/<batch>.json and .csv. Refuses the whole batch if one
 * row has a problem. Touches no database.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CATEGORY_KEYWORDS } from '../../lib/search/categoryKeywords'
import { SEED_CITIES } from '../data/cities'
import { batchProblems } from '../lib/seed-batch'
import { flagValue } from '../lib/seed-guards'
import type { Checked } from './collect'
import { reviewCsv, rowProblems, toRow, type Copy, type SeedRow } from './rows'

const here = dirname(fileURLToPath(import.meta.url))
const data = join(here, '..', 'data')
const read = <T>(...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf8')) as T

function main() {
  const source = flagValue(process.argv, '--source')
  const batch = flagValue(process.argv, '--batch')
  if (!source || !batch) throw new Error('Name both: --source=<source> --batch=<batch>')

  const leads = new Map(read<Checked[]>(here, '.work', `${source}.checked.json`).map((c) => [c.record_id, c]))
  const copy = Object.entries(read<Record<string, Copy>>(here, 'copy', `${batch}.json`))
  const taken = new Set(read<{ rows: { slug: string }[] }>(here, '.work', 'existing-prod.json').rows.map((r) => r.slug))
  for (const c of SEED_CITIES) read<{ slug: string }[]>(data, c.file).forEach((r) => taken.add(r.slug))
  const out = join(data, 'national')
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out))
    if (f.endsWith('.json') && f !== `${batch}.json`) read<{ slug: string }[]>(out, f).forEach((r) => taken.add(r.slug))

  const today = new Date().toISOString().slice(0, 10)
  const problems: string[] = []
  const rows: SeedRow[] = []
  for (const [id, words] of copy) {
    const lead = leads.get(id)
    if (!lead) {
      problems.push(`${words.name}: record ${id} was never checked`)
      continue
    }
    problems.push(...rowProblems(lead, words, today).map((p) => `${words.name}: ${p}`))
    if (!lead.site) continue
    const row = toRow(lead, words, taken)
    taken.add(row.slug)
    rows.push(row)
  }
  problems.push(
    ...batchProblems(rows, {
      cities: Object.fromEntries(SEED_CITIES.map((c) => [c.slug, c.slug])),
      categories: Object.fromEntries(Object.keys(CATEGORY_KEYWORDS).map((c) => [c, c])),
    })
  )
  if (problems.length > 0) throw new Error(`Nothing written. ${problems.length} problem(s):\n  ${problems.join('\n  ')}`)

  writeFileSync(join(out, `${batch}.json`), `${JSON.stringify(rows, null, 2)}\n`)
  writeFileSync(join(out, `${batch}.csv`), reviewCsv(rows))
  console.log(`${rows.length} rows written to scripts/data/national/${batch}.json, with a review sheet beside it.`)
}

try {
  main()
} catch (err) {
  console.error((err as Error).message)
  process.exit(1)
}
