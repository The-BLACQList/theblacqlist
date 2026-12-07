/**
 * Copy launch_subscribers (Supabase) into a Resend Audience, so the launch
 * broadcasts (E1–E4) can go to everyone who signed up on /coming-soon.
 *
 * Resend now calls Audiences "Segments". The Audience is a Segment named
 * "launch_subscribers" (override with --audience "<name>").
 *
 * Usage:
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=... \
 *   RESEND_API_KEY=... \
 *   npx tsx scripts/sync-launch-audience.ts            # dry run: counts only, no writes
 *   npx tsx scripts/sync-launch-audience.ts --apply    # real run: adds contacts, prints count + Audience id
 *
 * Rules:
 * - Dry run is the default. It reads Supabase and (if RESEND_API_KEY is set)
 *   reads Resend, and writes nothing anywhere.
 * - Never prints an email address. Counts and the Audience id only.
 * - Never sends or schedules an email.
 * - Never changes an existing Resend contact. A contact already in Resend is
 *   only added to the Audience; `unsubscribed` is never sent, so anyone who
 *   unsubscribed in Resend stays unsubscribed on every re-run.
 * - Re-runnable: contacts already in the Audience are skipped.
 * - launch_subscribers has no unsubscribe or name column (email, source,
 *   created_at only), so every row is a candidate and no first name is sent.
 */

import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'

const APPLY = process.argv.includes('--apply')
const nameFlag = process.argv.indexOf('--audience')
const AUDIENCE_NAME = nameFlag > -1 ? String(process.argv[nameFlag + 1] ?? '').trim() : 'launch_subscribers'

const SUPABASE_URL = process.env['SUPABASE_URL']
const SUPABASE_SERVICE_ROLE_KEY = process.env['SUPABASE_SERVICE_ROLE_KEY']
const RESEND_API_KEY = process.env['RESEND_API_KEY']

if (!AUDIENCE_NAME) {
  console.error('Error: --audience needs a name.')
  process.exit(1)
}
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.')
  process.exit(1)
}
if (APPLY && !RESEND_API_KEY) {
  console.error('Error: RESEND_API_KEY must be set for --apply.')
  process.exit(1)
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Resend allows a few requests per second per team; stay under it.
const PAUSE_MS = 600
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type ResendResult<T> = { data: T | null; error: { message: string; statusCode: number | null; name: string } | null }

/** Call Resend, waiting and retrying on a rate limit. Never logs the payload. */
async function call<T>(label: string, fn: () => Promise<ResendResult<T>>): Promise<ResendResult<T>> {
  for (let attempt = 1; ; attempt++) {
    await sleep(PAUSE_MS)
    const res = await fn()
    if (res.error?.name === 'rate_limit_exceeded' && attempt < 5) {
      await sleep(2000 * attempt)
      continue
    }
    if (res.error && res.error.name !== 'not_found') {
      throw new Error(`Resend ${label} failed: ${res.error.name} (${res.error.statusCode ?? '?'})`)
    }
    return res
  }
}

async function readSubscribers(): Promise<{ emails: string[]; bySource: Map<string, number>; invalid: number }> {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const seen = new Set<string>()
  const bySource = new Map<string, number>()
  let invalid = 0
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('launch_subscribers')
      .select('email, source')
      .order('created_at', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(`Supabase read failed: ${error.code ?? ''} ${error.message}`)
    for (const row of data ?? []) {
      const email = String(row.email ?? '').trim().toLowerCase()
      if (!EMAIL_RE.test(email)) {
        invalid++
        continue
      }
      if (seen.has(email)) continue
      seen.add(email)
      const src = String(row.source ?? 'unknown')
      bySource.set(src, (bySource.get(src) ?? 0) + 1)
    }
    if (!data || data.length < PAGE) break
  }
  return { emails: [...seen], bySource, invalid }
}

async function findAudience(resend: Resend): Promise<string | null> {
  let after: string | undefined
  for (;;) {
    const res = await call('segments.list', () => resend.segments.list(after ? { limit: 100, after } : { limit: 100 }))
    const page = res.data
    const hit = page?.data.find((s) => s.name === AUDIENCE_NAME)
    if (hit) return hit.id
    if (!page?.has_more || page.data.length === 0) return null
    after = page.data[page.data.length - 1]!.id
  }
}

async function audienceEmails(resend: Resend, segmentId: string): Promise<Set<string>> {
  const out = new Set<string>()
  let after: string | undefined
  for (;;) {
    const res = await call('contacts.list', () =>
      resend.contacts.list(after ? { segmentId, limit: 100, after } : { segmentId, limit: 100 }),
    )
    const page = res.data
    for (const c of page?.data ?? []) out.add(c.email.trim().toLowerCase())
    if (!page?.has_more || !page.data.length) return out
    after = page.data[page.data.length - 1]!.id
  }
}

async function main() {
  console.log(APPLY ? 'REAL RUN (--apply): adds contacts to Resend. Sends nothing.' : 'DRY RUN: no writes.')

  const { emails, bySource, invalid } = await readSubscribers()
  console.log(`launch_subscribers: ${emails.length} unique valid emails`)
  for (const [src, n] of [...bySource].sort((a, b) => b[1] - a[1])) console.log(`  source ${src}: ${n}`)
  if (invalid) console.log(`  skipped, not an email address: ${invalid}`)

  if (!RESEND_API_KEY) {
    console.log('RESEND_API_KEY not set: Resend not checked.')
    return
  }
  const resend = new Resend(RESEND_API_KEY)

  let segmentId = await findAudience(resend)
  const already = segmentId ? await audienceEmails(resend, segmentId) : new Set<string>()
  const todo = emails.filter((e) => !already.has(e))
  console.log(`Audience "${AUDIENCE_NAME}": ${segmentId ? `exists (${segmentId})` : 'not created yet'}`)
  console.log(`  already in the Audience: ${emails.length - todo.length}`)
  console.log(`  to add: ${todo.length}`)

  if (!APPLY) {
    console.log('Dry run done. Re-run with --apply to add them.')
    return
  }

  if (!segmentId) {
    const created = await call('segments.create', () => resend.segments.create({ name: AUDIENCE_NAME }))
    if (!created.data) throw new Error('Resend segments.create returned no id')
    segmentId = created.data.id
    console.log(`Created Audience "${AUDIENCE_NAME}" (${segmentId})`)
  }

  let created = 0
  let linked = 0
  let failed = 0
  for (const [i, email] of todo.entries()) {
    try {
      // Existing Resend contact (any list): add to the Audience only. Its
      // unsubscribed flag is left exactly as Resend has it.
      const existing = await call('contacts.get', () => resend.contacts.get({ email }))
      if (existing.data) {
        await call('contacts.segments.add', () => resend.contacts.segments.add({ email, segmentId: segmentId! }))
        linked++
      } else {
        await call('contacts.create', () => resend.contacts.create({ email, segments: [{ id: segmentId! }] }))
        created++
      }
    } catch (e) {
      failed++
      console.error(`  row ${i + 1}: ${(e as Error).message}`)
    }
    if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${todo.length}`)
  }

  const total = (await audienceEmails(resend, segmentId)).size
  console.log(`Done. New contacts: ${created}. Existing contacts added: ${linked}. Failed: ${failed}.`)
  console.log(`Audience "${AUDIENCE_NAME}" id ${segmentId}: ${total} contacts.`)
  if (failed) process.exitCode = 1
}

main().catch((e) => {
  console.error((e as Error).message)
  process.exit(1)
})
