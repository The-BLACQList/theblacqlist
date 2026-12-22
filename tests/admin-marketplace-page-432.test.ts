import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

import { describe, expect, it, vi } from 'vitest'

import {
  MarketplaceRows,
  reviewDetail,
  waitingWords,
} from '@/components/admin/marketplace/MarketplaceRows'
import { marketplaceOverview } from '@/lib/admin/marketplaceOverview'

vi.mock('server-only', () => ({}))

const none = { toReview: 0, waitingOnSeller: 0, reportedProducts: 0, heldPhotos: 0 }

/** A client that answers each head count from the table and the filters used. */
function service(
  answer: (table: string, filters: string) => { count: number | null; error: unknown }
) {
  return {
    from(table: string) {
      const filters: string[] = []
      const q: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve(answer(table, filters.join(' '))).then(ok),
      }
      for (const name of ['select', 'eq', 'in', 'not', 'is']) {
        q[name] = (...args: unknown[]) => {
          filters.push(`${name}:${JSON.stringify(args)}`)
          return q
        }
      }
      return q
    },
  } as unknown as Parameters<typeof marketplaceOverview>[0]
}

describe('admin Marketplace page (founder walk, 2026-12-22)', () => {
  it('says what each page is for, with its count', () => {
    const html = renderToStaticMarkup(
      createElement(MarketplaceRows, {
        overview: {
          casesWaiting: 2,
          brandClaims: 0,
          stockists: null,
          products: { active: 0, draft: 0 },
          services: { active: 0, draft: 0 },
        },
        review: { ...none, toReview: 3, heldPhotos: 1 },
      })
    )
    for (const path of [
      'review',
      'cases',
      'directory/claims',
      'stockists',
      'orders',
      'directory',
    ]) {
      expect(html).toContain(`href="/admin/marketplace/${path}"`)
    }
    expect(html).toContain('3 Waiting')
    expect(html).toContain('2 Waiting')
    expect(html).toContain('None Waiting')
    expect(html).toContain('1 Held Photo')
    expect(html).toContain('Couldn’t Load the Count')
  })

  it('never calls a failed count "None Waiting"', () => {
    expect(waitingWords(null)).not.toBe(waitingWords(0))
    expect(waitingWords(1200)).toBe('1,200 Waiting')
  })

  it('leaves zeros out of the review detail', () => {
    expect(reviewDetail(none)).toBe('')
    expect(reviewDetail({ ...none, reportedProducts: 1, waitingOnSeller: 2 })).toBe(
      '1 Reported Product · 2 Waiting on Sellers'
    )
  })

  it('counts whole tables, not the 20 rows on the page', async () => {
    const got = await marketplaceOverview(
      service((table, f) => {
        if (table === 'marketplace_products')
          return { count: f.includes('active') ? 15 : 66, error: null }
        if (table === 'order_cases')
          return { count: f.includes('escalated_at') ? 1 : 99, error: null }
        if (table === 'order_disputes')
          return { count: f.includes('evidence_submitted_at') ? 2 : 99, error: null }
        if (table === 'stockists') return { count: f.includes('pending') ? 4 : 1, error: null }
        return { count: 0, error: null }
      })
    )
    expect(got.products).toEqual({ active: 15, draft: 66 })
    expect(got.casesWaiting).toBe(3)
    expect(got.stockists).toBe(5)
  })

  it('returns null when a count fails', async () => {
    const got = await marketplaceOverview(
      service((table) =>
        table === 'order_disputes' ? { count: null, error: 'x' } : { count: 0, error: null }
      )
    )
    expect(got.casesWaiting).toBeNull()
    expect(got.brandClaims).toBe(0)
  })

  it('folds the recent rows after five and drops the old links in the new look', () => {
    const page = readFileSync('app/admin/marketplace/page.tsx', 'utf8')
    expect(page).toContain('const FIRST = 5')
    expect(page).toContain('rows.slice(FIRST)')
    expect(page).toMatch(/\{!on && \(\s*<nav aria-label="Marketplace Pages">/)
    expect(page).toMatch(/\{on \? \(\s*<MarketplaceRows/)
  })
})
