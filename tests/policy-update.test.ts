import { existsSync, readFileSync } from 'fs'
import path from 'path'

import { render } from '@react-email/components'
import { parse } from 'node-html-parser'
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
    expect(importPolicyNoticeSubject()).toBe(
      'Important Updates to The BLACQList’s Privacy Policy and Terms of Service'
    )
    expect(html).toContain(`changing on ${IMPORT_UPDATE.effectiveOnLabel}`)
    expect(html).toContain(IMPORT_UPDATE.effectiveOnLabel)
    expect(html).toContain('href="https://example.test/privacy/upcoming"')
    expect(html).toContain('href="https://example.test/terms/upcoming"')
    expect(html).not.toContain('href="https://example.test/privacy"')
    expect(html).toContain('No action is required')
  })

  it('covers shoppers too, and says which corrections already apply', async () => {
    const html = (await render(ImportPolicyNoticeEmail({}))).replace(/<!-- -->/g, '').replace(/\s+/g, ' ')
    expect(html).not.toContain('nothing changes for you')
    expect(html).toContain('your first name and last initial')
    expect(html).toContain('the corrections are already in effect')
    expect(html).toContain('With the exception of the corrections described above, our current policies remain in effect')
  })

  it('says what the updated policies say, not what the old ones did (ticket 491)', async () => {
    const html = (await render(ImportPolicyNoticeEmail({}))).replace(/<!-- -->/g, '').replace(/\s+/g, ' ')
    expect(html).toContain('It is no longer perpetual')
    expect(html).toContain('amounts already paid are not refunded, except where the law requires otherwise')
    expect(html).toContain('standard subscription prices are the same for every business')
    expect(html).toContain('Leave the business name, date, and total visible')
    expect(html).toContain('remove the Page owner’s name')
    for (const old of ['existing content license', 'two statements', 'two corrections', 'personal names', 'effective immediately', 'without a refund']) {
      expect(html).not.toContain(old)
    }
  })
})

describe('the policy notice in the new email look (ticket 490)', () => {
  const load = async () => {
    const html = (await render(ImportPolicyNoticeEmail({ siteUrl: 'https://example.test' })))
      .replace(/<!-- -->/g, '')
      .replace(/\s+/g, ' ')
    return { html, root: parse(html) }
  }

  it('has real headings, so a screen reader can jump between sections', async () => {
    const { root } = await load()
    const text = (tag: string) => root.querySelectorAll(tag).map((h) => h.text.trim())
    expect(text('h1')).toEqual(['Updates to Our Privacy Policy and Terms of Service'])
    expect(text('h2')).toEqual([
      'Updates for All Members',
      'Updates for Business Owners',
      'Corrections to Our Current Privacy Policy',
      'Review the Updated Policies',
      'What This Means for You',
    ])
    expect(text('h3')).toHaveLength(14)
    expect(text('h3').slice(-5)).toEqual([
      'How We Record Your Activity',
      'Community Spending Totals',
      'Receipt Photos',
      'Search and Voyage AI',
      'Additional Information We Collect',
    ])
    for (const title of text('h3')) expect(title).not.toMatch(/\.$/)
  })

  it('gives each document its own button', async () => {
    const { root } = await load()
    const buttons = root.querySelectorAll('a.btn').map((a) => [a.text.trim(), a.getAttribute('href')])
    expect(buttons.map(([label]) => label)).toEqual([
      expect.stringContaining('Read the Updated Privacy Policy'),
      expect.stringContaining('Read the Updated Terms of Service'),
    ])
    expect(buttons.map(([, href]) => href)).toEqual([
      'https://example.test/privacy/upcoming',
      'https://example.test/terms/upcoming',
    ])
  })

  it('links both documents at the top too, since the buttons come last', async () => {
    const { root } = await load()
    const links = root.querySelector('h1')?.nextElementSibling?.querySelectorAll('a') ?? []
    expect(links.map((a) => [a.text.trim(), a.getAttribute('href')])).toEqual([
      ['Privacy Policy', 'https://example.test/privacy/upcoming'],
      ['Terms of Service', 'https://example.test/terms/upcoming'],
    ])
  })

  it('shows our logo, named for anyone who has pictures off, and no other picture', async () => {
    const { root } = await load()
    const images = root.querySelectorAll('img')
    expect(images).toHaveLength(1)
    expect(images[0]?.getAttribute('alt')).toBe('The BLACQList')
    expect(images[0]?.getAttribute('src')).toBe('https://example.test/brand/blacqlist-lockup-email.png')
    expect(existsSync(path.resolve(process.cwd(), 'public/brand/blacqlist-lockup-email.png'))).toBe(true)
  })

  it('loads nothing from another company, and carries no tracking tags', async () => {
    const { html } = await load()
    const urls = [...html.matchAll(/https?:\/\/[^"')\s]+/g)].map((m) => m[0]).filter((u) => !u.includes('w3.org'))
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) expect(url).toMatch(/^https:\/\/example\.test/)
    expect(html).not.toContain('utm_')
  })

  it('serves the same font files the site uses', () => {
    for (const file of ['jost-latin-wght.woff2', 'inter-latin-wght.woff2']) {
      const [mail, site] = ['public/fonts/email', 'app/fonts'].map((dir) =>
        readFileSync(path.resolve(process.cwd(), dir, file))
      )
      expect(mail!.equals(site!)).toBe(true)
    }
  })

  it('drops the pale gray, and stays under the size where Gmail cuts an email off', async () => {
    const { html } = await load()
    expect(html.toUpperCase()).not.toContain('#9B9B9B')
    expect(Buffer.byteLength(html)).toBeLessThan(100_000)
  })
})

describe('the policy notice send script', () => {
  const source = readFileSync(path.resolve(process.cwd(), 'scripts/ops/send-policy-notice.ts'), 'utf8')

  it('sends a test to one typed address, without the list and without marking anyone as sent', () => {
    const test = source.slice(source.indexOf('async function sendTest'), source.indexOf('async function main'))
    expect(test).toContain("process.argv.includes('--send')")
    expect(test).not.toMatch(/listRecipients|sentIds|writeSentIds|error\.message/)
    expect(test).not.toMatch(/(console\.log|fail)\([^)]*address\}/)
    const main = source.slice(source.indexOf('async function main'))
    expect(main.indexOf("process.argv.includes('--test')")).toBeLessThan(main.indexOf('listRecipients'))
  })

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
