import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { guideLabel } from '@/lib/editorial/guide-label'

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('guideLabel (321)', () => {
  it('says City Guide only for a guide about a city', () => {
    expect(guideLabel('Atlanta')).toBe('City Guide')
  })

  it('says Guide when there is no city', () => {
    expect(guideLabel(null)).toBe('Guide')
    expect(guideLabel(undefined)).toBe('Guide')
    expect(guideLabel('')).toBe('Guide')
    expect(guideLabel('   ')).toBe('Guide')
  })
})

describe('guides wording (321)', () => {
  it('the guide page uses the label, not a fixed "City Guide"', () => {
    const page = read('app/(public)/guides/[slug]/page.tsx')
    expect(page).toContain('guideLabel(guide.city)')
    expect(page).not.toMatch(/>\s*City Guide\s*</)
    expect(page).not.toContain('A city guide to')
  })

  it('/guides, the home rail and the footer say "Guides"', () => {
    const index = read('app/(public)/guides/(index)/page.tsx')
    expect(index).toContain("title: 'Guides | The BLACQList'")
    expect(index).toContain(
      'Guides to finding, reviewing and running Black-owned businesses across the US.'
    )
    expect(index).not.toMatch(/City Guides|in cities across/)

    const rail = read('components/home/EditorialRail.tsx')
    expect(rail).toContain('More Stories &amp; Guides')
    expect(rail).toContain('BLACQLight stories and guides, horizontally scrollable')

    const footer = read('components/nav/public-footer.tsx')
    expect(footer).toContain("{ label: 'Guides', href: '/guides', active: true }")
  })
})
