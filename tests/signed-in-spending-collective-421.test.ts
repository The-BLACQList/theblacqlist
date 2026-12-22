// =============================================================================
// Ticket 421 (Signed-In Refresh): My Spending and The Collective on the Data
// template. Each page draws the new look only while FEATURE_SIGNED_IN_REFRESH
// is on and keeps today's markup for the flag-off path. The Collective's
// threshold (AGGREGATE_MIN_TRANSACTIONS) stays in the page, unchanged.
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { CollectiveView, type CollectiveRow } from '@/components/signed-in/member/CollectiveView'
import { SpendingView } from '@/components/signed-in/member/SpendingView'
import { AGGREGATE_MIN_TRANSACTIONS } from '@/lib/spend/aggregate-privacy'
import type { MonthBucket } from '@/lib/spend/personal-spend'

const src = (f: string) => readFileSync(path.join(process.cwd(), f), 'utf8')
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

const PAGES = {
  'app/account/spending/page.tsx': ['No Spending Tracked Yet', 'Nothing Approved Yet', 'By Month'],
  'app/account/community-spend/page.tsx': ['Total spent by The Collective', 'No Breakdowns Yet'],
} as const

const NEW_FILES = [
  'components/signed-in/member/SpendingView.tsx',
  'components/signed-in/member/CollectiveView.tsx',
  'components/signed-in/member/ShareBar.tsx',
]

describe('both pages branch on the flag', () => {
  for (const [file, old] of Object.entries(PAGES)) {
    it(`${file}: a signedInRefresh branch, and today's markup stays`, () => {
      const s = src(file)
      expect(s).toContain("isFeatureEnabled('signedInRefresh')")
      for (const c of old) expect(s).toContain(c)
    })
  }
})

