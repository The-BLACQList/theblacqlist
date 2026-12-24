import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { PrivacyPolicy } from '@/app/(public)/privacy/PrivacyPolicy'
import { importUpdateSubtitle, latestLabel } from '@/lib/legal/policyUpdate'

const LINE =
  'Send you optional emails you turn on, like the Weekly Edit, a weekly note about your business, new posts from places you saved, replies from a business, and plan reminders. They&#x27;re off until you turn them on, and every one has an unsubscribe link'
const RESEND = ', and the optional emails you turn on'
const html = (props: { importUpdate?: boolean; habitEmails?: boolean }) =>
  renderToStaticMarkup(createElement(PrivacyPolicy, { version: 'next', ...props }))

describe('the optional emails in the Privacy Policy', () => {
  it.each([false, true])('show only while the switch is on (importUpdate %s)', (importUpdate) => {
    const off = html({ importUpdate })
    expect(off).not.toContain('optional emails you turn on')
    const on = html({ importUpdate, habitEmails: true })
    expect(on).toContain(LINE)
    expect(on.split(RESEND)).toHaveLength(2)
  })

  it('read the switch on both pages', () => {
    for (const page of ['privacy', 'privacy/upcoming'])
      expect(
        readFileSync(path.resolve(process.cwd(), `app/(public)/${page}/page.tsx`), 'utf8')
      ).toContain("habitEmails={isFeatureEnabled('habits')}")
  })
})

describe('the date under the title', () => {
  it('is the newest part shown', () => {
    expect(latestLabel('December 24, 2026', 'January 5, 2027', 'December 5, 2026')).toBe(
      'January 5, 2027'
    )
    expect(importUpdateSubtitle(new Date('2027-02-01T12:00:00Z'), 'January 20, 2027')).toBe(
      'Last updated: January 20, 2027 · In effect since: January 12, 2027'
    )
  })
})
