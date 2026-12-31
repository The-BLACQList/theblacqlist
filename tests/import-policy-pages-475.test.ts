import { readFileSync } from 'node:fs'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 475: /privacy and /terms keep today's text until the update's date,
// the /upcoming pages show the new text until then, and both change over on it.

const redirect = vi.hoisted(() =>
  vi.fn((to: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { to })
  })
)
vi.mock('next/navigation', async (orig) => ({ ...(await orig<object>()), redirect }))

import PrivacyPage from '@/app/(public)/privacy/page'
import UpcomingPrivacyPage from '@/app/(public)/privacy/upcoming/page'
import TermsPage from '@/app/(public)/terms/page'
import UpcomingTermsPage from '@/app/(public)/terms/upcoming/page'
import { IMPORT_UPDATE, PRIVACY_PROVIDERS_UPDATE } from '@/lib/legal/policyUpdate'
import { AGGREGATE_MIN_TRANSACTIONS } from '@/lib/spend/aggregate-privacy'
import { TICKER_ROWS } from '@/lib/spend/collective-demo'

const start = new Date(IMPORT_UPDATE.effectiveAt).getTime()
const text = (el: ReactElement) =>
  renderToStaticMarkup(el).replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

// The two false statements corrected on posting, so on every version people can read.
const corrected = (privacy: string) => {
  expect(privacy).not.toContain('stored in anonymized form')
  expect(privacy).not.toContain('anonymized at the user level')
  expect(privacy).not.toContain('cannot be traced back to any individual')
  expect(privacy).toContain("If you're signed in, we link these to your account")
  expect(privacy).toContain(`only once ${AGGREGATE_MIN_TRANSACTIONS} or more separate purchases`)
  expect(privacy).toContain(`the newest counted receipts, up to ${TICKER_ROWS} at a time`)
  expect(privacy).toContain('could sometimes work out the amount of a single receipt')
  // Ticket 491, the second legal review: what already happens, so live on posting.
  expect(privacy).not.toContain('never sees your email address')
  expect(privacy).toContain('anything printed on the receipt may be visible in the photo')
  expect(privacy).toContain('delete it 12 months after the receipt is reviewed')
  expect(privacy).toContain("It doesn't stop account activity")
  expect(privacy).toContain('it may not use what we send to train its AI models')
  expect(privacy).toContain('What You Send When You Use a Feature')
  expect(privacy).toContain('You can unsubscribe with the link in any marketing email.')
}

