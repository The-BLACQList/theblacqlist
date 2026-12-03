/**
 * The grid relevance eval, live run (ticket 317). Runs every case in
 * tests/fixtures/grid-relevance-evals.ts through queryListings, the function
 * behind /search and /discover, against a real database, and reports how many
 * put the right thing at the top.
 *
 * Read only. It signs in as nobody with the public (anon) key, so it can do
 * nothing a visitor could not, and it writes nothing: queryListings only
 * reads, and the zero-result log is not on this path.
 *
 * Usage:
 *   EVAL_SUPABASE_URL=https://<ref>.supabase.co EVAL_SUPABASE_ANON_KEY=... \
 *     npx tsx --tsconfig scripts/eval/tsconfig.json scripts/eval/grid-relevance.ts \
 *     [--only=5] [--bar=0.9] [--allow-prod]
 *
 * The tsconfig maps `server-only` to Next's empty module, as vitest does: the
 * listing helpers carry that guard and it has no package of its own here.
 *
 * The key comes from the environment only; this script never prints it. The
 * project ref is printed first so the run says which database it read.
 * Production is refused unless --allow-prod is passed.
 *
 * Exits 1 when fewer than --bar (default 0.9) of the cases pass.
 */
import { createClient } from '@supabase/supabase-js'

import { queryListings, type ListingsClient } from '../../lib/listings/query'
import { GRID_RELEVANCE_EVALS, type GridRelevanceCase } from '../../tests/fixtures/grid-relevance-evals'

const PROD_REF = 'ytlrnczevdnsfdzjbeqg'

function arg(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length)
}

const allowProd = process.argv.includes('--allow-prod')
const only = Number(arg('only') ?? GRID_RELEVANCE_EVALS.length)
const bar = Number(arg('bar') ?? 0.9)

const url = process.env.EVAL_SUPABASE_URL
const key = process.env.EVAL_SUPABASE_ANON_KEY
if (!url || !key) {
  console.error('Set EVAL_SUPABASE_URL and EVAL_SUPABASE_ANON_KEY (the public anon key).')
  process.exit(1)
}

const ref = new URL(url).hostname.split('.')[0] ?? ''
console.log(`Target project ref: ${ref}`)
if (ref === PROD_REF && !allowProd) {
  console.error('That is production. Pass --allow-prod to run against it.')
  process.exit(1)
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
})

interface Outcome {
  pass: boolean
  top: string[]
  note: string
}

async function run(
  c: GridRelevanceCase,
  parentOf: Map<string, string | null>
): Promise<Outcome> {
  const result = await queryListings(
    { q: c.query, page: 1, noSponsored: true },
    supabase as unknown as ListingsClient
  )
  const top = result.entities.slice(0, 3)
  const shown = top.map((e) => `${e.name} [${e.category.slug}]`)
  const note = result.understood
    ? ` (rescue: ${result.understood.mode}, ${result.understood.literalTotal} as typed)`
    : ''
  if (c.first) {
    const pass = result.entities[0]?.name === c.first
    return { pass, top: shown, note }
  }
  const wanted = new Set(c.expect ?? [])
  const pass = top.some((e) => {
    const slug = e.category.slug
    return wanted.has(slug) || wanted.has(parentOf.get(slug) ?? '')
  })
  return { pass, top: shown, note }
}

async function main() {
  const { data: cats, error } = await supabase.from('categories').select('id, slug, parent_id')
  if (error) {
    console.error(`Could not read categories: ${error.message}`)
    process.exit(1)
  }
  const slugOf = new Map((cats ?? []).map((c) => [c.id as string, c.slug as string]))
  const parentOf = new Map(
    (cats ?? []).map((c) => [c.slug as string, c.parent_id ? (slugOf.get(c.parent_id) ?? null) : null])
  )
  const known = new Set(parentOf.keys())

  const cases = GRID_RELEVANCE_EVALS.slice(0, only)
  let passed = 0
  for (const c of cases) {
    const missing = (c.expect ?? []).filter((s) => !known.has(s))
    const out = await run(c, parentOf)
    if (out.pass) passed++
    const want = c.first ? `first: ${c.first}` : `top 3 in: ${(c.expect ?? []).join(', ')}`
    const gap = missing.length > 0 ? ` [no such category here: ${missing.join(', ')}]` : ''
    console.log(`${out.pass ? 'PASS' : 'FAIL'}  ${c.query}  (${want})${gap}${out.note}`)
    for (const t of out.top) console.log(`        ${t}`)
    if (out.top.length === 0) console.log('        (no results)')
  }

  const rate = cases.length > 0 ? passed / cases.length : 0
  console.log(
    `\n${passed}/${cases.length} passed (${Math.round(rate * 100)}%), target ${ref}, bar ${Math.round(bar * 100)}%`
  )
  process.exit(rate >= bar ? 0 : 1)
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : String(e))
  process.exit(1)
})
