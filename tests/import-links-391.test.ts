import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ownerHelp } from '@/lib/ai/cue/owner/help'

// Ticket 391: owners land on the right door, and Cue tells them where the
// website import is.

describe('ResumeCard links', () => {
  // The draft rows read the browser's storage, so they never render on the
  // server; check the hrefs in the source instead.
  const src = readFileSync('components/account/ResumeCard.tsx', 'utf8')

  it('sends a saved business draft straight to the business form', () => {
    expect(src.match(/\/add-business\?as=business/g)).toHaveLength(2)
    expect(src).not.toMatch(/['"]\/add-business['"]/)
  })
})

describe('Cue import_site help', () => {
  const text = ownerHelp('import_site', new Set()) ?? ''

  it('names both places the import lives', () => {
    expect(text).toContain('Add Your Business')
    expect(text).toContain('/add-business?as=business')
    expect(text).toContain('Import from My Website')
    expect(text).toContain('Edit page')
  })

  it('no longer says it sits at the top of Edit content', () => {
    expect(text).not.toContain('at the top of Edit content')
  })
})
