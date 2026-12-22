// =============================================================================
// Ticket 417 (Signed-In Refresh): the look kit and the flag.
//   * FEATURE_SIGNED_IN_REFRESH takes the default: on in Preview, off in Production
//   * the look-new variant and the 600 cap on b and strong are in globals.css
//   * each kit part keeps today's classes and adds look-new: ones
//   * the gallery shows in Preview and stays off Production's look preview
//   * guard: no gold on light, nothing under 12px, no 15px, no brand-black in
//     the new look, in components/signed-in
// =============================================================================

import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Card } from '@/components/signed-in/kit/Card'
import { DataTable } from '@/components/signed-in/kit/DataTable'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { Checklist, ErrorSummary, Field, fixCount, fieldClass } from '@/components/signed-in/kit/FormSection'
import { ListRow } from '@/components/signed-in/kit/ListRow'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { visibleStats } from '@/components/signed-in/kit/StatTile'
import { StatusPill, statusKind, statusWord } from '@/components/signed-in/kit/StatusPill'
import { Switch } from '@/components/signed-in/kit/Switch'
import { tickToast, ToastRegion, TOAST_SECONDS } from '@/components/signed-in/kit/Toast'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

describe('FEATURE_SIGNED_IN_REFRESH', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('is on in a bare Preview and off in a bare Production', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.resetModules()
    expect((await import('@/lib/env')).isFeatureEnabled('signedInRefresh')).toBe(true)
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.resetModules()
    expect((await import('@/lib/env')).isFeatureEnabled('signedInRefresh')).toBe(false)
  })

  it('turns on in Production only when set', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('FEATURE_SIGNED_IN_REFRESH', 'true')
    vi.resetModules()
    expect((await import('@/lib/env')).isFeatureEnabled('signedInRefresh')).toBe(true)
  })

  it('shows the kit gallery in Preview, and not on Production’s look preview', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'true')
    vi.resetModules()
    const Prod = (await import('@/app/account/look-preview/page')).default
    const prod = renderToStaticMarkup(Prod())
    expect(prod).toContain('data-testid="look-preview"')
    expect(prod).not.toContain('data-testid="kit-gallery"')

    vi.unstubAllEnvs()
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.resetModules()
    const Preview = (await import('@/app/account/look-preview/page')).default
    const out = renderToStaticMarkup(Preview())
    expect(out).toContain('data-testid="kit-gallery"')
    expect(out).toContain('data-look="new"')
    expect(out).toContain('aria-pressed="true"')
  })
})

describe('globals.css', () => {
  const css = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
  it('declares the look-new variant on data-look="new" and its descendants', () => {
    expect(css).toContain('@custom-variant look-new (&:where([data-look=new], [data-look=new] *));')
  })
  it('caps b and strong at 600 in the new look', () => {
    expect(css).toMatch(/:where\(\[data-look='new'\]\) :where\(b, strong\) \{\s*font-weight: 600;\s*\}/)
  })
})