describe('the new files keep the build rules', () => {
  for (const f of NEW_FILES) {
    it(`${f}: nothing under 12px, no gold, weights to 600`, () => {
      const s = src(f)
      expect(s).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/)
      expect(s).not.toMatch(/\btext-xs\b/)
      expect(s).not.toMatch(/(?:bg|text|border|ring)-(?:[a-z-]*gold|amber)\b/)
      expect(s).not.toMatch(/font-bold|font-extrabold/)
      expect(s).not.toMatch(/verified/i)
    })
  }
  it('the Collective view never sums, counts or thresholds on its own', () => {
    const s = src('components/signed-in/member/CollectiveView.tsx')
    expect(s).not.toMatch(/\.reduce\(/)
    expect(s).not.toMatch(/\.gte\(|from\('flow_nodes'\)/)
  })
})

const month = (key: string, label: string, cents: number): MonthBucket => ({
  key,
  label,
  shortLabel: label.slice(0, 3),
  amountCents: cents,
  receiptCount: cents ? 1 : 0,
})
const MONTHS = [month('2026-10', 'Oct 2026', 0), month('2026-11', 'Nov 2026', 4250), month('2026-12', 'Dec 2026', 1999)]
const base = {
  months: MONTHS,
  categories: [{ key: 'c1', name: 'Food & Dining', amountCents: 6249, receiptCount: 2 }],
  monthsWithSpend: 2,
  averagePerActiveMonth: 3125,
  busiestMonth: MONTHS[1] ?? null,
}

describe('My Spending, new look', () => {
  it('Empty, nothing sent: one card, one Primary, no tiles', () => {
    const h = html(
      createElement(SpendingView, {
        ...base,
        totals: { approvedAmountCents: 0, approvedReceiptCount: 0, pendingReceiptCount: 0, businessCount: 0 },
      })
    )
    expect(h).toContain('No Spending Tracked Yet')
    expect(h).toContain('Add Your First Receipt')
    expect(h).not.toContain('data-kit="stat-tile"')
    expect(h).not.toContain('>Add a Receipt<')
    expect(h).toContain('This page is private to you.')
  })

  it('Empty, waiting: says how many wait and links to the list', () => {
    const h = html(
      createElement(SpendingView, {
        ...base,
        totals: { approvedAmountCents: 0, approvedReceiptCount: 0, pendingReceiptCount: 2, businessCount: 0 },
      })
    )
    expect(h).toContain('Nothing Approved Yet')
    expect(h).toContain('You have 2 receipts waiting for review.')
    expect(h).toContain('View My Receipts')
    expect(h).not.toContain('data-kit="stat-tile"')
  })

  const filled = html(
    createElement(SpendingView, {
      ...base,
      totals: { approvedAmountCents: 6249, approvedReceiptCount: 2, pendingReceiptCount: 1, businessCount: 1 },
    })
  )
  it('Filled: three StatTiles that say what they count', () => {
    expect(filled.match(/data-kit="stat-tile"/g)?.length).toBe(3)
    expect(filled).toContain('Counted Spend')
    expect(filled).toContain('2 approved receipts, all time')
    expect(filled).toContain('Businesses Supported')
    expect(filled).toContain('Average Month')
    expect(filled).toContain('1 receipt is still waiting for review')
  })
  it('Filled: month bars are a table with every value as text (rules 22, 23)', () => {
    expect(filled).toContain('<caption class="sr-only">Counted spend by month')
    expect(filled).toContain('scope="row"')
    expect(filled).toContain('$42.50')
    expect(filled).toContain('$0.00')
    expect(filled.match(/data-kit="share-bar"/g)?.length).toBe(MONTHS.length + 1)
    expect(filled).toContain('bg-[#DDDCE2]')
    expect(filled).toContain('shadow-[inset_0_0_0_1px_#85838A]')
    expect(filled).toContain('Your biggest month was Nov 2026 at $42.50.')
  })
  it('Thin: one receipt gets the Thin note; no month average drops that tile', () => {
    const h = html(
      createElement(SpendingView, {
        ...base,
        averagePerActiveMonth: 0,
        monthsWithSpend: 0,
        busiestMonth: null,
        totals: { approvedAmountCents: 1999, approvedReceiptCount: 1, pendingReceiptCount: 0, businessCount: 1 },
      })
    )
    expect(h).toContain('One receipt counted so far.')
    expect(h.match(/data-kit="stat-tile"/g)?.length).toBe(2)
    expect(h).not.toContain('Average Month')
  })
})

const row = (id: string, name: string, cents: number, n: number): CollectiveRow => ({
  entity_id: id,
  name,
  total_amount_cents: cents,
  transaction_count: n,
})

describe('The Collective, new look', () => {
  it(`Empty: held below ${AGGREGATE_MIN_TRANSACTIONS} receipts, no figure shown`, () => {
    const h = html(
      createElement(CollectiveView, { totals: null, topBusinesses: [], topCities: [], topCategories: [] })
    )
    expect(h).toContain(`Totals Show at ${AGGREGATE_MIN_TRANSACTIONS} Receipts`)
    expect(h).not.toContain('data-kit="stat-tile"')
    expect(h).not.toContain('$')
    expect(h).toContain('All totals are aggregated.')
    expect(h).not.toMatch(/anonymized/i)
  })

  it('Thin: totals, no breakdowns, one secondary action', () => {
    const h = html(
      createElement(CollectiveView, {
        totals: { amountCents: 81000, receipts: 6, businesses: 2 },
        topBusinesses: [],
        topCities: [],
        topCategories: [],
      })
    )
    expect(h).toContain('$810')
    expect(h).toContain('Counted Receipts')
    expect(h).toContain('No Breakdowns Yet')
    expect(h).toContain('View Your Receipts')
  })

  it('Filled: ranked lists with ink bars scaled to the top row, values in text', () => {
    const h = html(
      createElement(CollectiveView, {
        totals: { amountCents: 500000, receipts: 40, businesses: 9 },
        topBusinesses: [row('b1', 'Brown Sugar Babe', 120000, 12), row('b2', 'Kente Corner', 60000, 6)],
        topCities: [row('c1', 'Atlanta', 300000, 25)],
        topCategories: [],
      })
    )
    expect(h).toContain('Top Businesses')
    expect(h).toContain('Top Cities')
    expect(h).not.toContain('Top Categories')
    expect(h).toContain('$1,200')
    expect(h).toContain('12 receipts')
    expect(h).toContain('width:100%')
    expect(h).toContain('width:50%')
  })
})
