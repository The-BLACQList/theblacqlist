/**
 * National seeding (ticket 507): businesses no government list names. A person
 * found each one with quotes that prove it; this opens the pages again and
 * looks for those words.
 *
 *   npx tsx scripts/seeding/web.ts --batch=pros-3
 *
 * Reads .work/web-<batch>.json (and .work/federal.json for colleges and credit
 * unions, ticket 509), writes .work/web.checked.json. Both stay out of
 * git, because the quotes name owners. Touches no database.
 */

import { join } from 'node:path'
import { existsSync, writeFileSync } from 'node:fs'
import { flagValue } from '../lib/seed-guards'
import { cityFor, findExisting, ownWebsite, siteKey, type Lead } from './leads'
import { knownPages, readJson, work } from './pages'
import { proofProblems, settledParts, type Finding, type Institution } from './proof'
import { checkSite, getPage, robotsAllows, toText, type Checked } from './site'

const cache = new Map<string, Promise<string | null>>()
/** The words on a proof page, or null when we can't or mayn't read it. */
function pageText(url: string): Promise<string | null> {
  const read = async () => {
    const robots = await getPage(new URL('/robots.txt', url).toString(), 'text/plain')
    if (robots.ok && !/<html/i.test(robots.body) && !robotsAllows(robots.body, new URL(url).pathname)) return null
    const page = await getPage(url)
    return page.ok ? toText(page.body) : null
  }
  if (!cache.has(url)) cache.set(url, read())
  return cache.get(url)!
}

/** College and credit union numbers from the downloaded federal files, by kind. */
const federal = (): Partial<Record<Institution, string[]>> =>
  existsSync(join(work, 'federal.json')) ? readJson(work, 'federal.json') : {}

/** Whether the federal registry lists this clinician as active. */
async function clinicianActive(npi: string): Promise<boolean> {
  const res = await fetch(`https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${encodeURIComponent(npi)}`)
  if (!res.ok) return false
  const body = (await res.json()) as { results?: { basic?: { status?: string } }[] }
  return body.results?.[0]?.basic?.status === 'A'
}

async function check(f: Finding, today: string, pages: ReturnType<typeof knownPages>, lists: ReturnType<typeof federal>): Promise<Checked> {
  const website = ownWebsite(f.website)
  const lead: Lead = {
    source: 'web', record_id: siteKey(f.website) ?? f.name, name: f.name, legal_name: null, town: f.town, state: f.state,
    zip: f.zip, website, phone_key: null, naics: null, line_of_work: f.kind, certified_until: null,
  }
  const match = findExisting(lead, pages)
  const base = {
    ...lead, city_slug: cityFor(f.town, f.state, f.zip), source_page: f.owned_url, checked_on: today,
    already: match ? `${match.slug} (${match.why})` : null,
  }
  if (!website) return { ...base, verdict: 'out', why: 'no website of its own', site: null }
  if (match?.kind === 'same') return { ...base, verdict: 'out', why: 'already on the site', site: null }
  const read = (part: 'owned' | 'owner' | 'active') => (settledParts(f).includes(part) ? null : pageText(f[`${part}_url`]))
  const [site, owned, owner, active, npi] = await Promise.all([
    checkSite(lead), read('owned'), read('owner'), read('active'), f.npi ? clinicianActive(f.npi) : false,
  ])
  const problems = proofProblems(f, { owned, owner, active }, npi, Boolean(f.institution && f.federal_id && lists[f.institution]?.includes(f.federal_id)))
  const proof = {
    owned_url: f.owned_url, owned_by: siteKey(f.owned_url) === siteKey(website) ? ('site' as const) : f.own_words ? ('owner' as const) : ('news' as const),
    active_url: f.active_url, active_year: f.active_quote.match(/\b202[567]\b/)?.[0] ?? '', npi,
    ...(f.institution ? { institution: f.institution } : {}),
  }
  return problems.length > 0 ? { ...base, ...site, proof, verdict: 'out', why: problems.join('; ') } : { ...base, ...site, proof }
}

async function main() {
  const batch = flagValue(process.argv, '--batch')
  if (!batch) throw new Error('Name it: --batch=<batch>')
  const queue = readJson<Finding[]>(work, `web-${batch}.json`)
  const pages = knownPages(batch)
  const lists = federal()
  const today = new Date().toISOString().slice(0, 10)
  const done: Checked[] = []
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) done.push(await check(f, today, pages, lists))
    })
  )
  done.sort((a, b) => a.name.localeCompare(b.name))
  writeFileSync(join(work, 'web.checked.json'), JSON.stringify(done, null, 1))
  for (const c of done) console.log(`${c.verdict.padEnd(6)} ${c.name} (${c.town}, ${c.state}): ${c.why}${c.already ? ` | ${c.already}` : ''}`)
}

main().catch((err) => {
  console.error((err as Error).message)
  process.exit(1)
})