// [page, what it says until the date, what it says from the date]
const dated: ['privacy' | 'terms', string, string][] = [
  ['privacy', 'for public display on the Circulation Map', 'for public display on The Collective'],
  ['privacy', 'used when paid features become available', 'Payment processing for paid plans'],
  ['privacy', 'will not be retroactively removed', 'ask us before you delete your account'],
  ['privacy', 'Send transactional emails you have requested', 'changes to our policies)'],
  ['terms', 'By submitting reviews, receipts, photos, or other content', 'Private Submissions'],
  ['terms', 'review, moderate, edit, or remove User Content', 'review, moderate, or remove User Content'],
  ['terms', 'Sections 5, 8, 9, 10, 12, and 13.', 'Sections 6, 9, 10, 11, 13 (for anything owed), and 14.'],
  ['terms', 'reviewed by our team for verification purposes', 'by our team and by the business you bought from'],
  ['terms', 'have been reviewed through our verification process', 'Neither badge is for sale.'],
  // Ticket 491
  ['privacy', 'separate purchases are behind it', 'made by 5 or more different people'],
  ['privacy', 'We will respond within 30 days', 'within the time the law requires'],
  ['terms', 'whether or not you authorized it', 'losses caused by a security failure on our side'],
  ['terms', 'hold majority ownership (≥51%)', 'together own at least 51% of it'],
  ['terms', 'doctored receipts', 'receipts changed to misrepresent a purchase'],
  ['terms', 'may terminate the accounts of repeat infringers', 'we end the accounts of repeat copyright infringers'],
  ['terms', 'for a breach of these Terms, no refund is due', 'make up the paid time you lost'],
]
// Lines with nothing in their place until the date.
const added: ['privacy' | 'terms', string][] = [
  ['privacy', 'The company that runs it is BLACQList, LLC. This Privacy Policy explains'],
  ['privacy', 'Documents you send to claim or verify a business are deleted 12 months'],
  ['privacy', 'Privacy Appeal'],
  ['privacy', 'While your receipt waits for review, the business you bought from can see the photo'],
  ['terms', 'The Platform is operated by BLACQList, LLC.'],
  ['terms', 'Open to every business.'],
  ['terms', 'you may use what you see only to check that purchase'],
  ['terms', 'A ban also ends any paid plan and stops future renewals (see Section 13.9).'],
  ['terms', 'Creators of any race.'],
  ['terms', 'We will ask for your separate permission'],
  ['terms', 'You may cover personal, financial, or other sensitive information'],
  ['terms', 'You authorize us and Stripe, our payment processor'],
]
const showsOld = (pages: Record<'privacy' | 'terms', string>) => {
  for (const [page, was, now] of dated) {
    expect(pages[page]).toContain(was)
    expect(pages[page]).not.toContain(now)
  }
  for (const [page, line] of added) expect(pages[page]).not.toContain(line)
}
const showsNew = (pages: Record<'privacy' | 'terms', string>) => {
  for (const [page, was, now] of dated) {
    expect(pages[page]).not.toContain(was)
    expect(pages[page]).toContain(now)
  }
  for (const [page, line] of added) expect(pages[page]).toContain(line)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  redirect.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('before the date', () => {
  beforeEach(() => {
    vi.setSystemTime(start - 1000)
  })

  it('keeps the current promise on the live pages, with a note', () => {
    const privacy = text(PrivacyPage())
    expect(privacy).toContain('We read the public page you give us once, when you ask.')
    expect(privacy).not.toContain('four more')
    expect(privacy).toContain(`updating our Privacy Policy on ${IMPORT_UPDATE.effectiveOnLabel}`)
    const terms = text(TermsPage())
    expect(terms).toContain('make that one request for you')
    expect(terms).not.toContain('four more')
    expect(terms).toContain(`updating our Terms of Service on ${IMPORT_UPDATE.effectiveOnLabel}`)
  })

  it('corrects the two false statements right away, with the date to match', () => {
    const live = text(PrivacyPage())
    corrected(live)
    corrected(text(UpcomingPrivacyPage()))
    expect(live).toContain(`Last updated: ${PRIVACY_PROVIDERS_UPDATE.postedOnLabel}`)
    // Posted together; a later correction (ticket 505) may move this date on, never back.
    expect(Date.parse(PRIVACY_PROVIDERS_UPDATE.postedOnLabel)).toBeGreaterThanOrEqual(
      Date.parse(IMPORT_UPDATE.postedOnLabel)
    )
  })

  it('holds every other wording change for the date', () => {
    showsOld({ privacy: text(PrivacyPage()), terms: text(TermsPage()) })
    showsNew({ privacy: text(UpcomingPrivacyPage()), terms: text(UpcomingTermsPage()) })
  })

  it('shows the new text at the upcoming pages', () => {
    const privacy = text(UpcomingPrivacyPage())
    expect(privacy).toContain('up to four more public pages')
    expect(privacy).toContain('What we keep for later:')
    expect(privacy).toContain(`Takes effect: ${IMPORT_UPDATE.effectiveOnLabel}`)
    expect(privacy).not.toContain('once, when you ask')
    expect(privacy).not.toContain('that public page when you ask')
    const terms = text(UpcomingTermsPage())
    expect(terms).toContain('up to four more public pages')
    expect(terms).not.toContain('that one request')
  })
})

describe('from the date', () => {
  beforeEach(() => {
    vi.setSystemTime(start)
  })

  it('shows the new text on the live pages, without the note', () => {
    for (const page of [text(PrivacyPage()), text(TermsPage())]) {
      expect(page).toContain('up to four more public pages')
      expect(page).toContain(`In effect since: ${IMPORT_UPDATE.effectiveOnLabel}`)
      expect(page).not.toContain('See what')
    }
  })

  it('shows every held change on the live pages', () => {
    const privacy = text(PrivacyPage())
    corrected(privacy)
    showsNew({ privacy, terms: text(TermsPage()) })
  })

  it('sends the upcoming pages to the live ones', () => {
    expect(() => UpcomingPrivacyPage()).toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenLastCalledWith('/privacy')
    expect(() => UpcomingTermsPage()).toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenLastCalledWith('/terms')
  })
})

// The founder left this out on 2026-12-24 until a lawyer approves the wording.
it('does not ask people to indemnify us', () => {
  expect(readFileSync('app/(public)/terms/TermsOfService.tsx', 'utf8').replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/indemnif/i)
})

it('names the same number of newest businesses on the How We Count page and in the policy', () => {
  const page = readFileSync('app/(public)/flow-map/methodology/page.tsx', 'utf8')
  expect(page).toContain('up to {TICKER_ROWS} at a time')
  expect(page).not.toContain('three newest')
})
