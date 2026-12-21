// =============================================================================
// Ticket 419 (Signed-In Refresh): My Receipts on the List template, and the
// light treatment on its subpages (Add, Edit, Counted, Share).
//   * every page draws its new view only behind signedInRefresh, today's markup otherwise
//   * Filled: one Primary, chips All / Counted / Waiting / Needs a Fix, zero hidden
//   * rows: place name first, a Title Case pill, amount and date, facts as Tags,
//     today's actions named per receipt
//   * Thin: "One receipt so far." + Add Another Receipt
//   * Empty: one card, No Receipts Yet, one sentence, two actions
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// ReceiptsLoadError asks the router to retry; there is no app router here.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

import { BTN_PRIMARY } from '@/components/signed-in/member/look'
import { ReceiptsView, receiptsShow, type MemberReceipt } from '@/components/signed-in/member/ReceiptsView'
import {
  ReceiptCountedView,
  ReceiptFormView,
  ReceiptLoadFailedView,
  ReceiptShareView,
} from '@/components/signed-in/member/ReceiptSubpages'

// The views take children; createElement passes them as its third argument.
type FormProps = ComponentProps<typeof ReceiptFormView>
type ShareProps = ComponentProps<typeof ReceiptShareView>

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const primaries = (h: string) => h.split(BTN_PRIMARY).length - 1

const NOW = new Date('2026-12-20T12:00:00Z')
const receipt = (o: Partial<MemberReceipt> = {}): MemberReceipt => ({
  id: 'r1',
  businessName: 'Rock Steady Atlanta',
  isMatched: true,
  category: 'Restaurants',
  amountCents: 4250,
  purchaseDate: '2026-12-14',
  status: 'approved',
  filePath: 'u/r1.jpg',
  rejectionReason: null,
  createdAt: '2026-12-14T15:00:00Z',
  lineHref: '/flow-map?line=l1',
  ...o,
})

const filled = [
  receipt({ id: 'a' }),
  receipt({ id: 'b', businessName: 'Brown Sugar Babe', status: 'pending_review', amountCents: 1800, lineHref: null }),
  receipt({ id: 'c', businessName: 'Southern Queenz', status: 'rejected', rejectionReason: 'The photo is blurry.', lineHref: null }),
  receipt({ id: 'd', businessName: 'Corner Store', isMatched: false, category: null, status: 'pending_review', createdAt: '2026-12-18T00:00:00Z', lineHref: null }),
]

const view = (o: Partial<Parameters<typeof ReceiptsView>[0]> = {}) =>
  html(createElement(ReceiptsView, { receipts: filled, show: 'all', ownerReview: false, origin: 'https://example.test', now: NOW, ...o }))

const PAGES = {
  list: ['app/account/receipts/page.tsx', 'ReceiptsView'],
  new: ['app/account/receipts/new/page.tsx', 'ReceiptFormView'],
  edit: ['app/account/receipts/[id]/edit/page.tsx', 'ReceiptFormView'],
  counted: ['app/account/receipts/[id]/counted/page.tsx', 'ReceiptCountedView'],
  share: ['app/account/receipts/[id]/share/page.tsx', 'ReceiptShareView'],
} as const

describe('page branches', () => {
  for (const [name, [file, comp]] of Object.entries(PAGES)) {
    const src = readFileSync(path.join(process.cwd(), file), 'utf8')
    it(`${name} draws ${comp} only while signedInRefresh is on`, () => {
      expect(src).toMatch(new RegExp(`if \\(isFeatureEnabled\\('signedInRefresh'\\)\\) \\{[\\s\\S]*?return \\(\\s*<${comp}`))
    })
  }
  it('counted and share draw the load-failed view behind the flag too', () => {
    for (const file of [PAGES.counted[0], PAGES.share[0]]) {
      const src = readFileSync(path.join(process.cwd(), file), 'utf8')
      expect(src).toContain("if (isFeatureEnabled('signedInRefresh')) return <ReceiptLoadFailedView />")
      expect(src).toContain('We couldn&apos;t load this receipt.')
    }
  })
  it("the list keeps today's markup and wording for the flag-off path", () => {
    const src = readFileSync(path.join(process.cwd(), PAGES.list[0]), 'utf8')
    expect(src).toContain('Track your support for Black-owned businesses')
    expect(src).toContain('lineHref={receiptLineHref(r)}')
    expect(src).toContain('Counted so Far')
  })
})

