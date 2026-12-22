// Ticket 428: the plain facts, counts and keys behind the admin queues.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/verification',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/actions/admin/moveBack', () => ({ moveBackAction: vi.fn() }))

import {
  readShortcuts,
  saveShortcuts,
  shortcutFor,
  SHORTCUTS_KEY,
} from '@/components/admin/refresh/shortcuts'
import {
  queueCounts,
  queueEyebrow,
  QueueRows,
  QueueTabs,
  ReviewLink,
} from '@/components/admin/refresh/QueueShell'
import {
  claimProof,
  emailMatchesWebsite,
  proofWords,
  waitingTag,
  waitingWords,
} from '@/lib/admin/queueFacts'
import { afterThis, firstReceipts, receiptTags } from '@/lib/admin/receiptFacts'
import { tabCounts } from '@/lib/admin/tabCounts'

const KEYS = ['j', 'k', 'a', 'r']
const press = (key: string, more = {}, state = {}) =>
  shortcutFor({ key, ...more }, { on: true, typing: false, keys: KEYS, ...state })

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('one-key shortcuts', () => {
  it('do nothing once turned off', () => {
    expect(press('a')).toBe('a')
    for (const key of KEYS) expect(press(key, {}, { on: false })).toBeNull()
  })

  it('never fire while typing, or with a modifier held', () => {
    expect(press('r', {}, { typing: true })).toBeNull()
    for (const mod of ['metaKey', 'ctrlKey', 'altKey']) {
      expect(press('a', { [mod]: true })).toBeNull()
    }
  })

  it('holding a key moves down the list but decides once', () => {
    expect(press('j', { repeat: true })).toBe('j')
    expect(press('a', { repeat: true })).toBeNull()
    expect(press('r', { repeat: true })).toBeNull()
  })

  it('only the keys this queue uses', () => {
    expect(shortcutFor({ key: 'a' }, { on: true, typing: false, keys: ['j', 'k'] })).toBeNull()
    expect(press('A')).toBe('a')
  })

  it('the setting is kept in the browser, and on when storage is refused', () => {
    const kept = new Map<string, string>()
    const dispatchEvent = vi.fn()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
      },
      dispatchEvent,
    })
    expect(readShortcuts()).toBe(true)
    saveShortcuts(false)
    expect(kept.get(SHORTCUTS_KEY)).toBe('off')
    expect(readShortcuts()).toBe(false)
    expect(dispatchEvent).toHaveBeenCalledOnce()
    saveShortcuts(true)
    expect(readShortcuts()).toBe(true)

    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('refused')
      },
      dispatchEvent,
    })
    expect(readShortcuts()).toBe(true)
    expect(() => saveShortcuts(false)).not.toThrow()
  })
})

describe('what a claim row says', () => {
  const now = Date.parse('2026-12-22T12:00:00Z')

  it('how long it has waited', () => {
    expect(waitingWords('2026-12-22T01:00:00Z', now)).toBe('Today')
    expect(waitingWords('2026-12-21T11:00:00Z', now)).toBe('1 Day')
    expect(waitingTag('2026-12-17T11:00:00Z', now)).toBe('Waiting 5 Days')
    expect(waitingTag('2026-12-22T01:00:00Z', now)).toBe('New Today')
  })

  it('an email matches only at the website’s own domain', () => {
    expect(emailMatchesWebsite('hi@goldenkrust.com', 'https://www.goldenkrust.com/menu')).toBe(true)
    expect(emailMatchesWebsite('hi@mail.goldenkrust.com', 'goldenkrust.com')).toBe(true)
    expect(emailMatchesWebsite('hi@notgoldenkrust.com', 'goldenkrust.com')).toBe(false)
    expect(emailMatchesWebsite('hi@gmail.com', 'goldenkrust.com')).toBe(false)
    expect(emailMatchesWebsite('hi@com', 'com')).toBe(false)
    expect(emailMatchesWebsite(null, 'goldenkrust.com')).toBe(false)
  })

  it('names each kind of proof once', () => {
    const items = claimProof({
      email: 'hi@goldenkrust.com',
      website: 'goldenkrust.com',
      files: ['u/a.PDF', 'u/b.jpg'],
    })
    expect(items.map((i) => [i.title, i.tag])).toEqual([
      ['Business Email', 'Matches Website'],
      ['Proof File 1', 'PDF'],
      ['Proof File 2', 'Photo'],
    ])
    expect(proofWords(items)).toBe('Business Email and File')
    expect(proofWords([])).toBe('None Sent')
  })
})

