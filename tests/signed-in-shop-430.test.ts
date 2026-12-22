// =============================================================================
// Ticket 430 (Signed-In Refresh): the seller's Shop pages in the new look
// =============================================================================
// Every page keeps today's markup while FEATURE_SIGNED_IN_REFRESH is off.
// vitest runs in node, so views render to static markup; the walk kit covers
// the full pages, focus and the open forms.
// =============================================================================

import { readFileSync, readdirSync } from 'node:fs'
import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
}))

import { errorFieldId, ProductEditor } from '@/components/marketplace/editor/ProductEditor'
import { LookNewProvider } from '@/components/signed-in/LookNew'
import { MoneyLines } from '@/components/signed-in/shop/OrderBlocks'
import { ProductPageHeader } from '@/components/signed-in/shop/ProductPageHeader'
import { sellStatusWords } from '@/components/signed-in/shop/SellView'
import {
  itemsLine,
  moneyLines,
  orderSteps,
  ORDER_STATE,
  trackingProblem,
  type MoneyPart,
} from '@/components/signed-in/shop/orderWords'
import { CTAButtonGroup } from '@/components/ui/cta-button-group'

const read = (p: string) => readFileSync(p, 'utf8')
const inNewLook = (el: ReactElement) =>
  renderToStaticMarkup(createElement(LookNewProvider, { on: true, children: el }))

const PAGES: [string, RegExp][] = [
  ['app/dashboard/shop/page.tsx', /<ShopHomeView/],
  ['app/dashboard/shop/settings/page.tsx', /<ShopSettingsView/],
  ['app/dashboard/sell/page.tsx', /<SellView/],
  ['app/dashboard/orders/page.tsx', /<OrdersView/],
  ['app/dashboard/orders/[id]/page.tsx', /<OrderDetailView/],
  ['app/dashboard/products/page.tsx', /<ProductsView/],
  ['app/dashboard/products/import/page.tsx', /<PageHeader/],
  ['app/dashboard/products/new/page.tsx', /<ProductPageHeader/],
  ['app/dashboard/products/[productId]/edit/page.tsx', /<ProductPageHeader/],
]

// FieldErrorText serves both looks, so it still carries today's size.
const NEW_FILES = readdirSync('components/signed-in/shop')
  .filter((f) => f !== 'FieldErrorText.tsx')
  .map((f) => `components/signed-in/shop/${f}`)

describe('every seller page gates on the refresh flag', () => {
  it.each(PAGES)('%s branches on signedInRefresh', (file, view) => {
    const src = read(file)
    expect(src).toContain("isFeatureEnabled('signedInRefresh')")
    expect(src).toMatch(view)
  })
})

describe('new files follow the canon', () => {
  it.each(NEW_FILES)('%s has no gold, em dash, bare BLACQList or text under 12px', (f) => {
    const src = read(f)
    expect(src).not.toMatch(/amber-gold|light-gold/)
    expect(src).not.toContain('\u2014')
    expect(src).not.toMatch(/(?<!The\s+)BLACQList/)
    expect(src).not.toMatch(/text-xs|text-\[(\d|1[01])px\]/)
  })
})

const PART: MoneyPart = {
  items_cents: 4400,
  shipping_cents: 600,
  fee_bps: 500,
  fee_cents: 250,
  stripe_fee_share_cents: 175,
  transfer_amount_cents: 4575,
  transfer_status: 'pending',
  refunded_cents: 0,
}
const adds = (p: MoneyPart) => {
  const { lines, payout } = moneyLines(p)
  expect(lines.reduce((sum, l) => sum + l.cents, 0)).toBe(payout)
  return { labels: lines.map((l) => l.label), payout }
}

describe('U17: the money block adds up', () => {
  it('names each line and ends at the payout', () => {
    expect(adds(PART)).toEqual({
      labels: ['Items', 'Shipping Paid', 'The BLACQList Fee, 5%', 'Card Fee, Stripe'],
      payout: 4575,
    })
  })
  it('leaves out shipping nobody paid', () => {
    const p = { ...PART, shipping_cents: 0, transfer_amount_cents: 3975 }
    expect(adds(p).labels).not.toContain('Shipping Paid')
  })
  it('shows what a refund took back, in part and in full', () => {
    const part = adds({ ...PART, transfer_amount_cents: 3575, refunded_cents: 1000 })
    expect(part.labels.at(-1)).toBe('Taken Back for Refunds')
    const full = adds({ ...PART, transfer_status: 'canceled', refunded_cents: 5000 })
    expect(full.payout).toBe(0)
  })
  it('never hides a gap that is not a refund', () => {
    expect(adds({ ...PART, transfer_amount_cents: 4600 }).labels.at(-1)).toBe('Adjustment')
  })
  it('draws the payout the lines add up to', () => {
    const html = renderToStaticMarkup(createElement(MoneyLines, { part: PART }))
    expect(html).toContain('Your Payout')
    expect(html).toContain('$45.75')
  })
})