describe('receiptsShow', () => {
  it('reads the chip from ?show=, anything else is All', () => {
    expect(receiptsShow('counted')).toBe('counted')
    expect(receiptsShow('fix')).toBe('fix')
    expect(receiptsShow('nope')).toBe('all')
    expect(receiptsShow(undefined)).toBe('all')
  })
})

describe('ReceiptsView: Filled', () => {
  const h = view()
  const t = text(h)

  it('has the header and one Primary, and no summary card (only Insights has one)', () => {
    expect(h).toContain('My Account')
    expect(h).toContain('>My Receipts</h1>')
    expect(primaries(h)).toBe(1)
    expect(t).toContain('Add a Receipt')
    expect(t).not.toContain('Counted so Far')
    expect(h).not.toContain('data-kit="stat-tile"')
    expect(t).toContain('$42.50')
  })

  it('shows chips with counts, a new unlisted receipt under Waiting', () => {
    expect(t).toMatch(/All\s*4/)
    expect(t).toMatch(/Counted\s*1/)
    expect(t).toMatch(/Waiting\s*2/)
    expect(t).toMatch(/Needs a Fix\s*1/)
  })

  it('draws rows with place first, a Title Case pill, amount, date and Tags', () => {
    expect(h.match(/data-kit="list-row"/g)).toHaveLength(4)
    expect(h).toMatch(/data-kind="done"[^>]*>[\s\S]*?Counted</)
    expect(h).toMatch(/data-kind="waiting"/)
    expect(h).toMatch(/data-kind="no"[^>]*>[\s\S]*?Needs a Fix</)
    expect(t).toContain('Dec 14')
    expect(t).toContain('$18.00')
    expect(t).toContain('Restaurants')
    expect(t).toContain('Not on the List Yet')
    expect(h).not.toMatch(/<img/)
  })

  it("keeps today's actions, each named for its receipt", () => {
    expect(h).toContain('href="/account/receipts/a/counted"')
    expect(h).toContain('href="/account/receipts/c/edit"')
    expect(t).toContain('Fix and Resend')
    expect(t).toContain('What to Fix: The photo is blurry.')
    expect(t).toContain('Make the Connection')
    expect(t).toContain('See It Counted')
    expect(t).toContain('Share Post')
    expect(h).toContain('href="/account/receipts/b/edit"')
    expect(h).toMatch(/aria-label="Fix and Resend, Southern Queenz"/)
  })

  it('keeps the wait line for an unlisted receipt, and the privacy note', () => {
    expect(t).toContain('If Corner Store joins within')
    expect(h).toContain('data-testid="receipts-privacy"')
  })

  it('has no parentheses, no zero counts and no small type of its own', () => {
    expect(t).not.toMatch(/\(|\)/)
    expect(t).not.toMatch(/\b0\b/)
  })

  it('a stopped unlisted receipt reads Not Counted and leaves Waiting', () => {
    const old = view({
      receipts: [receipt({ id: 'z', isMatched: false, category: null, status: 'pending_review', createdAt: '2026-08-01T00:00:00Z', lineHref: null })],
    })
    expect(text(old)).toContain('Not Counted')
    expect(text(old)).not.toMatch(/Waiting\s*1/)
    expect(old).not.toContain('href="/account/receipts/z/edit"')
  })

  it('a chip with nothing in it shows one compact empty card', () => {
    const only = view({ receipts: [receipt({ id: 'a' })], show: 'fix' })
    expect(text(only)).toContain('Nothing to Fix')
    expect(text(only)).toContain('See All Receipts')
  })

  it('banner after a save says Receipt Added with the line button', () => {
    const b = view({ banner: { kind: 'submitted', lineHref: '/flow-map?line=a' } })
    expect(b).toContain('role="status"')
    expect(text(b)).toContain('Receipt Added')
    expect(b).toContain('href="/flow-map?line=a"')
  })
})

