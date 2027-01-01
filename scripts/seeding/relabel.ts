/**
 * Give the Black Institution label to a named list of pages, or put the old
 * label back (ticket 508). The list is the founder-approved one: the script
 * never picks pages itself.
 *
 *   npx tsx scripts/seeding/relabel.ts --list=<pages.json>                     shows what would change
 *   npx tsx scripts/seeding/relabel.ts --list=<pages.json> --manifest=<f> --yes
 *   npx tsx scripts/seeding/relabel.ts --undo=<f> [--yes]                      puts the old labels back
 *
 * pages.json is [{ "id": "…", "slug": "…" }]. Both must match the live row.
 * A page with an owner, a claim or an owner's edit is never changed: its owner
 * chose the label, so that is a conversation, not a script.
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Production needs the
 * founder's OK first (GATE-DATA).
 */
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const LABEL = 'black_institution'

export type Row = {
  id: string
  slug: string
  entity_type: string
  ownership_label: string
  owner_user_id: string | null
  claim_id: string | null
  trust_tier: string
  last_edited_by_owner_at: string | null
}
export type Entry = { id: string; slug: string; project: string; from: string }

/** Why a page is left alone, or null when it may change. */
export function skipReason(row: Row | undefined, slug: string, want: 'give' | 'undo', claims: number) {
  if (!row) return 'not found'
  if (row.slug !== slug) return `the id belongs to ${row.slug}`
  if (row.owner_user_id || row.claim_id || claims > 0 || row.trust_tier !== 'unclaimed' || row.last_edited_by_owner_at)
    return 'an owner has it or has asked for it'
  if (row.entity_type === 'creator') return 'a creator is a person'
  if (want === 'give' && row.ownership_label === LABEL) return 'already has the label'
  if (want === 'undo' && row.ownership_label !== LABEL) return 'its label was changed since'
  return null
}

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3)

async function main() {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
  const [list, undo, manifest] = [arg('list'), arg('undo'), arg('manifest')]
  const go = process.argv.includes('--yes')
  if (!url || !key || !list === !undo) throw new Error('Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and one of --list or --undo')
  if (list && go && !manifest) throw new Error('Needs --manifest, so the change can be undone')
  const project = new URL(url).hostname.split('.')[0]!
  const want = undo ? 'undo' : 'give'
  const pages: { id: string; slug: string; from?: string }[] = undo
    ? readFileSync(undo, 'utf8').split('\n').filter(Boolean).map((l) => {
        const e = JSON.parse(l) as Entry
        if (e.project !== project) throw new Error(`This list is for ${e.project}, but you are connected to ${project}`)
        return e
      })
    : JSON.parse(readFileSync(list!, 'utf8'))
  if (pages.length > 100) throw new Error(`${pages.length} pages is more than one founder list. Split it.`)

  const db = createClient(url, key, { auth: { persistSession: false } })
  const ids = pages.map((p) => p.id)
  const [rows, claims] = await Promise.all([
    db.from('listings')
      .select('id, slug, entity_type, ownership_label, owner_user_id, claim_id, trust_tier, last_edited_by_owner_at')
      .in('id', ids),
    db.from('claims').select('listing_id').in('listing_id', ids),
  ])
  if (rows.error || claims.error) throw new Error((rows.error ?? claims.error)!.message)

  let changed = 0
  for (const page of pages) {
    const row = (rows.data as Row[]).find((r) => r.id === page.id)
    const why = skipReason(row, page.slug, want, claims.data.filter((c) => c.listing_id === page.id).length)
    if (why) { console.log(`left alone, ${why}: ${page.slug}`); continue }
    const to = undo ? page.from! : LABEL
    console.log(`${go ? '' : 'would change '}${page.slug}: ${row!.ownership_label} → ${to}`)
    if (!go) continue
    // Written before the change, so a crash can't lose the old label.
    if (!undo) appendFileSync(manifest!, JSON.stringify({ id: page.id, slug: page.slug, project, from: row!.ownership_label } satisfies Entry) + '\n')
    const { data, error } = await db.from('listings')
      .update({ ownership_label: to, last_admin_updated_at: new Date().toISOString() })
      .eq('id', page.id).eq('ownership_label', row!.ownership_label)
      .is('owner_user_id', null).is('claim_id', null).eq('trust_tier', 'unclaimed').select('id')
    if (error) throw new Error(`Stopped after ${changed}: ${error.message}`)
    changed += data.length
  }
  console.log(go ? `${project}: ${changed} pages changed.` : `${project}: nothing changed. Add --yes to do it.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}
