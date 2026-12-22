// Ticket 395: Editor Section Tiles (founder pick B, 2026-12-18).

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ChecklistItem } from '@/lib/ai/checklist'
import { EDIT_TABS, type EditTab } from '@/lib/listings/editTabs'
import {
  comesWith,
  initialSection,
  nextSection,
  nextUp,
  sectionForItem,
  statusText,
  tilePeek,
  tileStatus,
  todayHours,
  type PeekInput,
} from '@/lib/listings/sectionTiles'
import type { WeeklyHours } from '@/types'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

const item = (id: string, passed: boolean): ChecklistItem => ({
  id,
  label: id,
  hint: '',
  category: 'recommended',
  weight: 1,
  passed,
})

const day = (open: string, close: string, closed = false) => ({ open, close, closed })
const HOURS: WeeklyHours = {
  monday: day('09:00', '17:00'),
  tuesday: day('09:00', '17:00'),
  wednesday: day('09:00', '17:00'),
  thursday: day('09:00', '17:00'),
  friday: day('10:00', '22:30'),
  saturday: day('09:00', '17:00'),
  sunday: day('09:00', '17:00', true),
}

const EMPTY: PeekInput = {
  name: '',
  tagline: null,
  phone: null,
  mainButton: null,
  hours: null,
  photoUrls: [],
  photoCount: 0,
  serviceCount: 0,
  address: null,
  city: null,
  socialCount: 0,
  linkCount: 0,
  faqCount: 0,
}

// 2026-12-18 is a Friday; 2026-12-20 a Sunday.
const FRIDAY = new Date(2026, 11, 18, 12, 0)
const SUNDAY = new Date(2026, 11, 20, 12, 0)

describe('tile status', () => {
  it('maps checklist items to their section', () => {
    expect(sectionForItem('hours')).toBe('contact')
    expect(sectionForItem('cta')).toBe('contact')
    expect(sectionForItem('cover')).toBe('media')
    expect(sectionForItem('meta_title')).toBe('more')
    expect(sectionForItem('founded_year')).toBe('basics')
    expect(sectionForItem('nope')).toBeNull()
  })

  it('counts what is left, says Done, or says nothing', () => {
    const items = [item('hours', false), item('cta', false), item('contact', true), item('cover', true)]
    expect(tileStatus('contact', items)).toEqual({ kind: 'todo', missing: 2 })
    expect(statusText(tileStatus('contact', items))).toBe('2 to Fill')
    expect(tileStatus('media', items)).toEqual({ kind: 'done' })
    expect(statusText(tileStatus('media', items))).toBe('✓ Done')
    expect(tileStatus('where', items)).toBeNull()
    expect(statusText(null)).toBeNull()
  })
})

describe('Next Up', () => {
  it('opens the first section with something missing, in tile order', () => {
    const items = [item('meta_title', false), item('hours', false), item('tagline', true)]
    expect(nextUp(items)).toMatchObject({ section: 'contact', item: { id: 'hours' } })
  })

  it('takes the first card within a section', () => {
    // Contact & Buttons: contact, hours, main-button.
    const items = [item('cta', false), item('hours', false)]
    expect(nextUp(items)?.item.id).toBe('hours')
  })

  it('is null when nothing is missing, or only in a hidden section', () => {
    expect(nextUp([item('hours', true)])).toBeNull()
    const noContact = EDIT_TABS.filter((t) => t.id !== 'contact')
    expect(nextUp([item('hours', false)], noContact)).toBeNull()
  })
})

describe('opening a section', () => {
  it('shows the tiles by default', () => {
    expect(initialSection(undefined)).toBeNull()
    expect(initialSection('nope', 'also-nope')).toBeNull()
  })

  it('reads ?section=, then the old ?tab=', () => {
    expect(initialSection('media')).toBe('media')
    expect(initialSection(undefined, 'services')).toBe('services')
    expect(initialSection('where', 'services')).toBe('where')
    expect(initialSection(['social', 'more'])).toBe('social')
  })

  it('lets a card link win', () => {
    expect(initialSection('media', 'services', '#hours')).toBe('contact')
  })

  it('Next follows the tile order and skips hidden sections', () => {
    const shown: EditTab[] = EDIT_TABS.filter((t) => t.id !== 'where')
    expect(nextSection('basics', shown)?.id).toBe('contact')
    expect(nextSection('services', shown)?.id).toBe('social')
    expect(nextSection('more', shown)).toBeNull()
  })
})

