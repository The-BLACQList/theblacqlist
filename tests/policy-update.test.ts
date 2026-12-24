import { readFileSync } from 'fs'
import path from 'path'

import { render } from '@react-email/components'
import { describe, expect, it } from 'vitest'

import {
  IMPORT_UPDATE,
  POLICY_UPDATE,
  importNoticeStillInTime,
  importUpdateSubtitle,
  isImportUpdateInEffect,
  isPolicyUpdateInEffect,
  livePolicyVersion,
  nextVersionSubtitle,
} from '@/lib/legal/policyUpdate'
import {
  PolicyUpdateNoticeEmail,
  policyUpdateNoticeSubject,
} from '@/lib/email/templates/policy-update-notice'
import {
  ImportPolicyNoticeEmail,
  importPolicyNoticeSubject,
} from '@/lib/email/templates/import-policy-notice'

const at = (iso: string) => new Date(iso)

describe('the policy update switch (ticket 139)', () => {
  it('took effect at midnight Eastern on October 16, 2026, the day it was posted', () => {
    expect(isPolicyUpdateInEffect(at('2026-10-16T03:59:59Z'))).toBe(false)
    expect(isPolicyUpdateInEffect(at('2026-10-16T04:00:00Z'))).toBe(true)
    expect(POLICY_UPDATE.effectiveOnLabel).toBe(POLICY_UPDATE.postedOnLabel)
  })

  it('shows the new text from then on', () => {
    expect(livePolicyVersion(at('2026-10-15T12:00:00Z'))).toBe('current')
    expect(livePolicyVersion(at('2026-10-16T12:00:00Z'))).toBe('next')
    expect(livePolicyVersion(at('2026-11-03T12:00:00Z'))).toBe('next')
  })

  it('shows one "Last updated" date once posted and effective are the same day', () => {
    expect(nextVersionSubtitle(at('2026-10-16T12:00:00Z'))).toBe('Last updated: October 16, 2026')
  })
})

describe('the policy update notice email', () => {
  it('says the update has happened', () => {
    expect(policyUpdateNoticeSubject()).toBe("We've Updated Our Privacy Policy and Terms")
  })

  it('links all three live policies', async () => {
    const html = await render(PolicyUpdateNoticeEmail({ siteUrl: 'https://example.test' }))
    expect(html).toContain('href="https://example.test/privacy"')
    expect(html).toContain('href="https://example.test/terms"')
    expect(html).toContain('href="https://example.test/cookies"')
    expect(html).not.toContain('/upcoming')
  })

  it('says when it took effect and that nothing is needed', async () => {
    const html = await render(PolicyUpdateNoticeEmail({}))
    expect(html).toContain(POLICY_UPDATE.effectiveOnLabel)
    expect(html).toContain('need to do anything')
    expect(html).toContain('privacy@theblacqlist.com')
  })
})

describe('the fuller-import update (ticket 475)', () => {
  const start = new Date(IMPORT_UPDATE.effectiveAt).getTime()
  const DAY = 24 * 60 * 60 * 1000

  it('takes effect at midnight Eastern on the day it names', () => {
    expect(isImportUpdateInEffect(new Date(start - 1))).toBe(false)
    expect(isImportUpdateInEffect(new Date(start))).toBe(true)
    const day = (ms: number) =>
      new Date(ms).toLocaleDateString('en-US', {
        timeZone: 'America/New_York',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    expect(day(start)).toBe(IMPORT_UPDATE.effectiveOnLabel)
    expect(day(start - 1)).not.toBe(IMPORT_UPDATE.effectiveOnLabel)
  })

  it('says when it takes effect, then since when', () => {
    expect(importUpdateSubtitle(new Date(start - DAY))).toContain(`Takes effect: ${IMPORT_UPDATE.effectiveOnLabel}`)
    expect(importUpdateSubtitle(new Date(start + DAY))).toContain(`In effect since: ${IMPORT_UPDATE.effectiveOnLabel}`)
  })

  it('needs 14 full days between the email and the change', () => {
    expect(importNoticeStillInTime(new Date(start - 14 * DAY))).toBe(true)
    expect(importNoticeStillInTime(new Date(start - 14 * DAY + 1))).toBe(false)
  })

  it('leaves the October update alone', () => {
    expect(POLICY_UPDATE.effectiveOnLabel).toBe('October 16, 2026')
  })

  it('emails the date and links the upcoming pages, not the live ones', async () => {
    const html = await render(ImportPolicyNoticeEmail({ siteUrl: 'https://example.test' }))
    expect(importPolicyNoticeSubject()).toContain(IMPORT_UPDATE.effectiveOnLabel)
    expect(html).toContain(IMPORT_UPDATE.effectiveOnLabel)
    expect(html).toContain('href="https://example.test/privacy/upcoming"')
    expect(html).toContain('href="https://example.test/terms/upcoming"')
    expect(html).not.toContain('href="https://example.test/privacy"')
    expect(html).toContain('need to do anything')
  })

  it('covers shoppers too, and says which corrections already apply', async () => {
    const html = (await render(ImportPolicyNoticeEmail({}))).replace(/<!-- -->/g, '').replace(/\s+/g, ' ')
    expect(html).not.toContain('nothing changes for you')
    expect(html).toContain('your first name and last initial')
    expect(html).toContain('a ban ends any paid plan, with no refund')
    expect(html).toContain('Two Corrections That Already Apply')
    expect(html).toContain('Apart from those two corrections, the current versions apply until')
  })
})

describe('the policy notice send script', () => {
  const source = readFileSync(path.resolve(process.cwd(), 'scripts/ops/send-policy-notice.ts'), 'utf8')

  it('never prints an email address', () => {
    const printLines = source.split('\n').filter((l) => /console\.(log|error|warn|info)|fail\(/.test(l))
    for (const line of printLines) expect(line).not.toMatch(/\.email\b|recipient\b|\bto\b:/)
  })

  it('saves user ids, not addresses, to its progress file', () => {
    expect(source).toContain('sentIds.add(recipient.id)')
    expect(source).not.toMatch(/sentIds\.add\([^)]*email/)
  })

  it('refuses a send that would give less than the full notice', () => {
    expect(source).toContain('if (!inTime) fail(tooLate)')
    expect(source.indexOf('if (!inTime) fail(tooLate)')).toBeLessThan(source.indexOf('resend.emails.send'))
  })

  it('is a dry run unless --send and a matching --confirm are given', () => {
    expect(source).toContain("process.argv.includes('--send')")
    expect(source).toContain("argValue('confirm') !== String(remaining.length)")
  })
})
