// =============================================================================
// Ticket 403: Page Strength counts buttons and Where to Find Us
// =============================================================================
// Founder 2026-12-18: "A Second Button" (only where the plan allows extras),
// "Where to Find Us" that fits how the business operates, and no Hours for
// Online Only or Ships Nationwide pages.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { computePageChecklist, type PlaceAndButtons } from '@/lib/ai/checklist'
import { FINISH_ITEMS } from '@/lib/listings/finishItems'
import { placeAndButtons } from '@/lib/listings/meterFacts'
import { sectionForItem, tileStatus, nextUp } from '@/lib/listings/sectionTiles'
import { importPercents, type ChecklistArgs } from '@/lib/import/importMeter'
import type { ImportRow } from '@/lib/import/ownerImport'
import type { ExtraButton } from '@/lib/listings/pageButtons'

const LISTING = {
  tagline: null,
  meta_title: null,
  meta_description: null,
  cover_image_path: null,
  logo_path: null,
  entity_type: 'business',
}
const PLACE: PlaceAndButtons = {
  locationType: 'physical',
  onMap: false,
  serviceArea: false,
  extraButtons: 0,
  locationCardShown: true,
}
const score = (place: Partial<PlaceAndButtons> | null, tier: string | null | undefined = 'starter', creator = false) =>
  computePageChecklist(
    { ...LISTING, entity_type: creator ? 'creator' : 'business' },
    null,
    0,
    0,
    0,
    tier,
    creator ? { nicheCount: 0, hasSample: false } : null,
    place ? { ...PLACE, ...place } : null
  )
const item = (place: Partial<PlaceAndButtons> | null, id: string, tier?: string | null) =>
  score(place, tier).items.find((i) => i.id === id)
const ids = (place: Partial<PlaceAndButtons> | null, tier?: string | null) => score(place, tier).items.map((i) => i.id)

describe('A Second Button', () => {
  it('passes with one extra button on a plan that has extras', () => {
    expect(item({ extraButtons: 0 }, 'extra_button', 'starter')?.passed).toBe(false)
    expect(item({ extraButtons: 1 }, 'extra_button', 'starter')?.passed).toBe(true)
    expect(item({ extraButtons: 1 }, 'extra_button', 'premium')?.passed).toBe(true)
  })

  it('is left out on Free, so a Free page can still reach 100%', () => {
    expect(ids({}, 'free')).not.toContain('extra_button')
    expect(ids({}, null)).not.toContain('extra_button')
  })

  it('counts only extras the plan shows', () => {
    const btn = (position: number): ExtraButton => ({ id: `b${position}`, type: 'shop', value: 'https://x.example', label_override: null, position })
    const base = { locationType: 'physical', serviceArea: null, onMap: false }
    expect(placeAndButtons({ ...base, tier: 'free', buttons: [btn(0), btn(1)] }, false).extraButtons).toBe(0)
    expect(placeAndButtons({ ...base, tier: 'starter', buttons: [btn(0), btn(1)] }, false).extraButtons).toBe(1)
    expect(placeAndButtons({ ...base, tier: 'growth', buttons: [btn(0), btn(1)] }, false).extraButtons).toBe(2)
  })

  it('sits right after the Main Button on the meter', () => {
    const list = ids({})
    expect(list[list.indexOf('cta') + 1]).toBe('extra_button')
  })
})