describe('what a receipt row says', () => {
  const base = {
    listing_id: 'l1',
    status: 'pending_review',
    created_at: '2026-12-20T00:00:00Z',
    verified_by_role: null,
  }
  const now = new Date('2026-12-22T00:00:00Z')

  it('facts as tags', () => {
    expect(receiptTags(base, { owner_user_id: null }, now)).toEqual(['No Owner Yet'])
    expect(receiptTags(base, { owner_user_id: 'u' }, now)).toEqual([])
    expect(receiptTags({ ...base, listing_id: null }, null, now)).toEqual(['Not on The BLACQList'])
    expect(
      receiptTags(
        { ...base, status: 'approved', verified_by_role: 'owner' },
        { owner_user_id: 'u' },
        now
      )
    ).toEqual(['Reviewed by the Business'])
  })

  it('a first receipt is the earliest one that member sent for that place', () => {
    const row = (id: string, user_id: string, listing_id: string | null, day: number) => ({
      id,
      user_id,
      listing_id,
      created_at: `2026-12-0${day}`,
    })
    const first = firstReceipts([
      row('a', 'u1', 'l1', 3),
      row('b', 'u1', 'l1', 1),
      row('c', 'u2', 'l1', 2),
      row('d', 'u1', null, 1),
    ])
    expect([...first].sort()).toEqual(['b', 'c'])
  })

  it('after a decision: the next row, else the one before, else nothing', () => {
    expect(afterThis(['a', 'b', 'c'], 'b')).toBe('c')
    expect(afterThis(['a', 'b', 'c'], 'c')).toBe('b')
    expect(afterThis(['a'], 'a')).toBeNull()
  })
})

describe('the parts both looks share', () => {
  const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
  const count = vi.fn(async () => ({ count: 3 }))
  beforeEach(() => count.mockClear())

  it('flag off: no counts asked for, no eyebrow, no keys, today’s link', async () => {
    vi.stubEnv('FEATURE_SIGNED_IN_REFRESH', 'false')
    expect(await queueCounts(['pending'], count)).toEqual({})
    expect(count).not.toHaveBeenCalled()
    expect(queueEyebrow()).toBeUndefined()
    expect(html(createElement(QueueTabs, { hints: [] } as never, 'Tabs'))).toBe('Tabs')
    expect(html(createElement(QueueRows, null, 'Rows'))).toBe('Rows')
    const link = html(createElement(ReviewLink, { href: '/x', item: 'Golden Krust' }))
    expect(link).toContain('Review →')
    expect(link).not.toContain('aria-label')
  })

  it('flag on: counts per tab, and a link that names its row', async () => {
    vi.stubEnv('FEATURE_SIGNED_IN_REFRESH', 'true')
    expect(await queueCounts(['pending', 'done'], count)).toEqual({ pending: 3, done: 3 })
    expect(queueEyebrow()).toBe('Admin · To Review')
    const link = html(createElement(ReviewLink, { href: '/x', item: 'Golden Krust' }))
    expect(link).toContain('aria-label="Review Golden Krust"')
    expect(link).not.toContain('→')
  })

  it('a count that did not come back is a zero, not a crash', async () => {
    expect(await tabCounts(['a'], async () => ({ count: null }))).toEqual({ a: 0 })
  })
})
