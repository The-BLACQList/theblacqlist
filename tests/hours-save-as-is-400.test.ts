// Ticket 400: sample hours can be saved as they are. The Save bar saves only
// cards that changed, so a starting week that already matches the owner's
// never saved and nothing on the page offered to (founder, 2026-12-18).

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildDefault, hoursUnsaved } from '@/lib/listings/hoursDraft'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('hours save as they are (400)', () => {
  const save = read('components/listings/finish/ProfileSave.tsx')
  const hours = read('components/dashboard/HoursSection.tsx')

  it('lets one card save even when nothing in it changed', () => {
    expect(save).toContain("saveOne: (id: string) => Promise<boolean>")
    // saveAll and saveOne share one run, so the bar's Saving and Saved work for both.
    expect(save).toContain('runSave(dirtyEntries, opts)')
    expect(save).toMatch(/const saveOne = useCallback<Api\['saveOne'\]>\(\s*\(id\) =>\s*runSave\(/)
    expect(save).toContain('const entry = entries.current.get(id)')
    // A saved card takes a fresh snapshot, so the bar then has nothing to save.
    expect(save).toContain('if (ok) entry.snapshot = sent')
    expect(save).toContain('saveNow: () => void api.saveOne(id),')
  })

  it('offers Save These Hours only while the hours are samples, inside the editor', () => {
    expect(hours).toContain('{unsaved && saveNow && (')
    expect(hours).toContain('onClick={saveNow}')
    expect(hours).toContain('Save These Hours')
    expect(hours).toContain('Change them to yours, or save them as they are.')
  })

  it('still knows sample hours from saved ones', () => {
    expect(hoursUnsaved(null)).toBe(true)
    expect(hoursUnsaved(buildDefault(null))).toBe(false)
  })
})
