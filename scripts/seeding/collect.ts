/**
 * National seeding, step 1 (ticket 507): fetch a source, drop the expired and
 * the ones we have, then read each business's own website.
 *
 *   npx tsx scripts/seeding/collect.ts --source=nyc-sbs --shoppers --limit=400
 *   npx tsx scripts/seeding/collect.ts --source=delaware --picks=shoppers-2
 *
 * A list without industry codes or websites takes picks/<name>.json instead of
 * --shoppers: the record ids a person chose, each with a website when the list
 * has none ("" when it has).
 *
 * Needs scripts/seeding/.work/existing-prod.json, a read-only dump of our Pages.
 * Writes scripts/seeding/.work/<source>.checked.json. Touches no database.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flagValue } from '../lib/seed-guards'
import { cityFor, dropRepeats, findExisting, isShopperFacing, ownWebsite, SOURCES, type Lead } from './leads'
import { knownPages, work } from './pages'
import { checkSite, type Checked } from './site'

const here = dirname(fileURLToPath(import.meta.url))

async function main() {
  const source = SOURCES.find((s) => s.key === flagValue(process.argv, '--source'))
  if (!source) throw new Error(`--source must be one of ${SOURCES.map((s) => s.key).join(', ')}`)
  const limit = Number(flagValue(process.argv, '--limit') ?? 100)
  const today = new Date().toISOString().slice(0, 10)
  mkdirSync(work, { recursive: true })

  const rawPath = join(work, `raw-${source.key}.json`)
  if (!existsSync(rawPath)) {
    const url = `${source.api}?${new URLSearchParams({ $where: source.where, $limit: '50000', $order: ':id' })}`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${source.key} answered ${res.status}`)
    writeFileSync(rawPath, await res.text())
  }
  const raw = JSON.parse(readFileSync(rawPath, 'utf8')) as Record<string, string>[]
  const pages = knownPages()

  const picked = flagValue(process.argv, '--picks')
  const picks = picked
    ? ((JSON.parse(readFileSync(join(here, 'picks', `${picked}.json`), 'utf8')) as Record<string, Record<string, string>>)[source.key] ?? {})
    : null
  const all: Lead[] = raw.map((r) => {
    const lead = { source: source.key, ...source.toLead(r) }
    return { ...lead, website: ownWebsite(picks?.[lead.record_id]) ?? lead.website }
  })
  const current = all.filter((l) => l.certified_until === null || l.certified_until >= today)
  const unique = dropRepeats(current)
  if (picks) {
    const ids = new Set(unique.map((l) => l.record_id))
    const lost = Object.keys(picks).filter((id) => !ids.has(id))
    if (lost.length > 0) console.log(`Picked but expired, repeated or not on the list: ${lost.join(', ')}`)
  }
  let leads = unique.filter((l) => l.website && (!picks || l.record_id in picks))
  if (process.argv.includes('--shoppers')) leads = leads.filter((l) => isShopperFacing(l.naics))
  if (process.argv.includes('--in-cities')) leads = leads.filter((l) => cityFor(l.town, l.state, l.zip))
  console.log(
    `${all.length} rows, ${all.length - current.length} expired, ${current.length - unique.length} repeats, ${leads.length} in scope with a website`
  )
  leads = leads.slice(0, limit)

  const path = join(work, `${source.key}.checked.json`)
  const done = new Map<string, Checked>(
    existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Checked[]).map((c) => [c.record_id, c]) : []
  )
  const queue = leads.filter((l) => !done.has(l.record_id))
  const save = () => writeFileSync(path, JSON.stringify([...done.values()], null, 1))
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let lead = queue.shift(); lead; lead = queue.shift()) {
        const match = findExisting(lead, pages)
        const base = {
          ...lead,
          city_slug: cityFor(lead.town, lead.state, lead.zip),
          source_page: source.page,
          checked_on: today,
          already: match ? `${match.slug} (${match.why})` : null,
        }
        if (match?.kind === 'same') {
          done.set(lead.record_id, { ...base, verdict: 'out', why: 'already on the site', site: null })
          continue
        }
        const result = await checkSite(lead).catch((e: Error) => ({ verdict: 'unsure' as const, why: `check failed: ${e.message}`, site: null }))
        done.set(lead.record_id, { ...base, ...result })
        if (done.size % 25 === 0) save()
      }
    })
  )
  save()
  const tally = new Map<string, number>()
  for (const c of done.values()) tally.set(`${c.verdict}: ${c.why}`, (tally.get(`${c.verdict}: ${c.why}`) ?? 0) + 1)
  console.log([...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${String(n).padStart(4)}  ${k}`).join('\n'))
}

main().catch((err) => {
  console.error((err as Error).message)
  process.exit(1)
})
