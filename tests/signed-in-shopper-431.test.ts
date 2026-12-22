// =============================================================================
// Ticket 431 (Signed-In Refresh): My Orders, Saved Lists and Saved Items
// =============================================================================

import { readFileSync } from 'node:fs'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/account',
}))

import { SavedLists } from '@/components/account/lists/SavedLists'
import { LookNewProvider } from '@/components/signed-in/LookNew'
import { MyOrdersView, SavedItemsView } from '@/components/signed-in/member/ShopperViews'
import {
  buyerOrderState,
  shopNames,
  type BuyerOrder,
} from '@/components/signed-in/member/shopperWords'
import type { SavedListSummary } from '@/lib/marketplace/savedLists/shared'
import type { ShopItem } from '@/lib/marketplace/shopItem'

const read = (p: string) => readFileSync(p, 'utf8')
const NOW = new Date('2026-12-22T15:00:00Z')

const order = (over: Partial<BuyerOrder> = {}): BuyerOrder => ({
  id: 'o1',
  public_ref: 'BQ-TEST1234',
  status: 'paid',
  total_cents: 4600,
  paid_at: '2026-12-15T15:00:00Z',
  created_at: '2026-12-15T14:59:00Z',
  seller_orders: [{ fulfillment_status: 'to_ship', listings: { name: 'Pound Cakes' } }],
  order_cases: [],
  ...over,
})

const item = (over: Partial<ShopItem> = {}): ShopItem => ({
  kind: 'seller',
  id: 'p1',
  slug: 'mug',
  name: 'Diner Mug',
  department: null,
  imageUrl: null,
  brand: 'Pound Cakes',
  city: 'Atlanta',
  how: { kind: 'ships', cents: 1600 },
  ...over,
})

describe('the pages', () => {
  it.each([
    ['app/account/orders/page.tsx', /return <MyOrdersView/],
    ['app/account/saved-items/page.tsx', /return <SavedItemsView/],
    ['app/account/lists/page.tsx', /<PageHeader/],
  ])('%s branches on signedInRefresh', (file, view) => {
    const src = read(file)
    expect(src).toContain("if (isFeatureEnabled('signedInRefresh'))")
    expect(src).toMatch(view)
  })
  it.each([
    'components/signed-in/member/ShopperViews.tsx',
    'components/signed-in/member/shopperWords.ts',
  ])('%s has no gold, em dash, bare BLACQList or text under 12px', (f) => {
    const src = read(f)
    expect(src).not.toMatch(/amber-gold|light-gold/)
    expect(src).not.toContain('\u2014')
    expect(src).not.toMatch(/(?<!The\s+)BLACQList/)
    expect(src).not.toMatch(/text-xs|text-\[(\d|1[01])px\]/)
  })
})

describe('My Orders', () => {
  it('says where an order stands in words, never the stored status', () => {
    expect(buyerOrderState(order())).toEqual({ label: 'Preparing', kind: 'plain' })
    expect(buyerOrderState(order({ order_cases: [{ status: 'open' }] })).label).toBe('Request Open')
    expect(buyerOrderState(order({ status: 'refunded' })).kind).toBe('no')
    expect(buyerOrderState(order({ status: 'partially_refunded' })).label).toBe('Part Refunded')
    expect(buyerOrderState(order({ status: 'something_new' })).label).not.toContain('_')
  })
  it('names every shop once', () => {
    const two = order({
      seller_orders: [
        { fulfillment_status: 'to_ship', listings: { name: 'Pound Cakes' } },
        { fulfillment_status: 'to_ship', listings: { name: 'Candle Co' } },
      ],
    })
    expect(shopNames(two)).toContain('Pound Cakes')
    expect(shopNames(two)).toContain('Candle Co')
  })
  it('links each row to its order, with a short date and the total', () => {
    const html = renderToStaticMarkup(
      createElement(MyOrdersView, { orders: [order()], failed: false, now: NOW })
    )
    expect(html).toContain('BQ-TEST1234 · Dec 15')
    expect(html).toContain('$46.00')
    expect(html).toContain('/orders/BQ-TEST1234')
  })
  it('has an empty and a failed state, never both', () => {
    const empty = renderToStaticMarkup(createElement(MyOrdersView, { orders: [], failed: false }))
    const failed = renderToStaticMarkup(createElement(MyOrdersView, { orders: [], failed: true }))
    expect(empty).toContain('No Orders Yet')
    expect(failed).not.toContain('No Orders Yet')
    expect(failed).toContain('role="alert"')
  })
})

describe('Saved Items', () => {
  const view = (saved: { items: ShopItem[]; gone: number } | null) =>
    renderToStaticMarkup(createElement(SavedItemsView, { saved, now: NOW }))

  it('shows the seller’s own photo, or none', () => {
    const none = view({ items: [item(), item({ id: 'p2', name: 'Tin' })], gone: 0 })
    expect(none).not.toContain('<img')
    const photo = view({
      items: [item({ imageUrl: 'https://example.com/mug.jpg' }), item({ id: 'p2', name: 'Tin' })],
      gone: 0,
    })
    expect(photo.match(/<img/g)).toHaveLength(1)
    expect(photo).toContain('mug.jpg')
  })
  it('says how many are no longer for sale only when some are', () => {
    expect(view({ items: [item()], gone: 0 })).not.toContain('saved-items-gone')
    expect(view({ items: [item()], gone: 2 })).toContain('saved-items-gone')
  })
  it('has an empty and a failed state', () => {
    expect(view({ items: [], gone: 0 })).toContain('saved-items-empty')
    expect(view(null)).toContain('saved-items-error')
  })
})

describe('Saved Lists', () => {
  const list: SavedListSummary = {
    id: 'l1',
    name: 'Sunday Dinner',
    lines: [],
    items: [],
    repeatDay: null,
    lastShoppedAt: null,
    since: null,
    sellerLines: 1,
    remind: false,
    newSinceSeen: null,
  }
  const today = (el: ReactElement) => renderToStaticMarkup(el)
  const newLook = (el: ReactElement) =>
    renderToStaticMarkup(createElement(LookNewProvider, { on: true, children: el }))
  const lists = (initial: SavedListSummary[] | null) =>
    createElement(SavedLists, { initial, cueReady: true, cartReady: true })

  it('gives each repeated action its list, in the new look only', () => {
    expect(newLook(lists([list]))).toContain('<span class="sr-only">, Sunday Dinner</span>')
    expect(today(lists([list]))).not.toContain('<span class="sr-only">, Sunday Dinner</span>')
  })
  it('keeps today’s empty card off the flag and avoids "tap" on it', () => {
    expect(newLook(lists([]))).toContain('then choose Save This List')
    expect(newLook(lists([]))).toContain('/marketplace#shop-list')
    expect(today(lists([]))).not.toContain('then choose Save This List')
  })
  it('alerts when the lists did not load', () => {
    expect(newLook(lists(null))).toContain('role="alert"')
  })
})
