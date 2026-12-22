// =============================================================================
// Ticket 432 (Signed-In Refresh): the Shop's admin pages.
//   * one markup, two looks: today's words and classes stay when it is off
//   * buttons name the store or brand they decide, starting with the visible word
//   * optional fields say so, and hints replace brackets and boxed examples
// =============================================================================

import { readFileSync } from 'node:fs'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/lib/actions/marketplace/stockists', () => ({
  reviewStockistAction: vi.fn(),
  adminAddStockistAction: vi.fn(),
}))
vi.mock('@/lib/actions/marketplace/brandClaims', () => ({ reviewBrandClaimAction: vi.fn() }))

import { BrandClaimDecision } from '@/components/admin/directory/BrandClaimDecision'
import { DirectoryStatus } from '@/app/admin/marketplace/directory/_back'
import { Field, FormError } from '@/components/admin/directory/fields'
import { Fact } from '@/components/admin/marketplace/Fact'
import { StockistDecision } from '@/components/admin/stockists/StockistDecision'
import { LookNewProvider } from '@/components/signed-in/LookNew'

const html = (el: ReactNode, on = false) =>
  renderToStaticMarkup(createElement(LookNewProvider, { on, children: el }))

describe('decisions', () => {
  it('name the store after the button’s own word', () => {
    const out = html(
      createElement(StockistDecision, { stockistId: 's1', canApprove: true, item: 'Oak Market' })
    )
    expect(out).toMatch(/Approve<span class="sr-only hidden look-new:inline">, Oak Market<\/span>/)
    expect(out).toMatch(/Decline<span class="sr-only hidden look-new:inline">, Oak Market<\/span>/)
  })

  it('say Take Down once a store is showing', () => {
    const out = html(
      createElement(StockistDecision, { stockistId: 's1', canApprove: false, item: 'Oak Market' })
    )
    expect(out).toContain('Take Down')
    expect(out).not.toContain('Approve')
  })

  it('give the decline reason a label, and hold Approve on a conflict', () => {
    const out = html(
      createElement(BrandClaimDecision, { claimId: 'c1', conflict: true, brand: 'Glow Co' })
    )
    const id = out.match(/<select id="([^"]+)"/)![1]
    expect(out).toContain(`for="${id}"`)
    expect(out).toContain('aria-label="Decline reason, Glow Co"')
    expect(out).toMatch(
      /<button[^>]*value="approve"[^>]*disabled=""|<button[^>]*disabled=""[^>]*value="approve"/
    )
  })
})

describe('directory fields', () => {
  const price = createElement(Field, {
    id: 'dp-low',
    label: 'Lowest Price ($)',
    newLabel: 'Lowest Price',
    newHint: 'In dollars, such as 4.99.',
    example: '4.99',
    error: 'Add a price.',
    children: (p) => createElement('input', p),
  })

  it('keep today’s label and example when the look is off', () => {
    const out = html(price)
    expect(out).toContain('Lowest Price ($)')
    expect(out).toContain('placeholder="4.99"')
    expect(out).not.toContain('In dollars')
  })

  it('say it in a hint, and tie the hint and error to the box, when it is on', () => {
    const out = html(price, true)
    expect(out).not.toContain('($)')
    expect(out).not.toContain('placeholder')
    expect(out).toContain('In dollars, such as 4.99.')
    expect(out).toContain('aria-invalid="true"')
    expect(out).toMatch(/aria-describedby="[^"]*error/)
  })

  it('list each problem as a link to its box', () => {
    const el = createElement(FormError, {
      message: 'Check the form.',
      errors: { name: 'Add a name.' },
      fields: { name: 'brand-name' },
    })
    expect(html(el, true)).toMatch(/href="#brand-name"[^>]*>Add a name\./)
    expect(html(el)).toContain('Check the form.')
  })
})

describe('facts and states', () => {
  it('a fact is one label and one value', () => {
    const out = html(createElement(Fact, { label: 'Product', children: 'Shea Butter' }))
    expect(out).toMatch(/<dt[^>]*>Product/)
    expect(out).toMatch(/<dd[^>]*>.*Shea Butter/)
  })

  it('a brand’s state is a word', () => {
    expect(html(createElement(DirectoryStatus, { status: 'listed' }))).toContain('Listed')
    expect(html(createElement(DirectoryStatus, { status: 'draft' }))).toContain('Draft')
  })

  it('To Review shows no zero and no brackets of its own', () => {
    const src = readFileSync('app/admin/marketplace/review/page.tsx', 'utf8')
    expect(src).not.toMatch(/To Review \(\{/)
  })
})
