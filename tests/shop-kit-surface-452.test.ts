// =============================================================================
// Ticket 452: the old look is gone from the Shop
// =============================================================================
// Three pieces are on public Shop pages and signed-in pages. Shoppers keep what
// they see today; signed-in pages ask for the kit with surface="kit".
// =============================================================================

import { existsSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/account',
  useSearchParams: () => new URLSearchParams('done=received'),
}))

import { OptionalTag, RequiredTag } from '@/components/forms/Field'

const read = (p: string) => readFileSync(p, 'utf8')

describe('Optional and Required tags', () => {
  it('the public form keeps its small grey and gold tags', () => {
    const optional = renderToStaticMarkup(createElement(OptionalTag))
    expect(optional).toContain('text-[11px]')
    expect(optional).toContain('text-charcoal-faint')
    expect(renderToStaticMarkup(createElement(RequiredTag))).toContain('bg-amber-gold/25')
  })
  it('the kit one reads as part of the label', () => {
    const optional = renderToStaticMarkup(createElement(OptionalTag, { surface: 'kit' }))
    expect(optional).toContain('text-base')
    expect(optional).toContain("before:content-[&#x27;·_&#x27;]")
    expect(optional).not.toContain('text-[11px]')
  })
})

describe('who asks for the kit', () => {
  it.each([
    ['components/signed-in/member/ShopperViews.tsx', /<SaveItemButton[^>]*surface="kit"/],
    ['components/signed-in/shop/OrdersView.tsx', /<DoneNotice surface="kit"/],
    ['components/signed-in/shop/OrderDetailView.tsx', /<DoneNotice surface="kit"/],
  ])('%s does', (file, pattern) => {
    expect(read(file)).toMatch(pattern)
  })
  it.each([
    'app/(public)/orders/[ref]/page.tsx',
    'app/(public)/marketplace/products/[slug]/page.tsx',
    'components/marketplace/home/ShopItemCard.tsx',
  ])('%s does not', (file) => {
    expect(read(file)).not.toContain('surface="kit"')
  })
})

it('the look switch is gone', () => {
  expect(existsSync('components/signed-in/LookNew.tsx')).toBe(false)
  expect(read('app/globals.css')).not.toMatch(/look-new|data-shop-look/)
})