describe('order words', () => {
  it('names the first item and counts the rest', () => {
    expect(itemsLine(['Pound Cake'])).toBe('Pound Cake')
    expect(itemsLine(['Pound Cake', 'Tin', 'Card'])).toBe('Pound Cake and 2 More')
    expect(itemsLine([])).toBe('No Items')
  })
  it('gives every stored state words', () => {
    expect(ORDER_STATE.digital_ready!.label).toBe('Digital')
    expect(ORDER_STATE.canceled!.kind).toBe('no')
  })
  it('says how to fix a tracking number', () => {
    expect(trackingProblem('ups')).toContain('1Z')
    expect(trackingProblem('usps')).toContain('8 to 40')
  })
  it('ends the steps on Pays Out until it has', () => {
    const steps = orderSteps({
      fulfillment_status: 'to_ship',
      transfer_status: 'pending',
      paid_at: '2026-12-20T15:00:00Z',
      shipped_at: null,
      delivered_at: null,
      canceled_at: null,
      transferred_at: null,
    } as Parameters<typeof orderSteps>[0])
    expect(steps.at(-1)).toMatchObject({ key: 'paid_out', label: 'Pays Out', done: false })
  })
})

describe('Sell status', () => {
  type StatusCard = Parameters<typeof sellStatusWords>[0]
  it('is a problem only when sales stopped', () => {
    const paused = sellStatusWords({
      kind: 'payouts_paused',
      needs: ['ID'],
    } as unknown as StatusCard)
    expect(paused).toMatchObject({ title: 'Payouts Paused: Stripe Needs ID', problem: true })
    expect(sellStatusWords({ kind: 'payouts_checking' } as StatusCard).problem).toBe(false)
    expect(sellStatusWords({ kind: 'selling' } as StatusCard).problem).toBe(false)
  })
})

describe('the product editor', () => {
  const props: ComponentProps<typeof ProductEditor> = {
    action: async () => null,
    listings: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Shop' }],
    options: [],
    variants: [],
    shippingProfiles: [],
    autosave: true,
  }
  it('sends each save error to a field on the page', () => {
    expect(errorFieldId('name')).toBe('name')
    expect(errorFieldId('variants.2.price')).toBe('variant-2-price')
    expect(errorFieldId('variants')).toBe('variant-0-price')
    expect(errorFieldId('options')).toBe('section-price')
  })
  it('opens every card but More Options in the new look', () => {
    const today = renderToStaticMarkup(createElement(ProductEditor, props))
    const now = inNewLook(createElement(ProductEditor, props))
    expect(today).toContain('section-toggle-basics')
    expect(now).not.toContain('section-toggle-basics')
    expect(now).toContain('section-toggle-more')
    expect(now).toContain('Before You Send for Review')
  })
  it('names the page for the product, with its stage in words', () => {
    const html = renderToStaticMarkup(
      createElement(ProductPageHeader, {
        title: 'Pound Cake',
        on: 'Walk Pound Cakes',
        stage: 'in_review',
        stageLabel: 'In Review',
      })
    )
    expect(html).toMatch(/<h1[^>]*>Pound Cake<\/h1>/)
    expect(html).toContain('Sold by Walk Pound Cakes.')
    expect(html).toContain('data-product-stage="in_review"')
    expect(html).not.toMatch(/>in_review</)
  })
})

describe('rule 7: no gold on light', () => {
  it('turns the shared empty-state button Near-Black in the new look only', () => {
    const html = renderToStaticMarkup(
      createElement(CTAButtonGroup, { primary: { label: 'Visit the Shop', href: '/marketplace' } })
    )
    expect(html).toContain('look-new:bg-ground')
    expect(html).toContain('look-new:text-white')
  })
})

describe('the Shop’s photo ground, badge and eyebrow', () => {
  const css = read('app/globals.css')
  it('keeps today’s values unless the page has the new Shop look', () => {
    expect(css).toMatch(
      /:root \{\s*--shop-inset: #ece8e1;\s*--shop-badge: 11px;\s*--shop-eyebrow: 11px;/
    )
    expect(css).toMatch(
      /:root\[data-shop-look='new'\] \{\s*--shop-inset: #ecebef;\s*--shop-badge: 12px;\s*--shop-eyebrow: 13px;/
    )
    expect(read('app/layout.tsx')).toContain(
      "data-shop-look={isFeatureEnabled('signedInRefresh') ? 'new' : undefined}"
    )
  })
  it.each([
    'components/marketplace/home/FoundSideList.tsx',
    'components/marketplace/home/FindItNearYou.tsx',
    'components/marketplace/home/FoundThisWeek.tsx',
    'components/marketplace/home/ShopItemCard.tsx',
    'components/marketplace/product/Gallery.tsx',
  ])('%s has no sand or 11px of its own', (f) => {
    expect(read(f)).not.toMatch(/#ece8e1|text-\[11px\]/i)
  })
})
