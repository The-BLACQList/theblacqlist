// Ticket 456: the menu names the business on screen.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pickPageId } from '@/lib/account/shellNav'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const PAGES = ['new', 'a', 'b'].map((id) => ({ id, name: id, tier: 'free' }))

let jar: Record<string, string>
let mod: typeof import('@/lib/account/shownPage')

beforeEach(async () => {
  jar = {}
  vi.stubGlobal('document', {
    get cookie() {
      return Object.entries(jar)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ')
    },
    set cookie(line: string) {
      const [k, v] = line.split(';')[0]!.split('=')
      jar[k!] = v!
    },
  })
  // A fresh browser tab.
  vi.resetModules()
  mod = await import('@/lib/account/shownPage')
})
afterEach(() => vi.unstubAllGlobals())

/** What the menu names; `loaded` is the cookie its layout was read with. */
const menu = (path: string, loaded: string | null) =>
  pickPageId(path, PAGES, mod.readShownPage() ?? loaded)

describe('the menu follows the page on screen', () => {
  it('open A, then B, then A again: Home and the menu are both A', () => {
    // The old check compared with the cookie at load, so the last step was skipped.
    for (const id of ['a', 'b', 'a']) mod.rememberPage(id)
    expect(jar['blacq-page']).toBe('a')
    expect(menu('/dashboard', 'a')).toBe('a')
  })

  it('follows a Home that was drawn for another page', () => {
    mod.rememberPage('b')
    mod.showPage('a', false)
    expect(menu('/dashboard', 'b')).toBe('a')
    expect(jar['blacq-page']).toBe('a')
  })

  it('is not renamed by another tab', () => {
    mod.showPage('a', false)
    jar['blacq-page'] = 'b'
    expect(menu('/account/saved', 'a')).toBe('a')
  })

  it('lets the address win, and ignores a page they do not own', () => {
    mod.rememberPage('b')
    expect(menu('/dashboard/pages/a/edit', 'b')).toBe('a')
    mod.rememberPage('gone')
    expect(menu('/dashboard', 'b')).toBe('new')
  })

  it('leaves the newest page a default until the owner chooses', () => {
    mod.showPage('new', true)
    expect(jar['blacq-page']).toBeUndefined()
    expect(menu('/dashboard', null)).toBe('new')
    mod.rememberPage('a')
    mod.showPage('new', true)
    expect(jar['blacq-page']).toBe('new')
  })

  it('tells the menu once per change', () => {
    const seen = vi.fn()
    const stop = mod.subscribeShownPage(seen)
    mod.rememberPage('a')
    mod.rememberPage('a')
    expect(seen).toHaveBeenCalledTimes(1)
    stop()
    mod.rememberPage('b')
    expect(seen).toHaveBeenCalledTimes(1)
  })
})

describe('wiring', () => {
  it('both Homes say which page they drew', () => {
    expect(read('app/dashboard/page.tsx')).toContain('<ShownPage id={listing.id}')
    expect(read('app/account/(overview)/page.tsx')).toContain('<ShownPage id={home.page.id}')
  })

  it('the menu reads it, and always remembers the page in the address', () => {
    const shell = read('components/account/SignedInShell.tsx')
    expect(shell).toContain('shownPageId ?? data.cookiePageId')
    expect(shell).not.toContain('pathPageId !== data.cookiePageId')
  })

  it('a choice on Home beats the Share Your Page link that opened it', () => {
    expect(read('components/account/PageSwitcher.tsx')).toMatch(/pathname === '\/dashboard'\) \{[\s\S]*?router\.replace\(pathname\)/)
  })
})
