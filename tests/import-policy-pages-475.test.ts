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
import { IMPORT_UPDATE } from '@/lib/legal/policyUpdate'

const start = new Date(IMPORT_UPDATE.effectiveAt).getTime()
const text = (el: ReactElement) =>
  renderToStaticMarkup(el).replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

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

  it('sends the upcoming pages to the live ones', () => {
    expect(() => UpcomingPrivacyPage()).toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenLastCalledWith('/privacy')
    expect(() => UpcomingTermsPage()).toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenLastCalledWith('/terms')
  })
})
