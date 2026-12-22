// =============================================================================
// Ticket 426 (Signed-In Refresh): admin onto the kit, structure only.
//   * off: today's tab order, counts, pager words, card order, no phone cards
//   * on: All first, no brackets, evidence before the decision, cards on phones
//   * no admin page draws its own h1 or table head, or prints a raw status
// =============================================================================

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  AdminCount,
  AdminEmpty,
  AdminPager,
  AdminReviewCard,
  AdminRow,
  AdminTable,
  AdminTabs,
} from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { statusKind, statusWord } from '@/components/signed-in/kit/StatusPill'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
const text = (h: string) =>
  h
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const flag = (on: boolean) => vi.stubEnv('FEATURE_SIGNED_IN_REFRESH', on ? 'true' : 'false')

afterEach(() => vi.unstubAllEnvs())

const ROOT = path.join(__dirname, '..')
const ADMIN = path.join(ROOT, 'app/admin')
const pages = readdirSync(ADMIN, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('page.tsx'))
  .map((f) => ({ f, src: readFileSync(path.join(ADMIN, f), 'utf8') }))

// The Shop's own admin pages, which only exist on this branch. Ticket 432 moves
// them onto the kit and empties this list.
const WAITS_FOR_432 = [
  'marketplace/cases/page.tsx',
  'marketplace/directory/[id]/page.tsx',
  'marketplace/directory/[id]/products/[productId]/page.tsx',
  'marketplace/directory/[id]/products/new/page.tsx',
  'marketplace/directory/claims/page.tsx',
  'marketplace/directory/new/page.tsx',
  'marketplace/directory/page.tsx',
  'marketplace/orders/page.tsx',
  'marketplace/review/page.tsx',
  'marketplace/stockists/page.tsx',
]

describe('every admin page', () => {
  it('finds the pages', () => expect(pages.length).toBeGreaterThan(30))

  it.each(pages.filter((p) => !WAITS_FOR_432.includes(p.f)))(
    '$f draws no h1 or table head of its own',
    ({ src }) => {
      expect(src).not.toMatch(/<h1[\s>]/)
      expect(src).not.toMatch(/<thead[\s>]/)
    }
  )

  it.each(pages.filter((p) => /back=\{/.test(p.src) && /\[id\]\/page/.test(p.f)))(
    '$f keeps its back link on its own row',
    ({ src }) => expect(src).toMatch(/back: '(row|over|arrow|tight|small)'/)
  )
})

describe('AdminTabs', () => {
  const tabs = [
    { label: 'Pending', href: '/a?status=pending' },
    { label: 'Done', href: '/a?status=done' },
    { label: 'All', href: '/a?status=all' },
  ]
  const order = () =>
    text(html(createElement(AdminTabs, { label: 'Status', tabs, current: tabs[0]!.href })))

  it('keeps the order each page has today', () => {
    flag(false)
    expect(order()).toBe('Pending Done All')
  })
  it('puts All first in the new look', () => {
    flag(true)
    expect(order()).toBe('All Pending Done')
  })
})

describe('AdminCount and AdminPager', () => {
  const pager = (plain?: 'panel' | 'below' | 'quiet') =>
    text(
      html(
        createElement(AdminPager, { page: 2, pages: 3, total: 41, href: (n) => `?p=${n}`, plain })
      )
    )

  it('off: brackets and the words each pager has today', () => {
    flag(false)
    expect(html(createElement(AdminCount, { n: 3 }))).toBe(' (3)')
    expect(html(createElement(AdminCount, { n: 29, word: ' total', lead: '' }))).toBe('(29 total)')
    expect(pager()).toBe('41 total · page 2 of 3 ← Prev Next →')
    expect(pager('below')).toBe('Page 2 of 3 · 41 total Previous Next')
    expect(pager('quiet')).toBe('Page 2 of 3 Previous Next')
  })
  it('on: no brackets, one pager', () => {
    flag(true)
    expect(html(createElement(AdminCount, { n: 1200 }))).toBe(' · 1,200')
    for (const p of ['panel', 'below', 'quiet'] as const)
      expect(pager(p)).toBe('Page 2 of 3 · 41 Total Previous Next')
  })
  it('draws nothing for a single page', () => {
    flag(true)
    expect(html(createElement(AdminPager, { page: 1, pages: 1, total: 4, href: () => '' }))).toBe(
      ''
    )
  })
})

describe('AdminReviewCard', () => {
  const card = (plain?: { row?: string }) =>
    text(
      html(
        createElement(
          AdminReviewCard,
          {
            title: 'TITLE',
            meta: createElement('i', null, 'META'),
            actions: createElement('b', null, 'DECIDE'),
            plain,
          },
          'EVIDENCE'
        )
      )
    )
  it('keeps a page whose decision sits beside the title as it is while off', () => {
    flag(false)
    expect(card({ row: 'flex' })).toBe('TITLE META DECIDE EVIDENCE')
  })
  it('always puts the evidence before the decision in the new look', () => {
    flag(true)
    expect(card({ row: 'flex' })).toBe('TITLE META EVIDENCE DECIDE')
    expect(card()).toBe('TITLE META EVIDENCE DECIDE')
  })
})

describe('AdminTable', () => {
  const table = () =>
    html(
      createElement(AdminTable<{ id: string; n: string }>, {
        caption: 'Pages',
        rows: [{ id: '1', n: 'Rock Steady' }],
        rowKey: (r) => r.id,
        columns: [{ key: 'n', head: 'Name', cell: (r) => r.n }],
      })
    )
  it('off: the table alone', () => {
    flag(false)
    expect(table().match(/Rock Steady/g)).toHaveLength(1)
  })
  it('on: the same row as a card for phones too', () => {
    flag(true)
    expect(table().match(/Rock Steady/g)).toHaveLength(2)
  })
})

describe('small parts', () => {
  it('AdminRow shows a dash, or the word a page gives, when there is no value', () => {
    expect(text(html(createElement(AdminRow, { label: 'Phone' })))).toBe('Phone —')
    expect(text(html(createElement(AdminRow, { label: 'Phone', empty: 'Not Set' })))).toBe(
      'Phone Not Set'
    )
    expect(text(html(createElement(AdminRow, { label: 'Phone', value: 'Yes' })))).toBe('Phone Yes')
  })
  it('AdminEmpty keeps the old sentence off, title and one line on', () => {
    const e = () =>
      text(html(createElement(AdminEmpty, { title: 'No Claims Yet', plain: 'No claims found.' })))
    flag(false)
    expect(e()).toContain('No claims found.')
    flag(true)
    expect(e()).toContain('Nothing has this status right now.')
    expect(e()).not.toContain('No claims found.')
  })
  it('statuses are words, never stored values', () => {
    expect(statusWord('under_review')).toBe('Under Review')
    expect(statusKind('active')).toBe('done')
    expect(statusKind('draft')).toBe('plain')
    expect(text(html(createElement(AdminStatusBadge, { status: 'draft' })))).toBe('Draft')
    expect(text(html(createElement(AdminStatusBadge, { status: 'not_seen_before' })))).toBe(
      'Not Seen Before'
    )
  })
})
