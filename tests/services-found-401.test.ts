// Ticket 401: Services Found, Not Typed.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { SiteFillService } from '@/lib/ai/siteFill'
import { newFoundServices, serviceIsNew } from '@/lib/import/fillRows'
import { IMPORT_SURFACES } from '@/lib/import/importEvents'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const svc = (name: string): SiteFillService => ({ name, description: null, priceDisplay: null })

describe('newFoundServices', () => {
  it('drops names the page already has, ignoring case and spacing', () => {
    const found = [svc('Silk Press'), svc('  trim  '), svc('Wash & Set')]
    expect(newFoundServices(found, ['silk press', 'Trim']).map((s) => s.name)).toEqual(['Wash & Set'])
  })

  it('keeps site order', () => {
    const found = [svc('C'), svc('A'), svc('B')]
    expect(newFoundServices(found, []).map((s) => s.name)).toEqual(['C', 'A', 'B'])
  })

  it('handles nothing found and nothing on the page', () => {
    expect(newFoundServices([], ['Trim'])).toEqual([])
    expect(serviceIsNew('Trim', [])).toBe(true)
  })
})

describe('findMyServicesAction', () => {
  const action = src('lib/actions/dashboard/siteImport.ts')
  const start = action.indexOf('export async function findMyServicesAction')
  const body = action.slice(start, action.indexOf('\n}\n', start))

  it('is off unless FEATURE_IMPORT_FULL_FILL is on', () => {
    expect(body).toMatch(/if \(!isFeatureEnabled\('importFullFill'\)\) return \{ ok: false, reason: 'off' \}/)
  })

  it("reads the page's saved website, not one the owner types", () => {
    expect(body).toContain(".from('listing_details_business')")
    expect(body).toContain(".select('website_url')")
    expect(body).toContain("reason: 'no_site'")
    expect(body).not.toMatch(/input\.url|formData/)
  })

  it('only returns services the page does not have', () => {
    expect(body).toContain('newFoundServices(fill?.services ?? [], haveNames)')
  })

  it('reports on its own surface', () => {
    expect(IMPORT_SURFACES).toContain('services')
  })
})

describe('FoundServices card', () => {
  const card = src('components/listings/finish/FoundServices.tsx')
  const view = src('components/listings/PageFinishView.tsx')

  it('shows only with the flag, no services and a saved website', () => {
    expect(view).toContain(
      'const findOnSite = findServices && data.services.length === 0 && !!d?.website_url?.trim()'
    )
    for (const p of ['app/dashboard/pages/[entityId]/edit/page.tsx', 'app/add-business/finish/[listingId]/page.tsx']) {
      expect(src(p)).toContain("findServices={isFeatureEnabled('importFullFill')}")
    }
  })

  it('adds each ticked service with the existing action, in site order', () => {
    expect(card).toContain('for (const [i, s] of phase.services.entries())')
    expect(card).toContain('if (!ticked.has(i)) continue')
    expect(card).toContain('await addServiceAction(null, fd)')
  })

  it('keeps the owner form one tap away', () => {
    expect(card).toContain('Add One Yourself')
    expect(card).toContain('{ownOpen && form}')
  })

  it('wraps every localStorage touch in try/catch', () => {
    const uses = card.split('window.localStorage').length - 1
    expect(uses).toBeGreaterThan(0)
    for (const fn of ['function readCacheRaw', 'function writeCache']) {
      const start = card.indexOf(fn)
      const block = card.slice(start, card.indexOf('\n}\n', start))
      expect(block).toContain('try {')
      expect(block).toContain('catch')
    }
  })

  it('never says bare BLACQList', () => {
    expect(card).not.toMatch(/(?<!The )BLACQList/)
  })
})

describe('meter', () => {
  const view = src('components/listings/PageFinishView.tsx')

  it('points at found services but still counts only added ones', () => {
    expect(view).toContain('We found ${waitingServices} on your site. Add them in one tap.')
    expect(view).toContain('<StrengthMeter checklist={meterChecklist}')
    // The service item still passes only on a saved service.
    expect(src('lib/ai/checklist.ts')).toMatch(/serviceCount > 0/)
  })
})
