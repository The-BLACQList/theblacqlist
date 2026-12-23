// =============================================================================
// Ticket 449: Finish Your Page and Add an Event in the signed-in look
// =============================================================================
// The two owner pages outside the account and dashboard frames. Read from
// source: both pages load a session, and vitest runs in node.
// =============================================================================

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p: string) => readFileSync(p, 'utf8')
const FINISH = 'app/add-business/finish/[listingId]/page.tsx'
const EVENT = 'app/add-event/page.tsx'

describe('449 the two pages', () => {
  it.each([
    [FINISH, 'Finish Your Page'],
    [EVENT, 'Add an Event'],
  ])('%s has the cool ground and the kit header', (file, title) => {
    const src = read(file)
    expect(src).toContain('<main data-signed-in=""')
    expect(src).toContain('bg-[#F4F4F7]')
    expect(src).toMatch(new RegExp(`<PageHeader[^>]*title="${title}"`, 's'))
    expect(src).not.toMatch(/bg-pale-lavender|text-amber-gold|bg-amber-gold/)
  })
})

describe('449 the shared pieces', () => {
  it('carry one look, wherever they show', () => {
    for (const file of [
      'components/ai/ItemWriteHelp.tsx',
      'components/listings/LivePagePreview.tsx',
    ]) {
      expect(read(file)).not.toContain('look-new:')
    }
  })

  it('has no text under 12px in the page preview', () => {
    expect(read('components/listings/LivePagePreview.tsx')).not.toMatch(/text-\[1[01]px\]/)
  })
})

describe('449 the editor fields', () => {
  const hours = read('components/dashboard/HoursSection.tsx')

  it('gives the hours a line of their own on phones, so AM and PM show', () => {
    expect(hours).toContain('flex-wrap')
    expect(hours).toContain('sm:w-auto')
    // 469: under 390px each time has its own line, named Opens and Closes.
    expect(hours).toContain('max-[390px]:grid-cols-[3.25rem_1fr]')
    expect(hours).toMatch(/max-\[390px\]:block">\s*Opens\s*</)
    expect(hours).toMatch(/max-\[390px\]:block">\s*Closes\s*</)
    // 16px text needs more than 128px to show AM and PM.
    expect(hours.match(/sm:w-36/g)).toHaveLength(2)
    expect(hours.match(/min-h-11 min-w-0 flex-1/g)).toHaveLength(2)
  })

  it('keeps the year, link type, logo and draft controls at 44px', () => {
    expect(read('components/dashboard/FactsSection.tsx')).toContain('block h-11 w-32')
    expect(read('components/dashboard/LinksSection.tsx')).not.toContain('"h-10 ')
    expect(read('components/dashboard/LogoPanel.tsx')).not.toContain('h-8 items-center')
    expect(read('components/listings/finish/OnboardingDrafts.tsx')).toContain("'min-h-11 w-full")
    expect(read('components/listings/finish/FoundServices.tsx')).toContain('inline-flex min-h-11 items-center font-semibold')
  })
})