describe('ReceiptsView: Thin', () => {
  const h = view({ receipts: [receipt({ id: 'a' })] })
  it('one row and the thin note', () => {
    expect(h.match(/data-kit="list-row"/g)).toHaveLength(1)
    expect(h).toContain('data-testid="thin-note"')
    expect(text(h)).toContain('One receipt so far. Add Another Receipt')
  })
})

describe('ReceiptsView: Empty', () => {
  const h = view({ receipts: [] })
  const t = text(h)
  it('one empty card, one sentence, two actions, no chips', () => {
    expect(h.match(/data-kit="empty-state"/g)).toHaveLength(1)
    expect(t).toContain('No Receipts Yet')
    expect(t).toContain('Shop at a business on the list, add the receipt, and your spend joins the map.')
    expect(t).toContain('Add Your First Receipt')
    expect(t).toContain('See The Collective')
    expect(primaries(h)).toBe(1)
    expect(h).not.toContain('data-kit="filter-tabs"')
    expect(h).not.toContain('data-kit="list-row"')
  })
  it('a failed read shows the load error, not the empty card', () => {
    const f = view({ receipts: [], loadFailed: true })
    expect(f).not.toContain('No Receipts Yet')
    expect(text(f)).toContain('Something went wrong on our end.')
  })
})

describe('subpages', () => {
  it('form view: eyebrow, back link, Jost h1, fix notice, form inside', () => {
    const h = html(
      createElement(
        ReceiptFormView,
        { title: 'Fix and Resend', sub: 'Fix it.', fixReason: 'Blurry photo.' } as FormProps,
        createElement('form', { id: 'f' })
      )
    )
    expect(h).toContain('My Account')
    expect(h).toContain('href="/account/receipts"')
    expect(text(h)).toContain('Back to Receipts')
    expect(h).toContain('>Fix and Resend</h1>')
    expect(h).toContain('data-tone="problem"')
    expect(text(h)).toContain('What to Fix Blurry photo.')
    expect(h).toContain('<form id="f">')
  })

  it('counted view: ring, amount, one Primary, share link', () => {
    const h = html(
      createElement(ReceiptCountedView, {
        amountCents: 4250,
        businessName: 'Rock Steady Atlanta',
        listed: true,
        category: 'Restaurants',
        onMap: true,
        offMapReason: 'x',
        lineHref: '/flow-map?line=l1',
        shareHref: '/account/receipts/a/share',
      })
    )
    expect(h).toContain('blacq-counted-ring')
    expect(h).toContain('>Your Spend Joined the Map</h1>')
    expect(text(h)).toContain('$42.50 at Rock Steady Atlanta')
    expect(primaries(h)).toBe(1)
    expect(text(h)).toContain('Share Your Support Post')
    expect(text(h)).toContain('Nobody’s name is shown.')
  })

  it('share view: Title Case heading, line button, studio inside, way out', () => {
    const h = html(
      createElement(
        ReceiptShareView,
        {
          heading: 'Share Your Support',
          sub: 's',
          lineHref: '/flow-map?line=l1',
          leaveHref: '/account/receipts',
          leaveLabel: 'Back to Receipts',
        } as ShareProps,
        createElement('div', { id: 'studio' })
      )
    )
    expect(h).toContain('>Share Your Support</h1>')
    expect(primaries(h)).toBe(1)
    expect(h).toContain('<div id="studio"></div>')
  })

  it('load failed view keeps the words in Title Case, as an alert', () => {
    const h = html(createElement(ReceiptLoadFailedView))
    expect(h).toContain('role="alert"')
    expect(h).toContain('We Couldn&#x27;t Load This Receipt')
  })
})
