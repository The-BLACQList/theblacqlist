// Ticket 371 (friction review F3): small fixes that keep owners and shoppers
// moving.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { withWebsiteScheme } from '@/lib/listings/websiteUrl'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('withWebsiteScheme', () => {
  it('adds https:// to a bare address', () => {
    expect(withWebsiteScheme('glowsalon.com')).toBe('https://glowsalon.com')
    expect(withWebsiteScheme('www.glowsalon.com/about')).toBe('https://www.glowsalon.com/about')
  })

  it('leaves addresses with a scheme alone, so each form still decides', () => {
    expect(withWebsiteScheme('https://glowsalon.com')).toBe('https://glowsalon.com')
    expect(withWebsiteScheme('http://glowsalon.com')).toBe('http://glowsalon.com')
    expect(withWebsiteScheme('ftp://glowsalon.com')).toBe('ftp://glowsalon.com')
  })

  it('leaves things that are not web addresses alone', () => {
    expect(withWebsiteScheme('not a site')).toBe('not a site')
    expect(withWebsiteScheme('localhost')).toBe('localhost')
    expect(withWebsiteScheme('hello@glowsalon.com')).toBe('hello@glowsalon.com')
    expect(withWebsiteScheme('')).toBe('')
    expect(withWebsiteScheme(null)).toBeNull()
    expect(withWebsiteScheme(undefined)).toBeUndefined()
  })

  it('runs in every owner save path', () => {
    for (const p of [
      'lib/actions/dashboard/updateListingContent.ts',
      'lib/actions/listings/createListing.ts',
      'lib/actions/listings/submitListing.ts',
    ]) {
      expect(read(p)).toContain("withWebsiteScheme(formData.get('website_url')")
    }
  })
})

describe('copy and links', () => {
  it('sends a new page to the dashboard after Send for Review', () => {
    const page = read('app/add-business/submitted/page.tsx')
    expect(page).toContain('href="/dashboard"')
    expect(page).toContain('Keep Building Your Page')
  })

  it('names the real Save button on the Saved page', () => {
    const view = read('components/signed-in/member/SavedView.tsx')
    expect(view).not.toContain('heart icon')
    expect(view).toContain('Tap Save on any place')
  })

  it("does not blame Cue's limit on this minute", () => {
    expect(read('components/assistant/AssistantAnswer.tsx')).not.toContain('this minute')
  })

  it('points a rejected claim back to /claim', () => {
    const email = read('lib/email/templates/claim-rejected.tsx')
    expect(email).toContain('${siteUrl}/claim`')
    expect(email).not.toContain('${siteUrl}/for-business`')
  })

  it('shows the status chip in words on the editor', () => {
    expect(read('app/dashboard/pages/[entityId]/edit/page.tsx')).toContain('<EditHeader')
    const header = read('components/signed-in/owner/EditHeader.tsx')
    expect(header).not.toMatch(/^\s+\{page\.status\}$/m)
    expect(header).toContain('label={statusLabel(page.status)}')
  })
})
