import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 392: Fill Your Page from Your Website.

const h = vi.hoisted(() => ({ tracked: [] as Array<Record<string, unknown>> }))
vi.mock('@/lib/analytics/client', () => ({
  track: (e: Record<string, unknown>) => {
    h.tracked.push(e)
  },
}))

const { FillCard, closeFillCard, fillCardClosed, importDoors } = await import('@/components/listings/finish/FillCard')
const { trackSiteImport } = await import('@/lib/analytics/siteImport')

const read = (p: string) => readFileSync(p, 'utf8')
const ID = '33333333-3333-4333-8333-333333333333'

const page = {
  mode: 'edit' as 'new' | 'edit',
  fillCard: true,
  cardOpen: true,
  percent: 40,
  entityType: 'business',
}

describe('importDoors', () => {
  it('flag on: the card and the bar on the edit page', () => {
    expect(importDoors(page)).toEqual({ card: true, bar: true })
  })

  it('flag off: only the bar on the edit page, nothing on a new page', () => {
    expect(importDoors({ ...page, fillCard: false })).toEqual({ card: false, bar: true })
    expect(importDoors({ ...page, mode: 'new', fillCard: false })).toEqual({ card: false, bar: false })
  })

  it('Not Now closes the card and keeps the bar', () => {
    expect(importDoors({ ...page, cardOpen: false })).toEqual({ card: false, bar: true })
    expect(importDoors({ ...page, mode: 'new', cardOpen: false })).toEqual({ card: false, bar: true })
  })

  it('a new page shows the card alone until it closes', () => {
    expect(importDoors({ ...page, mode: 'new' })).toEqual({ card: true, bar: false })
  })

  it('no card on a full page, or an event or job', () => {
    expect(importDoors({ ...page, percent: 100 }).card).toBe(false)
    expect(importDoors({ ...page, entityType: 'event' }).card).toBe(false)
    expect(importDoors({ ...page, entityType: 'job' }).card).toBe(false)
    expect(importDoors({ ...page, entityType: 'creator' }).card).toBe(true)
    // 394: every other page type gets the card too.
    for (const entityType of ['restaurant', 'creative', 'professional', 'vendor', 'service_provider']) {
      expect(importDoors({ ...page, entityType }).card).toBe(true)
    }
  })
})

describe('closing the card', () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      dispatchEvent: () => true,
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is remembered per page', () => {
    expect(fillCardClosed(ID)).toBe(false)
    closeFillCard(ID, 'not_now')
    expect(fillCardClosed(ID)).toBe(true)
    expect(fillCardClosed('another-page')).toBe(false)
  })

  it('still works when storage throws', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('blocked')
        },
        setItem: () => {
          throw new Error('blocked')
        },
      },
      dispatchEvent: () => true,
    })
    expect(() => closeFillCard(ID, 'imported')).not.toThrow()
    expect(fillCardClosed(ID)).toBe(false)
  })
})

describe('FillCard', () => {
  const html = renderToStaticMarkup(
    createElement(FillCard, { listingId: ID, percent: 42, surface: 'edit', onFill: () => undefined })
  )

  it('says the agreed words', () => {
    expect(html).toContain('Fill Your Page from Your Website')
    expect(html).toContain('Your page is 42% done. Paste your link and we&#x27;ll fill in the rest. You pick what stays.')
    expect(html).toContain('Fill In My Page')
    expect(html).toContain('Not Now')
  })

  it('counts the card with its trigger, never an address', () => {
    h.tracked = []
    trackSiteImport('skipped', 'finish', ID, 'card')
    expect(h.tracked).toEqual([
      {
        event_name: 'site_import_skipped',
        entity_type: 'listing',
        entity_id: ID,
        properties: { surface: 'finish', trigger: 'card' },
      },
    ])
  })
})

describe('wiring', () => {
  const view = read('components/listings/PageFinishView.tsx')

  it('puts the card above the strength meter', () => {
    const card = view.indexOf('<FillCard')
    const meter = view.indexOf('<StrengthMeter')
    expect(card).toBeGreaterThan(-1)
    expect(card).toBeLessThan(meter)
  })

  it('opens one sheet from the card, the bar and ?fill=1', () => {
    expect(view.match(/<ImportSheet\b/g)).toHaveLength(1)
    expect(view).toContain("onFill={() => openSheet('card')}")
    expect(view).toContain("onOpen={() => openSheet('bar')}")
    expect(view).toMatch(/open: openImport && mode === 'edit'/)
    expect(view).toContain("onImported={() => closeFillCard(data.id, 'imported')}")
  })

  it('?fill=1 opens the sheet with the flag on or off', () => {
    const edit = read('app/dashboard/pages/[entityId]/edit/page.tsx')
    expect(edit).toContain("openImport={fill === '1'}")
    expect(edit).toContain("fillCard={isFeatureEnabled('fillFromSite')}")
  })

  it('the finish page skips the card when step 0 was used', () => {
    const finish = read('app/add-business/finish/[listingId]/page.tsx')
    expect(finish).toMatch(/isFeatureEnabled\('fillFromSite'\) && data\.status === 'draft' && site !== '1'/)
    expect(read('app/add-business/_components/quick-start/QuickStart.tsx')).toContain("if (site) params.set('site', '1')")
  })
})
