import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { TRADEMARK_NOTICE } from '@/components/ui/trademark'

// Ticket 302. THE BLACQLIST is applied for (serial 50245390, 2026-12-01), not
// registered: ™ on the wordmark, a footer notice, and never ®.

const REPO_ROOT = path.resolve(__dirname, '..')
const read = (rel: string) => readFileSync(path.join(REPO_ROOT, rel), 'utf8')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return walk(full)
    return /\.(ts|tsx)$/.test(name) ? [full] : []
  })
}

describe('the THE BLACQLIST trademark (ticket 302)', () => {
  it('never says ®, because the mark is not registered', () => {
    const offenders = ['app', 'components', 'lib'].flatMap((root) =>
      walk(path.join(REPO_ROOT, root)).filter((f) =>
        /®|&reg;|\\u00ae/i.test(readFileSync(f, 'utf8'))
      )
    )
    expect(offenders.map((f) => path.relative(REPO_ROOT, f))).toEqual([])
  })

  it('puts ™ after the wordmark in the header, the phone menu and the pages without a header', () => {
    for (const file of [
      'components/nav/public-header.tsx',
      'components/nav/mobile-nav.tsx',
      'app/coming-soon/page.tsx',
      'app/(auth)/layout.tsx',
      'app/auth/confirm/page.tsx',
      'app/t/page.tsx',
    ]) {
      expect(read(file).replace(/\s+/g, ' '), file).toContain('THE BLACQLIST <Trademark />')
    }
    expect(read('app/(public)/about/page.tsx').replace(/\s+/g, ' ')).toContain(
      'About The BLACQList <Trademark />'
    )
  })

  it('names the owner in the footer', () => {
    expect(TRADEMARK_NOTICE).toBe('THE BLACQLIST is a trademark of BLACQList, LLC.')
    expect(read('components/nav/public-footer.tsx')).toContain('{TRADEMARK_NOTICE}')
  })
})
