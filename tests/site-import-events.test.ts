import { describe, expect, it } from 'vitest'

import { VALID_EVENT_NAMES, SERVER_ONLY_EVENTS, ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { importOutcome, importSurface } from '@/lib/import/importEvents'

// Ticket 390: website import events. Where it was used and how it ended,
// never the address.

describe('importSurface', () => {
  it('keeps a known surface', () => {
    expect(importSurface('finish', 'edit')).toBe('finish')
    expect(importSurface('step0', 'edit')).toBe('step0')
  })

  it('falls back on anything else', () => {
    expect(importSurface('https://glowsalon.com', 'edit')).toBe('edit')
    expect(importSurface(undefined, 'edit')).toBe('edit')
    expect(importSurface(3, 'step0')).toBe('step0')
  })
})

describe('importOutcome', () => {
  it('names a good read succeeded with only the surface', () => {
    expect(importOutcome('edit', { ok: true })).toEqual({
      event_name: 'site_import_succeeded',
      properties: { surface: 'edit' },
    })
  })

  it('names a failed read with its reason', () => {
    expect(importOutcome('finish', { ok: false, reason: 'robots' })).toEqual({
      event_name: 'site_import_failed',
      properties: { surface: 'finish', reason: 'robots' },
    })
  })
})

describe('event names', () => {
  it('lets the browser send shown, started and skipped', () => {
    for (const name of ['site_import_shown', 'site_import_started', 'site_import_skipped']) {
      expect(VALID_EVENT_NAMES.has(name)).toBe(true)
    }
  })

  it('keeps succeeded and failed server-only', () => {
    expect(Object.values(SERVER_ONLY_EVENTS)).toEqual(
      expect.arrayContaining(['site_import_succeeded', 'site_import_failed'])
    )
    expect(Object.values(ANALYTICS_EVENTS)).not.toContain('site_import_succeeded')
    expect(VALID_EVENT_NAMES.has('site_import_failed')).toBe(false)
  })
})
