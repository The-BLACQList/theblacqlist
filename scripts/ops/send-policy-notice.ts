/**
 * Send the fuller-import policy notice (ticket 475) to every account with a
 * confirmed email. The founder chose 14 days' notice, so this refuses to send
 * when fewer than 14 days are left before the update takes effect: move the
 * date in lib/legal/policyUpdate.ts and deploy that first.
 *
 * Check that /privacy/upcoming and /terms/upcoming are live before sending: the
 * email links to them. (October's notice, ticket 139, used this script too.)
 *
 * ONLY THE FOUNDER RUNS THIS. An email cannot be unsent.
 *
 * Usage (dry run, the default: prints how many people would get it, nothing else):
 *   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *   npx tsx scripts/ops/send-policy-notice.ts
 *
 * Real send (the count must match what the dry run just printed):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... RESEND_API_KEY=... \
 *   npx tsx scripts/ops/send-policy-notice.ts --send --confirm=<count>
 *
 * Test send (one copy to the address in TEST_TO, so the founder can look at it in
 * a real inbox first). It needs no database keys, asks for no list, and marks
 * nobody as sent. It also proves the sending key works:
 *   TEST_TO=... RESEND_API_KEY=... npx tsx scripts/ops/send-policy-notice.ts --test
 *
 * Safe to re-run. Each sent account is recorded (by user id, never by address)
 * in a progress file in the system temp folder, and a re-run skips them. So if
 * it stops part way, run the dry run again and send to the rest.
 *
 * Never prints or saves an email address.
 */
import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { IMPORT_NOTICE_DAYS, IMPORT_UPDATE, importNoticeStillInTime } from '../../lib/legal/policyUpdate'
import {
  ImportPolicyNoticeEmail,
  importPolicyNoticeSubject,
} from '../../lib/email/templates/import-policy-notice'

const SUPABASE_URL = process.env['SUPABASE_URL']
const SUPABASE_SERVICE_ROLE_KEY = process.env['SUPABASE_SERVICE_ROLE_KEY']
const RESEND_API_KEY = process.env['RESEND_API_KEY']
const FROM = process.env['RESEND_FROM_EMAIL'] ?? 'The BLACQList <noreply@theblacqlist.com>'
const SITE_URL = process.env['NEXT_PUBLIC_SITE_URL'] ?? 'https://theblacqlist.com'

// Resend allows about 2 requests a second by default. Stay under it.
const GAP_MS = 600
// The gap plus the request itself, on the slow side.
const SECONDS_PER_EMAIL = 1.5
const PAGE_SIZE = 1000

const PROGRESS_FILE = join(
  tmpdir(),
  `blacqlist-policy-notice-${IMPORT_UPDATE.effectiveAt.slice(0, 10)}.json`
)

interface Recipient {
  id: string
  email: string
}

function fail(message: string): never {
  console.error(`Error: ${message}`)
  process.exit(1)
}

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length)
}

function readSentIds(): Set<string> {
  if (!existsSync(PROGRESS_FILE)) return new Set()
  const parsed: unknown = JSON.parse(readFileSync(PROGRESS_FILE, 'utf8'))
  return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [])
}

function writeSentIds(ids: Set<string>): void {
  writeFileSync(PROGRESS_FILE, JSON.stringify([...ids]))
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function listRecipients(): Promise<Recipient[]> {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const seen = new Set<string>()
  const recipients: Recipient[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PAGE_SIZE })
    if (error) fail(`could not list accounts: ${error.message}`)
    for (const user of data.users) {
      // Registered users only, and only addresses they have confirmed.
      if (!user.email || !user.email_confirmed_at) continue
      const key = user.email.trim().toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      recipients.push({ id: user.id, email: user.email.trim() })
    }
    if (data.users.length < PAGE_SIZE) break
  }
  return recipients
}

/** One copy to one address. Prints neither the address nor the provider's message, which can repeat it. */
async function sendTest(): Promise<void> {
  if (process.argv.includes('--send')) fail('--test and --send cannot be used together. Nothing sent.')
  const address = (process.env['TEST_TO'] ?? '').trim()
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address)) {
    fail('TEST_TO must be one email address. Nothing sent.')
  }
  if (!RESEND_API_KEY) fail('RESEND_API_KEY must be set for a test send.')

  const { error } = await new Resend(RESEND_API_KEY).emails.send({
    from: FROM,
    to: address,
    subject: `[Test] ${importPolicyNoticeSubject()}`,
    react: ImportPolicyNoticeEmail({ siteUrl: SITE_URL }),
  })
  if (error) fail(`the test was not sent (${error.name}).`)
  console.log('Test sent: 1 copy, to the address you typed. Nobody was marked as sent.')
}

async function main(): Promise<void> {
  if (process.argv.includes('--test')) return sendTest()

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (values are in .env.local, never commit them).')
  }

  const send = process.argv.includes('--send')

  const all = await listRecipients()
  const sentIds = readSentIds()
  const remaining = all.filter((r) => !sentIds.has(r.id))

  console.log(`Notice: "${importPolicyNoticeSubject()}"`)
  console.log(`Takes effect: ${IMPORT_UPDATE.effectiveOnLabel}.`)
  console.log(`Confirmed accounts: ${all.length}. Already sent: ${all.length - remaining.length}. Left to send: ${remaining.length}.`)

  // Leave room for the send itself: the last email must go out in time too.
  const inTime = importNoticeStillInTime(new Date(Date.now() + remaining.length * SECONDS_PER_EMAIL * 1000))
  const tooLate = `fewer than ${IMPORT_NOTICE_DAYS} full days would be left before ${IMPORT_UPDATE.effectiveOnLabel}. Move the date and deploy it first.`

  if (!send) {
    if (!inTime) console.log(`Too late to send: ${tooLate}`)
    console.log(`Dry run. Nothing sent. To send: --send --confirm=${remaining.length}`)
    return
  }

  if (!inTime) fail(tooLate)
  if (!RESEND_API_KEY) fail('RESEND_API_KEY must be set for a real send.')
  if (argValue('confirm') !== String(remaining.length)) {
    fail(`--confirm must equal the number left to send (${remaining.length}). Run the dry run first.`)
  }

  const resend = new Resend(RESEND_API_KEY)
  const subject = importPolicyNoticeSubject()
  const react = ImportPolicyNoticeEmail({ siteUrl: SITE_URL })

  let sent = 0
  let failed = 0
  for (const recipient of remaining) {
    try {
      const { error } = await resend.emails.send({ from: FROM, to: recipient.email, subject, react })
      if (error) {
        failed++
      } else {
        sent++
        sentIds.add(recipient.id)
        writeSentIds(sentIds)
      }
    } catch {
      failed++
    }
    if ((sent + failed) % 25 === 0) console.log(`Progress: ${sent} sent, ${failed} failed, of ${remaining.length}.`)
    await sleep(GAP_MS)
  }

  console.log(`Done: ${sent} sent, ${failed} failed.`)
  if (failed > 0) console.log('Run the dry run again to see how many are left, then send to the rest.')
}

main().catch((err: unknown) => {
  // The message only. A provider error object can carry the request, which
  // includes an address.
  fail(err instanceof Error ? err.message : 'unexpected failure')
})
