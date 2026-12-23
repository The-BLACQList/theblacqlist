// =============================================================================
// Ticket 426 (Signed-In Refresh): admin onto the kit, structure only.
//   * All first, no brackets, evidence before the decision, cards on phones
//   * no admin page draws its own h1 or table head, or prints a raw status
// =============================================================================

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import {
  AdminCount,
  AdminEmpty,
  AdminPager,
  AdminRow,
  AdminTable,
  AdminTabs,
} from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { ReviewCard } from '@/components/signed-in/kit/ReviewCard'
import { statusKind, statusWord } from '@/components/signed-in/kit/StatusPill'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
const text = (h: string) =>
  h
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const ROOT = path.join(__dirname, '..')
const ADMIN = path.join(ROOT, 'app/admin')
const pages = readdirSync(ADMIN, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('page.tsx'))
  .map((f) => ({ f, src: readFileSync(path.join(ADMIN, f), 'utf8') }))

describe('every admin page', () => {
  it('finds the pages', () => expect(pages.length).toBeGreaterThan(30))

  it.each(pages)('$f draws no h1 or table head of its own', ({ src }) => {
    expect(src).not.toMatch(/<h1[\s>]/)
    expect(src).not.toMatch(/<thead[\s>]/)
  })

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

  it('puts All first', () => {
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

  it('no brackets, one pager', () => {
    expect(html(createElement(AdminCount, { n: 1200 }))).toBe(' · 1,200')
    for (const p of ['panel', 'below', 'quiet'] as const)
      expect(pager(p)).toBe('Page 2 of 3 · 41 Total Previous Next')
  })
  it('draws nothing for a single page', () => {
    expect(html(createElement(AdminPager, { page: 1, pages: 1, total: 4, href: () => '' }))).toBe(
      ''
    )
  })
})

describe('ReviewCard', () => {
  const card = (plain?: { row?: string }) =>
    text(
      html(
        createElement(
          ReviewCard,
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
  it('always puts the evidence before the decision', () => {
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
  it('draws the same row as a card for phones too', () => {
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
  it('AdminEmpty says a title and one line', () => {
    const e = text(html(createElement(AdminEmpty, { title: 'No Claims Yet' })))
    expect(e).toBe('No Claims Yet Nothing has this status right now.')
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