describe('PageHeader, Card, ListRow, EmptyState, Notice', () => {
  it('PageHeader keeps today’s h1 and adds the new one', () => {
    const out = html(createElement(PageHeader, { title: 'Claims', eyebrow: 'Admin', back: { href: '/admin', label: 'Overview' } }))
    expect(out).toMatch(/<h1[^>]*class="[^"]*text-2xl[^"]*look-new:text-\[32px\]/)
    expect(out).toContain('Claims')
    expect(out).toContain('href="/admin"')
  })

  it('a titled Card is a section named by its h2', () => {
    const out = html(createElement(Card, { title: 'Type', titleId: 't' }, 'x'))
    expect(out).toMatch(/<section[^>]*aria-labelledby="t"/)
    expect(out).toMatch(/<h2[^>]*id="t"/)
    expect(out).toContain('rounded-xl')
    expect(out).toContain('look-new:rounded-2xl')
  })

  it('a current ListRow says so', () => {
    const out = html(createElement(ListRow, { title: 'Peach & Rye', href: '/x', current: true }))
    expect(out).toContain('aria-current="true"')
    expect(out).toContain('look-new:shadow-[inset_3px_0_0_#1D1C1D]')
  })

  it('EmptyState hides its title today and shows it in the new look', () => {
    const out = html(createElement(EmptyState, { title: 'No Receipts Yet', body: 'Receipts show up here.' }))
    expect(out).toMatch(/<h2[^>]*class="[^"]*sr-only[^"]*look-new:not-sr-only/)
  })

  it('a problem Notice can be an alert', () => {
    const out = html(
      // eslint-disable-next-line react/no-children-prop -- the tests have no JSX
      createElement(Notice, { title: 'We Couldn’t Save That', tone: 'problem', alert: true, children: 'Try again.' }),
    )
    expect(out).toContain('role="alert"')
    expect(out).toContain('#9E2A2A')
  })
})

describe('FilterTabs', () => {
  const tabs = [
    { label: 'Pending', href: '/a?s=p', count: 2 },
    { label: 'Withdrawn', href: '/a?s=w', count: 0 },
  ]
  const out = html(createElement(FilterTabs, { label: 'Claim Status', tabs, current: '/a?s=p', all: { label: 'All', href: '/a', count: 2 } }))

  it('is a named nav whose current link says aria-current="page"', () => {
    expect(out).toContain('aria-label="Claim Status"')
    expect(out).toMatch(/<a aria-current="page"[^>]*href="\/a\?s=p"/)
  })
  it('puts All first, new look only', () => {
    expect(out.indexOf('>All')).toBeLessThan(out.indexOf('>Pending'))
    expect(out).toMatch(/<li class="hidden look-new:block"><a [^>]*href="\/a">All/)
  })
  it('hides a zero tab in the new look unless it is current', () => {
    expect(out).toMatch(/<li class="contents look-new:hidden"><a [^>]*href="\/a\?s=w">Withdrawn/)
    expect(out).not.toMatch(/<li class="contents look-new:hidden"><a aria-current/)
  })
})

describe('StatusPill', () => {
  it('sorts stored values into four kinds', () => {
    expect(statusKind('pending')).toBe('waiting')
    expect(statusKind('under_review')).toBe('waiting')
    expect(statusKind('approved')).toBe('done')
    expect(statusKind('rejected')).toBe('no')
    expect(statusKind('withdrawn')).toBe('plain')
    expect(statusKind('something_else')).toBe('plain')
  })
  it('never shows a raw value', () => {
    expect(statusWord('under_review')).toBe('Under Review')
    expect(statusWord('pending-approval')).toBe('Pending Approval')
  })
  it('keeps the admin badge look today and adds the kind colours', () => {
    const out = html(createElement(StatusPill, { status: 'pending' }))
    expect(out).toContain('bg-amber-50')
    expect(out).toContain('look-new:text-[#7A5700]')
    expect(out).toContain('Pending')
  })
})

describe('DataTable', () => {
  type R = { id: string; name: string; n: number }
  const columns = [
    { key: 'name', head: 'Name', cell: (r: R) => r.name, rowHeader: true },
    { key: 'n', head: 'Count', cell: (r: R) => r.n, hideBelow: 'md' as const },
  ]
  const rows = [
    { id: 'a', name: 'Alpha', n: 1 },
    { id: 'b', name: 'Beta', n: 2 },
  ]

  it('is a named, focusable region with column and row headers', () => {
    const out = html(createElement(DataTable<R>, { caption: 'Claims', columns, rows, rowKey: (r) => r.id, current: 'b' }))
    expect(out).toMatch(/role="region" aria-label="Claims" tabindex="0"/)
    expect(out).toContain('<th scope="col"')
    expect(out).toMatch(/<th scope="row"[^>]*>Alpha/)
    expect(out).toMatch(/<tr [^>]*aria-current="true"[^>]*look-new:shadow-\[inset_3px_0_0_#1D1C1D\]"><th scope="row"[^>]*>Beta/)
  })

  it('a hidden table sits in a hidden div and is not itself sr-only', () => {
    const out = html(createElement(DataTable<R>, { caption: 'Values', columns, rows, rowKey: (r) => r.id, hidden: true }))
    expect(out).toMatch(/^<div class="sr-only" data-kit="visually-hidden"><table/)
    expect(out).not.toMatch(/<table[^>]*sr-only/)
  })
})

describe('StatGrid', () => {
  it('drops zero tiles when the page is Empty, and only then', () => {
    const stats = [
      { label: 'Views', value: 3 },
      { label: 'Reviews', value: 0 },
    ]
    expect(visibleStats(stats, { empty: true }).map((s) => s.label)).toEqual(['Views'])
    expect(visibleStats(stats, { empty: false })).toHaveLength(2)
  })
})

describe('Form parts', () => {
  it('Field wires the label, hint and error to the control', () => {
    const out = html(
      // eslint-disable-next-line react/no-children-prop -- a render prop, and the tests have no JSX
      createElement(Field, {
        id: 'price',
        label: 'Price',
        hint: 'In dollars.',
        error: 'Enter a price above $0.',
        children: (p) => createElement('input', { ...p, className: fieldClass(true) }),
      }),
    )
    expect(out).toContain('<label for="price"')
    expect(out).toContain('aria-describedby="price-hint price-error"')
    expect(out).toContain('aria-invalid="true"')
    expect(out).toContain('border-2 border-[#9E2A2A]')
    expect(out).toContain('id="price-error"')
  })

  it('marks optional fields in words', () => {
    // eslint-disable-next-line react/no-children-prop -- a render prop, and the tests have no JSX
    const out = html(createElement(Field, { id: 'tags', label: 'Tags', optional: true, children: (p) => createElement('input', p) }))
    expect(out).toContain('Optional')
    expect(out).not.toContain('aria-invalid')
  })

  it('ErrorSummary is an alert that links to each field', () => {
    const out = html(createElement(ErrorSummary, { errors: [{ id: 'price', message: 'Enter a price above $0.' }] }))
    expect(out).toContain('role="alert"')
    expect(out).toContain('href="#price"')
    expect(fixCount(1)).toBe('1 Thing to Fix')
    expect(fixCount(3)).toBe('3 Things to Fix')
    expect(html(createElement(ErrorSummary, { errors: [] }))).toBe('')
  })

  it('Switch is a button with role="switch", named by its label', () => {
    const out = html(createElement(Switch, { id: 's', label: 'Unlimited', name: 'unlimited', defaultChecked: true }))
    expect(out).toMatch(/<button[^>]*type="button"[^>]*role="switch"[^>]*aria-checked="true"/)
    expect(out).toContain('Unlimited')
    expect(out).toContain('name="unlimited" value="on"')
  })

  it('Checklist says Done or Missing in words', () => {
    const out = html(createElement(Checklist, { label: 'Ready', items: [{ label: 'Name', done: true }, { label: 'Price', done: false }] }))
    expect(out).toContain('Done')
    expect(out).toContain('Missing')
  })

  it('Disclosure is a button with aria-expanded and a controlled panel', () => {
    const out = html(createElement(Disclosure, null, 'x'))
    expect(out).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="[^"]+"/)
    expect(out).toContain('More Options')
    expect(out).toMatch(/<div id="[^"]+" hidden=""/)
  })
})

describe('Toast (DR-007)', () => {
  it('lasts 10 seconds and pauses', () => {
    expect(TOAST_SECONDS).toBe(10)
    expect(tickToast(10_000, 250, false)).toBe(9_750)
    expect(tickToast(10_000, 250, true)).toBe(10_000)
    expect(tickToast(100, 250, false)).toBe(0)
  })

  it('the live region is on the page before any toast', () => {
    const out = html(createElement(ToastRegion, { toast: null, onClose: () => {} }))
    expect(out).toContain('role="status"')
    expect(out).toContain('aria-live="polite"')
  })

  it('Undo is a button named for what it undoes', () => {
    const out = html(
      createElement(ToastRegion, {
        toast: { id: '1', message: 'Approved Rock Steady.', undoName: 'Undo Approval, Rock Steady', onUndo: () => {} },
        onClose: () => {},
      }),
    )
    expect(out).toMatch(/<button[^>]*aria-label="Undo Approval, Rock Steady"/)
    expect(out).toContain('Undo')
  })
})

// --- Guard -------------------------------------------------------------------

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []
  })
}

describe('guard: components/signed-in', () => {
  const all = files(path.join(process.cwd(), 'components/signed-in'))
  const src = all.map((f) => [path.relative(process.cwd(), f), readFileSync(f, 'utf8')] as const)

  it('finds the kit', () => {
    expect(all.length).toBeGreaterThanOrEqual(15)
  })

  it.each(src)('%s: no light gold anywhere (gold is for dark only)', (_f, s) => {
    expect(s).not.toMatch(/light-gold|tour-gold-light/)
  })

  it.each(src)('%s: no new-look text under 12px and no 15px step', (_f, s) => {
    expect(s).not.toMatch(/look-new:text-\[(?:[0-9]|1[01])px\]/)
    expect(s).not.toMatch(/look-new:text-\[15px\]/)
    expect(s).not.toMatch(/look-new:text-\[0?\.\d+rem\]/)
  })

  it.each(src)('%s: no brand-black in the new look', (_f, s) => {
    expect(s).not.toMatch(/look-new:[\w-]*brand-black/)
  })

  it.each(src)('%s: no weight above 600 in the new look', (_f, s) => {
    expect(s).not.toMatch(/look-new:font-(?:bold|extrabold|black)\b/)
  })
})
