/**
 * National seeding, step 3 (ticket 507): write a batch and its review sheet.
 *
 *   npx tsx scripts/seeding/build.ts --source=nyc-sbs --batch=nyc-1
 *   npx tsx scripts/seeding/build.ts --source=delaware,norfolk --batch=shoppers-2
 *
 * With more than one source, copy/<batch>.json names records "<source>:<id>".
 * Reads .work/<source>.checked.json and copy/<batch>.json. Writes
 * scripts/data/national/<batch>.json and .csv. Refuses the whole batch if one
 * row has a problem. Touches no database.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CATEGORY_KEYWORDS } from '../../lib/search/categoryKeywords'
import { SEED_CITIES } from '../data/cities'
import { batchProblems } from '../lib/seed-batch'
import { flagValue } from '../lib/seed-guards'
import { matchKey } from './leads'
import { knownPages, national as out, readJson as read, work } from './pages'
import { reviewCsv, rowProblems, toRow, type Copy, type SeedRow } from './rows'
import type { Checked } from './site'

const here = dirname(fileURLToPath(import.meta.url))

function main() {
  const sources = flagValue(process.argv, '--source')?.split(',') ?? []
  const batch = flagValue(process.argv, '--batch')
  if (sources.length === 0 || !batch) throw new Error('Name both: --source=<source> --batch=<batch>')

  const leads = new Map(
    sources.flatMap((source) =>
      read<Checked[]>(work, `${source}.checked.json`).map(
        (c) => [sources.length > 1 ? `${source}:${c.record_id}` : c.record_id, c] as const
      )
    )
  )
  const copy = Object.entries(read<Record<string, Copy>>(here, 'copy', `${batch}.json`))
  const pages = knownPages(batch)
  mkdirSync(out, { recursive: true })
  const taken = new Set(pages.map((p) => p.slug))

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
    // The list's name was checked already; the name shoppers see can differ.
    const twin = pages.find((p) => p.state === row.state && matchKey(p.name) === matchKey(words.name))
    if (twin) problems.push(`${words.name}: we already have ${twin.slug} (${twin.city_text})`)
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
