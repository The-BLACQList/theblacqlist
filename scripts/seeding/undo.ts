/**
 * Take back a seeded batch, using the manifest the seeder wrote.
 *
 *   npx tsx scripts/seeding/undo.ts --manifest=<list.jsonl>            shows what would happen
 *   npx tsx scripts/seeding/undo.ts --manifest=<list.jsonl> --yes      hides the pages (draft)
 *   npx tsx scripts/seeding/undo.ts --manifest=<list.jsonl> --yes --delete-on-staging
 *
 * Pages claimed, edited or reviewed since are left alone and listed.
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Production needs the
 * founder's OK first (GATE-DATA).
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { keepReason, type PageState } from './rows'

const STAGING = 'fmbohsloskqbmlwbzpjm'
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3)

async function main() {
  const path = arg('manifest')
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
  if (!path || !url || !key) throw new Error('Needs --manifest, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  const project = new URL(url).hostname.split('.')[0]
  const pages = readFileSync(path, 'utf8').split('\n').filter(Boolean)
    .map((l) => JSON.parse(l) as { id: string; slug: string; project: string })
  const other = pages.find((p) => p.project !== project)
  if (other) throw new Error(`This list is for ${other.project}, but you are connected to ${project}`)
  const remove = process.argv.includes('--delete-on-staging')
  if (remove && project !== STAGING) throw new Error('Deleting is for staging only. Leave it off to hide the pages.')

  const db = createClient(url, key, { auth: { persistSession: false } })
  const go: string[] = []
  let kept = 0
  let gone = 0
  for (let i = 0; i < pages.length; i += 50) {
    const ids = pages.slice(i, i + 50).map((p) => p.id)
    const [rows, claims] = await Promise.all([
      db.from('listings').select('id, slug, owner_user_id, claim_id, trust_tier, last_edited_by_owner_at, last_admin_updated_at, review_count').in('id', ids),
      db.from('claims').select('listing_id').in('listing_id', ids),
    ])
    if (rows.error || claims.error) throw new Error((rows.error ?? claims.error)!.message)
    gone += ids.length - rows.data.length
    for (const row of rows.data as (PageState & { id: string; slug: string })[]) {
      const why = keepReason(row, claims.data.filter((c) => c.listing_id === row.id).length)
      if (why) { kept++; console.log(`left alone, ${why}: ${row.slug}`) } else go.push(row.id)
    }
  }
  console.log(`${project}: ${pages.length} in the list, ${go.length} to ${remove ? 'delete' : 'hide'}, ${kept} left alone, ${gone} already gone`)
  if (!process.argv.includes('--yes')) return console.log('Nothing changed. Add --yes to do it.')

  let done = 0
  for (let i = 0; i < go.length; i += 50) {
    const ids = go.slice(i, i + 50)
    const table = db.from('listings')
    // The same conditions again, so a page claimed a moment ago is not touched.
    const { data, error } = await (remove ? table.delete() : table.update({ status: 'draft' }))
      .in('id', ids).is('owner_user_id', null).is('claim_id', null).eq('trust_tier', 'unclaimed').select('id')
    if (error) throw new Error(`Stopped after ${done}: ${error.message}`)
    done += data.length
  }
  console.log(`${done} pages ${remove ? 'deleted' : 'hidden'}.`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