describe('Where to Find Us', () => {
  it('needs the address on the map for a Storefront or Storefront + Online', () => {
    for (const locationType of ['physical', 'hybrid']) {
      expect(item({ locationType, onMap: false }, 'where')?.passed).toBe(false)
      expect(item({ locationType, onMap: true }, 'where')?.passed).toBe(true)
    }
  })

  it('treats a page with no type saved as a Storefront (the column default)', () => {
    expect(item({ locationType: null, onMap: false }, 'where')?.passed).toBe(false)
  })

  it('needs the area for Comes to You, and only where its card is', () => {
    expect(item({ locationType: 'service_area', serviceArea: false }, 'service_area')?.passed).toBe(false)
    expect(item({ locationType: 'service_area', serviceArea: true }, 'service_area')?.passed).toBe(true)
    expect(ids({ locationType: 'service_area', locationCardShown: false })).not.toContain('service_area')
    expect(ids({ locationType: 'service_area' })).not.toContain('where')
  })

  it('passes on the answer alone for Online Only, Ships Nationwide and Mobile / Pop-Up', () => {
    for (const locationType of ['virtual', 'national', 'traveling']) {
      expect(item({ locationType, onMap: false }, 'where')?.passed).toBe(true)
    }
  })

  it('sits right after Phone or Website on the meter', () => {
    const list = ids({})
    expect(list[list.indexOf('contact') + 1]).toBe('where')
  })

  it('is not on creator pages', () => {
    const list = score({ locationType: 'physical' }, 'starter', true).items.map((i) => i.id)
    expect(list).not.toContain('where')
    expect(list).not.toContain('service_area')
    expect(list).toContain('extra_button')
  })

  it('leaves the meter as it was when the facts are not passed', () => {
    expect(ids(null)).not.toContain('where')
    expect(ids(null)).not.toContain('extra_button')
    expect(ids(null)).toContain('hours')
  })
})

describe('Hours', () => {
  it('drops for Online Only and Ships Nationwide, and stays for the rest', () => {
    expect(ids({ locationType: 'virtual' })).not.toContain('hours')
    expect(ids({ locationType: 'national' })).not.toContain('hours')
    for (const locationType of ['physical', 'hybrid', 'service_area', 'traveling']) {
      expect(ids({ locationType })).toContain('hours')
    }
  })
})

describe('labels, sections and Next Up', () => {
  it('reads in Title Case, under Where to Find Us', () => {
    expect(FINISH_ITEMS.extra_button?.label).toBe('A Second Button')
    expect(FINISH_ITEMS.where?.label).toBe('Where to Find Us')
    expect(FINISH_ITEMS.service_area?.label).toBe('Where to Find Us')
  })

  it('jumps to the card where each is filled', () => {
    expect(sectionForItem('extra_button')).toBe('contact')
    expect(sectionForItem('where')).toBe('contact')
    expect(sectionForItem('service_area')).toBe('where')
  })

  it('gives the Where to Find Us tile a status for Comes to You', () => {
    const items = score({ locationType: 'service_area' }).items
    expect(tileStatus('where', items)).toEqual({ kind: 'todo', missing: 1 })
    const done = score({ locationType: 'service_area', serviceArea: true }).items
    expect(tileStatus('where', done)).toEqual({ kind: 'done' })
  })

  it('puts the address before the Main Button in Next Up', () => {
    const items = score({ locationType: 'physical' }).items.filter((i) => ['where', 'cta', 'extra_button'].includes(i.id))
    expect(nextUp(items)?.item.id).toBe('where')
  })
})

describe('import meter', () => {
  const row = (key: string, pairs: [string, string][]): ImportRow => ({
    key,
    label: key,
    found: 'x',
    current: null,
    card: 'basics',
    pairs,
    defaultChecked: true,
    locked: null,
    note: null,
  })

  it('counts an imported street address as on the map', () => {
    const args: ChecklistArgs = [LISTING, null, 0, 0, 0, 'starter', null, { ...PLACE }]
    const rows = [row('address', [['address_line_1', '12 Peach St'], ['zip', '30303']])]
    const { before, after } = importPercents(args, { rows, ticked: new Set(['address']), photos: 0, cover: false })
    expect(after).toBeGreaterThan(before)
  })
})

describe('wiring', () => {
  const src = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

  it('the editor counts the area only where its card is on screen', () => {
    expect(src('components/listings/PageFinishView.tsx')).toContain("placeAndButtons(data, mode === 'edit' && !!whereSold)")
  })

  it('the owner Cue scores with the same facts', () => {
    expect(src('lib/ai/cue/owner/data.ts')).toContain("placeAndButtons(data, isFeatureEnabled('orderWhereSold'))")
  })

  it('loads how the business operates with the page', () => {
    expect(src('lib/listings/finishData.ts')).toMatch(/location_type, service_area_description/)
  })
})