describe('peeks', () => {
  const full: PeekInput = {
    name: 'Ruth’s Kitchen',
    tagline: 'Soul food since 1982',
    phone: '(555) 010-2000',
    mainButton: 'Order Online',
    hours: HOURS,
    photoUrls: ['a', 'b', 'c', 'd'],
    photoCount: 4,
    serviceCount: 1,
    address: '12 Main St',
    city: 'Atlanta, GA',
    socialCount: 2,
    linkCount: 1,
    faqCount: 3,
  }

  it('shows each section’s peek', () => {
    expect(tilePeek('basics', full, FRIDAY).lines).toEqual(['Ruth’s Kitchen', 'Soul food since 1982'])
    expect(tilePeek('contact', full, FRIDAY).lines).toEqual([
      '(555) 010-2000',
      'Order Online',
      'Today 10:00 AM–10:30 PM',
    ])
    expect(tilePeek('media', full, FRIDAY)).toEqual({ lines: ['4 Photos'], thumbs: ['a', 'b', 'c'] })
    expect(tilePeek('services', full).lines).toEqual(['1 Service'])
    expect(tilePeek('where', full).lines).toEqual(['12 Main St'])
    expect(tilePeek('where', { ...full, address: ' ' }).lines).toEqual(['Atlanta, GA'])
    expect(tilePeek('social', full).lines).toEqual(['3 Links'])
    expect(tilePeek('more', full).lines).toEqual(['3 Questions'])
  })

  it('is empty when nothing is set', () => {
    for (const t of EDIT_TABS) expect(tilePeek(t.id, EMPTY, FRIDAY)).toEqual({ lines: [], thumbs: [] })
  })

  it('reads today’s hours', () => {
    expect(todayHours(HOURS, SUNDAY)).toBe('Closed Today')
    expect(todayHours(null, FRIDAY)).toBeNull()
  })
})

describe('Comes with {plan}', () => {
  const base = {
    socialsLocked: false,
    socialsPlan: null,
    photosFull: false,
    faqsFull: false,
    morePlan: null,
    heldWaiting: [],
  }

  it('marks a locked or full section when a plan is for sale', () => {
    expect(comesWith({ ...base, socialsLocked: true, socialsPlan: 'Starter' })).toEqual({ social: 'Starter' })
    expect(comesWith({ ...base, photosFull: true, faqsFull: true, morePlan: 'Growth' })).toEqual({
      media: 'Growth',
      more: 'Growth',
    })
  })

  it('says nothing when no plan is for sale', () => {
    expect(comesWith({ ...base, socialsLocked: true, photosFull: true, faqsFull: true })).toEqual({})
  })

  it('marks the sections where kept finds wait', () => {
    expect(
      comesWith({ ...base, morePlan: 'Starter', socialsPlan: 'Starter', heldWaiting: ['photo', 'about_full', 'social'] })
    ).toEqual({ media: 'Starter', basics: 'Starter', social: 'Starter' })
  })
})

describe('wiring', () => {
  const view = read('components/listings/PageFinishView.tsx')
  const page = read('app/dashboard/pages/[entityId]/edit/page.tsx')

  it('is behind FEATURE_EDIT_SECTION_TILES, on in Preview and off in prod', () => {
    const env = read('lib/env.ts')
    expect(env).toContain("editSectionTiles: 'FEATURE_EDIT_SECTION_TILES'")
    const closed = env.slice(env.indexOf('const CLOSED_BY_DEFAULT'), env.indexOf('])', env.indexOf('const CLOSED_BY_DEFAULT')))
    expect(closed).not.toContain('editSectionTiles')
    expect(page).toContain("sectionTiles={isFeatureEnabled('editSectionTiles')}")
    expect(page).toContain('initialSection={initialSection(section, tab)}')
  })

  it('keeps the tabs when the flag is off', () => {
    expect(view).toMatch(/const tiles = mode === 'edit' && sectionTiles/)
    expect(view).toMatch(/const body = tiles \? \(/)
    expect(view).toContain('<EditTabs active={openTab}')
  })

  it('keeps every section mounted, and opens one from the tiles with Back to return', () => {
    expect(view).toMatch(/hidden=\{t\.id !== openSectionId\}/)
    expect(view).toContain('window.history.pushState')
    expect(view).toContain("addEventListener('popstate'")
  })

  it('links, the meter and a failed save open the right section', () => {
    expect(view).toMatch(/if \(tiles\) setSection\(next\)/)
    expect(view).toMatch(/flushSync\(\(\) => setSection\(next\)\)/)
    expect(view).toMatch(/goToSection\(upNext\.item\.id, reveal\)/)
  })

  it('uses Title Case on the new copy', () => {
    const tiles = read('components/listings/finish/SectionTiles.tsx')
    for (const copy of ['All Sections', 'Next Up: ', 'Your Page, Section by Section', 'Comes with {plan}']) {
      expect(tiles).toContain(copy)
    }
    expect(tiles).not.toMatch(/[^e] BLACQList/)
  })
})
